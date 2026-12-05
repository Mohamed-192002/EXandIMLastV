namespace EXandIM.Web.Core.ViewModels
{
    public class DashboardViewModel
    {
        public string UserFullName { get; set; } = string.Empty;
        public bool IsSuperAdmin { get; set; }

        public DashboardStat Import { get; set; } = new();
        public DashboardStat Export { get; set; } = new();
        public DashboardStat Readings { get; set; } = new();
        public int Activities { get; set; }
        public int ImportAwaitingAcceptance { get; set; }
        public int ReferredBooks { get; set; }
        public int TodayCount { get; set; }

        // Admin-only system counters
        public int UsersCount { get; set; }
        public int TeamsCount { get; set; }
        public int CirclesCount { get; set; }
        public int EntitiesCount { get; set; }
        public int ReferenceNumbersCount { get; set; }

        // Monthly trend: "last 12 months" + one entry per year that has data
        public List<TrendPeriod> Trends { get; set; } = new();
        public string DefaultTrendKey { get; set; } = "last12";

        public List<NameCount> TopEntities { get; set; } = new();
        public List<DashboardBookItem> OldestPending { get; set; } = new();
        public List<DashboardBookItem> RecentBooks { get; set; } = new();
    }

    public class DashboardStat
    {
        public int Total { get; set; }
        public int Passed { get; set; }
        public int Pending => Total - Passed;
        public int ThisMonth { get; set; }
        public int LastMonth { get; set; }
        public int CompletionPercent => Total == 0 ? 0 : (int)Math.Round(Passed * 100.0 / Total);

        /// <summary>Change of this month vs last month, in percent (null when last month is 0).</summary>
        public int? MonthTrendPercent => LastMonth == 0 ? null : (int)Math.Round((ThisMonth - LastMonth) * 100.0 / LastMonth);
    }

    public class TrendPeriod
    {
        public string Key { get; set; } = string.Empty;
        public string Title { get; set; } = string.Empty;
        public List<string> Labels { get; set; } = new();
        public List<int> Import { get; set; } = new();
        public List<int> Export { get; set; } = new();
        public List<int> Readings { get; set; } = new();
        public int Total => Import.Sum() + Export.Sum() + Readings.Sum();
    }

    public class NameCount
    {
        public string Name { get; set; } = string.Empty;
        public int Count { get; set; }
    }

    public class DashboardBookItem
    {
        public int Id { get; set; }
        public string Title { get; set; } = string.Empty;
        public string BookNumber { get; set; } = string.Empty;
        public DateTime BookDate { get; set; }
        public bool IsExport { get; set; }
        public bool Passed { get; set; }
        public string? SideEntity { get; set; }
        public int DaysWaiting => Math.Max(0, (DateTime.Today - BookDate.Date).Days);
    }
}
