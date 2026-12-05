using EXandIM.Web.Core;
using EXandIM.Web.Core.Models;
using EXandIM.Web.Core.ViewModels;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using EXandIM.Web.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Diagnostics;

namespace EXandIM.Web.Controllers
{
    [Authorize]
    public class HomeController : Controller
    {
        private readonly ILogger<HomeController> _logger;
        private readonly ApplicationDbContext _context;

        public HomeController(ILogger<HomeController> logger, ApplicationDbContext context)
        {
            _logger = logger;
            _context = context;
        }

        public IActionResult GetCounts()
        {
            var counts = new
            {
                importNum = _context.Books.Where(x => !x.IsExport).Count(),
                importNumPassed = _context.Books.Where(x => !x.IsExport && x.Passed).Count(),
                importNumUnPassed = _context.Books.Where(x => !x.IsExport && !x.Passed).Count(),
                exportNum = _context.Books.Where(x => x.IsExport).Where(x => x.IsExport).Count(),
                exportNumPassed = _context.Books.Where(x => x.IsExport && x.Passed).Count(),
                exportNumUnPassed = _context.Books.Where(x => x.IsExport && !x.Passed).Count(),
                readingsNum = _context.Readings.Count(),
                readingsNumPassed = _context.Readings.Count(r => r.Passed),
                readingsNumUnPassed = _context.Readings.Count(r => !r.Passed),
                activityNum = _context.Activities.Count()
            };

            return Json(counts);
        }
        public async Task<IActionResult> Index()
        {
            var isSuperAdmin = User.IsInRole(AppRoles.SuperAdmin);
            var userId = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

            var today = DateTime.Today;
            var monthStart = new DateTime(today.Year, today.Month, 1);
            var lastMonthStart = monthStart.AddMonths(-1);
            var trendStart = monthStart.AddMonths(-11);

            // Same visibility rule as the list pages: SuperAdmin sees everything, others don't see hidden items
            var books = _context.Books.AsNoTracking().Where(b => isSuperAdmin || !b.IsHidden);
            var readings = _context.Readings.AsNoTracking().Where(r => isSuperAdmin || !r.IsHidden);
            var imports = books.Where(b => !b.IsExport);
            var exports = books.Where(b => b.IsExport);

            async Task<DashboardStat> StatAsync(IQueryable<Book> q) => new DashboardStat
            {
                Total = await q.CountAsync(),
                Passed = await q.CountAsync(b => b.Passed),
                ThisMonth = await q.CountAsync(b => b.BookDate >= monthStart),
                LastMonth = await q.CountAsync(b => b.BookDate >= lastMonthStart && b.BookDate < monthStart)
            };

            var model = new DashboardViewModel
            {
                IsSuperAdmin = isSuperAdmin,
                UserFullName = await _context.Users.Where(u => u.Id == userId).Select(u => u.FullName).FirstOrDefaultAsync() ?? User.Identity?.Name ?? string.Empty,
                Import = await StatAsync(imports),
                Export = await StatAsync(exports),
                Readings = new DashboardStat
                {
                    Total = await readings.CountAsync(),
                    Passed = await readings.CountAsync(r => r.Passed),
                    ThisMonth = await readings.CountAsync(r => r.BookDate >= monthStart),
                    LastMonth = await readings.CountAsync(r => r.BookDate >= lastMonthStart && r.BookDate < monthStart)
                },
                Activities = await _context.Activities.CountAsync(a => isSuperAdmin || (a.UserId == userId && !a.IsHidden)),
                ImportAwaitingAcceptance = await imports.CountAsync(b => !b.IsAccepted),
                ReferredBooks = await books.CountAsync(b => b.IsReferTo),
                TodayCount = await books.CountAsync(b => b.BookDate >= today) + await readings.CountAsync(r => r.BookDate >= today)
            };

            if (isSuperAdmin)
            {
                model.UsersCount = await _context.Users.CountAsync(u => !u.IsDeleted);
                model.TeamsCount = await _context.Teams.CountAsync();
                model.CirclesCount = await _context.Circles.CountAsync();
                model.EntitiesCount = await _context.Entities.CountAsync();
                model.ReferenceNumbersCount = await _context.ReferenceNumbers.CountAsync();
            }

            // Monthly trend: counts per (year, month) – small result set, shaped in memory
            var minDate = new DateTime(2000, 1, 1); // ignore obviously wrong dates
            var bookMonths = await books
                .Where(b => b.BookDate >= minDate && b.BookDate <= today)
                .GroupBy(b => new { b.BookDate.Year, b.BookDate.Month, b.IsExport })
                .Select(g => new { g.Key.Year, g.Key.Month, g.Key.IsExport, Count = g.Count() })
                .ToListAsync();
            var readingMonths = await readings
                .Where(r => r.BookDate >= minDate && r.BookDate <= today)
                .GroupBy(r => new { r.BookDate.Year, r.BookDate.Month })
                .Select(g => new { g.Key.Year, g.Key.Month, Count = g.Count() })
                .ToListAsync();

            var arabic = new System.Globalization.CultureInfo("ar-IQ");
            TrendPeriod BuildPeriod(string key, string title, DateTime from, string labelFormat)
            {
                var p = new TrendPeriod { Key = key, Title = title };
                for (var m = from; m < from.AddMonths(12); m = m.AddMonths(1))
                {
                    p.Labels.Add(m.ToString(labelFormat, arabic));
                    p.Import.Add(bookMonths.Where(x => x.Year == m.Year && x.Month == m.Month && !x.IsExport).Sum(x => x.Count));
                    p.Export.Add(bookMonths.Where(x => x.Year == m.Year && x.Month == m.Month && x.IsExport).Sum(x => x.Count));
                    p.Readings.Add(readingMonths.Where(x => x.Year == m.Year && x.Month == m.Month).Sum(x => x.Count));
                }
                return p;
            }

            model.Trends.Add(BuildPeriod("last12", "آخر 12 شهر", trendStart, "MMM yy"));
            var years = bookMonths.Select(x => x.Year).Union(readingMonths.Select(x => x.Year))
                .Distinct().OrderByDescending(y => y).Take(5);
            foreach (var y in years)
                model.Trends.Add(BuildPeriod(y.ToString(), y.ToString(), new DateTime(y, 1, 1), "MMM"));

            // Default to the most recent period that actually has data
            model.DefaultTrendKey = model.Trends.FirstOrDefault(t => t.Total > 0)?.Key ?? "last12";

            model.TopEntities = await books
                .SelectMany(b => b.Entities)
                .GroupBy(e => e.Name)
                .Select(g => new NameCount { Name = g.Key, Count = g.Count() })
                .OrderByDescending(x => x.Count)
                .Take(6)
                .ToListAsync();

            model.OldestPending = await books
                .Where(b => !b.Passed && b.BookDate >= minDate)
                .OrderBy(b => b.BookDate)
                .Take(6)
                .Select(b => new DashboardBookItem
                {
                    Id = b.Id, Title = b.Title, BookNumber = b.BookNumber, BookDate = b.BookDate,
                    IsExport = b.IsExport, Passed = b.Passed, SideEntity = b.SideEntity.Name
                })
                .ToListAsync();

            model.RecentBooks = await books
                .Where(b => b.BookDate >= minDate && b.BookDate <= today.AddDays(1))
                .OrderByDescending(b => b.BookDate).ThenByDescending(b => b.Id)
                .Take(8)
                .Select(b => new DashboardBookItem
                {
                    Id = b.Id, Title = b.Title, BookNumber = b.BookNumber, BookDate = b.BookDate,
                    IsExport = b.IsExport, Passed = b.Passed, SideEntity = b.SideEntity.Name
                })
                .ToListAsync();

            return View(model);
        }
        [Authorize(Roles = "a")]
        public IActionResult Privacy()
        {
            return View();
        }

        [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
        public IActionResult Error()
        {
            return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
        }
    }
}
