var table;
var datatable;
var updatedRow;
var exportedCols = [];




function showSuccessMessage(message = 'اكتمل الحفظ بنجاح') {
    Swal.fire({
        icon: 'success',
        title: message,
        customClass: {
            confirmButton: "btn btn-outline btn-outline-dashed btn-outline-primary btn-active-light-primary"
        }
    });
}

// Turn whatever we got (text, xhr from data-ajax-failure, JSON, ModelState) into a readable message
function extractErrorMessage(input) {
    var fallback = 'حدث خطأ، حاول مرة اخرى';
    if (input == null || input === '') return fallback;
    if (typeof input === 'string') return input;

    // jqXHR passed by jquery-unobtrusive-ajax (data-ajax-failure="showErrorMessage")
    if (typeof input === 'object' && 'status' in input) {
        if (input.status === 0) return 'تعذر الاتصال بالخادم';
        if (input.status === 403) return 'ليس لديك صلاحية لتنفيذ هذا الاجراء';
        if (input.status === 404) return 'العنصر غير موجود';

        var text = input.responseText || '';
        var json = input.responseJSON;
        if (!json) { try { json = JSON.parse(text); } catch (e) { json = null; } }

        if (json) {
            if (typeof json === 'string') return json;
            if (json.errorMessage) return json.errorMessage;
            if (json.message) return json.message;
            // ModelState / ProblemDetails: { errors: { Field: ["msg"] } } or { Field: ["msg"] }
            var bag = json.errors || json;
            var msgs = [];
            Object.keys(bag).forEach(function (k) {
                if (Array.isArray(bag[k])) msgs = msgs.concat(bag[k]);
            });
            if (msgs.length) return msgs.join('<br>');
            if (json.title) return json.title;
        }

        // short plain-text bodies (e.g. BadRequest("...")), never a whole HTML error page
        if (text && text.length < 300 && text.indexOf('<') === -1) return text;
        return input.status >= 500 ? 'حدث خطأ في الخادم، حاول مرة اخرى' : fallback;
    }
    return fallback;
}

function showErrorMessage(message = 'حدث خطأ') {
    Swal.fire({
        icon: 'error',
        title: extractErrorMessage(message),
        customClass: {
            confirmButton: "btn btn-outline btn-outline-dashed btn-outline-primary btn-active-light-primary"
        }
    });
}
function showCustomErrorMessage(xhr) {
    // Try to get error message from response
    let errorMessage = xhr.responseText;
    try {
        const response = JSON.parse(xhr.responseText);
        if (response.errorMessage) {
            errorMessage = response.errorMessage;
        }
    } catch (e) {
        // If not JSON, use the response text as is
    }

    Swal.fire({
        icon: 'error',
        title: errorMessage,
        customClass: {
            confirmButton: "btn btn-outline btn-outline-dashed btn-outline-primary btn-active-light-primary"
        }
    });
}
function onModalBegin() {
    $('body :submit').attr('disabled', 'disabled').attr('data-kt-indicator', 'on');
}

// ---------- Table row helpers (update the page in place – no reload) ----------
function getDataTable(table) {
    var $t = $(table);
    return ($.fn.dataTable && $t.length && $.fn.dataTable.isDataTable($t)) ? $t.DataTable() : null;
}

function isServerSide(dt) {
    return !!(dt && dt.settings()[0].oFeatures.bServerSide);
}

function refreshRowUi(row) {
    if (window.KTMenu) KTMenu.createInstances();
    $(row).addClass('row-flash');
    setTimeout(function () { $(row).removeClass('row-flash'); }, 1600);
}

// Insert a new row, or replace `oldRow`, using the HTML the server returned
function upsertRow(html, oldRow) {
    var row = $($.parseHTML($.trim(html || ''))).filter('tr').get(0);
    if (!row) return;

    var $table = oldRow ? $(oldRow).closest('table') : $('table.js-datatables').first();
    if (!$table.length) $table = $('table').first();
    var dt = getDataTable($table);

    if (dt && isServerSide(dt)) {           // server-side tables just re-fetch the current page
        dt.ajax.reload(null, false);
        return;
    }

    if (dt) {
        if (oldRow) dt.row(oldRow).remove();
        var added = dt.row.add(row).draw(false).node();
        refreshRowUi(added);
    } else {
        if (oldRow) $(oldRow).replaceWith(row); else $table.find('tbody').append(row);
        refreshRowUi(row);
    }
}

function removeRow(row) {
    var dt = getDataTable($(row).closest('table'));
    if (dt && isServerSide(dt)) { dt.ajax.reload(null, false); return; }
    if (dt) { dt.row(row).remove().draw(false); return; }
    $(row).fadeOut(250, function () { $(this).remove(); });
}

function hideModal() {
    var el = document.getElementById('Modal');
    var instance = el && window.bootstrap ? bootstrap.Modal.getInstance(el) : null;
    if (instance) instance.hide(); else $('#Modal').modal('hide');
}

// The server sends the form back (status 200) when its own validation fails
function isFormResponse(res) {
    return typeof res === 'string' && /<form[\s>]/i.test(res);
}

function showFormAgain(html) {
    var modal = $('#Modal');
    modal.find('.modal-body').html(html);
    $.validator.unobtrusive.parse(modal);
    initSelect2(modal);
}

function onModalSuccess(item) {
    if (isFormResponse(item)) { showFormAgain(item); return; }

    hideModal();
    showSuccessMessage();
    if (typeof item === 'string' && item.trim() !== '') upsertRow(item, updatedRow);
    updatedRow = undefined;
}

function onModalRefrenceNumSuccess(res) {
    if (isFormResponse(res)) { showFormAgain(res); return; }

    hideModal();
    showSuccessMessage();

    var onListPage = $('table.js-datatables').length > 0;
    if (onListPage) {
        // Create returns JSON { id, name, html }, Edit returns the row itself
        upsertRow(typeof res === 'string' ? res : res.html, updatedRow);
    } else if (res && res.id !== undefined && res.name !== undefined) {
        // Opened from a book form: add the new number to the dropdown and select it
        var option = new Option(res.name, res.id, true, true);
        $("#ReferenceNumberSelect, #ReferenceNumberId").first().append(option).trigger('change');
    }
    updatedRow = undefined;
}

function onModalComplete() {
    $('body :submit').removeAttr('disabled').removeAttr('data-kt-indicator');
}

//DataTables – shared defaults for every table in the system (Arabic, layout, paging)
var DT_ARABIC = {
    emptyTable: 'لا توجد بيانات',
    info: 'عرض _START_ الى _END_ من اصل _TOTAL_',
    infoEmpty: 'لا توجد سجلات',
    infoFiltered: '(تمت التصفية من _MAX_ سجل)',
    lengthMenu: 'عرض _MENU_ سجل',
    loadingRecords: 'جار التحميل...',
    zeroRecords: 'لا توجد نتائج مطابقة للبحث',
    search: '',
    searchPlaceholder: 'بحث...',
    paginate: { first: '«', last: '»', next: '‹', previous: '›' },
    aria: { sortAscending: ': ترتيب تصاعدي', sortDescending: ': ترتيب تنازلي' }
};

if ($.fn.dataTable) {
    $.extend(true, $.fn.dataTable.defaults, {
        language: DT_ARABIC,
        pageLength: 10,
        lengthMenu: [[10, 25, 50, 100], [10, 25, 50, 100]],
        autoWidth: false,
        // table, then a footer bar: page length + info on one side, pagination on the other
        dom: "<'table-responsive'tr>" +
             "<'dt-footer'<'dt-footer-start'li><'dt-footer-end'p>>"
    });
}

var headers = $('th');
$.each(headers, function (i) {
    if (!$(this).hasClass('js-no-export'))
        exportedCols.push(i);
});
var KTDatatables = function () {
    // Private functions
    var initDatatable = function () {
        // Init datatable --- more info on datatables: https://datatables.net/manual/
        datatable = $(table).DataTable({
            order: []   // keep the server's order until the user sorts
        });
    }

    // Search Datatable --- official docs reference: https://datatables.net/reference/api/search()
    var handleSearchDatatable = () => {
        const filterSearch = document.querySelector('[data-kt-filter="search"]');
        if (!filterSearch) return;
        filterSearch.addEventListener('input', function (e) {
            datatable.search(e.target.value).draw();
        });
    }

    // Public methods
    return {
        init: function () {
            table = document.querySelector('.js-datatables', {
                scrollX: true,
            });
            if (!table) {
                return;
            }

            initDatatable();
            handleSearchDatatable();
        }
    };
}();

//Select2 – every dropdown in the system becomes searchable
var SELECT2_ARABIC = {
    noResults: function () { return 'لا توجد نتائج'; },
    searching: function () { return 'جار البحث...'; },
    loadingMore: function () { return 'جار تحميل المزيد...'; },
    removeAllItems: function () { return 'إزالة الكل'; },
    removeItem: function () { return 'إزالة'; },
    inputTooShort: function (a) { return 'اكتب ' + (a.minimum - a.input.length) + ' حرف على الأقل'; },
    maximumSelected: function (a) { return 'يمكنك اختيار ' + a.maximum + ' فقط'; },
    errorLoading: function () { return 'تعذر تحميل النتائج'; }
};

if ($.fn.select2) {
    // Defaults also apply to the selects pages initialise themselves (e.g. Activity)
    $.fn.select2.defaults.set('language', SELECT2_ARABIC);
    $.fn.select2.defaults.set('dir', 'rtl');
    $.fn.select2.defaults.set('width', '100%');
    $.fn.select2.defaults.set('minimumResultsForSearch', 0);
}

// Selects we must never turn into Select2
var SELECT2_SKIP = '.no-select2, .dataTables_length select, .daterangepicker select, .swal2-container select, .flatpickr-calendar select';

function initSelect2(root) {
    if (!$.fn.select2) return;
    $(root || document).find('select').each(function () {
        var $el = $(this);
        if ($el.is(SELECT2_SKIP) || $el.hasClass('select2-hidden-accessible')) return;

        var $modal = $el.closest('.modal');
        var placeholder = $el.data('placeholder') || $el.find('option[value=""]').first().text() || 'اختر...';

        $el.select2({
            placeholder: placeholder,
            allowClear: $el.data('allow-clear') === true || $el.data('allow-clear') === 'true',
            dropdownParent: $modal.length ? $modal : $(document.body),
            dir: 'rtl'
        });
        // stop Metronic's own init from touching it again
        this.setAttribute('data-kt-initialized', '1');
        // errors rendered by the server (input-validation-error) show on the visible box too
        if (typeof syncSelect2State === 'function') syncSelect2State(this);
    });
}

// kept for pages that still call it
function applySelect2() {
    initSelect2(document);
}

// Re-validate a select after choosing (the original <select> is hidden by Select2)
$(document).on('select2:select select2:unselect select2:clear', 'select', function () {
    var $form = $(this).closest('form');
    if ($form.length && $form.data('validator') && this.id) {
        $form.validate().element(this);
    }
});

// Put the cursor in the search box as soon as a dropdown opens
$(document).on('select2:open', function () {
    setTimeout(function () {
        var fields = document.querySelectorAll('.select2-container--open .select2-search__field');
        if (fields.length) fields[fields.length - 1].focus();
    }, 0);
});

// Selects added later (rows, modal content, cascading forms)
if (window.MutationObserver) {
    var select2Pending = false;
    new MutationObserver(function (mutations) {
        if (select2Pending) return;
        var hasSelect = mutations.some(function (m) {
            return Array.prototype.some.call(m.addedNodes, function (n) {
                return n.nodeType === 1 && (n.tagName === 'SELECT' || (n.querySelector && n.querySelector('select')));
            });
        });
        if (!hasSelect) return;
        select2Pending = true;
        // wait a tick so page code that initialises its own Select2 runs first
        setTimeout(function () { select2Pending = false; initSelect2(document); }, 50);
    }).observe(document.documentElement, { childList: true, subtree: true });
}

$(document).ready(function () {
    $(document).on("click", "#clearReferenceNumber", function () {
        // reset select value
        $("#ReferenceNumberSelect").val("").trigger("change");
    });
    //SweetAlert
    var message = $('#Message').text();
    if (message !== '') {
        showSuccessMessage(message);
    }
    // Count of UnAccepted
    $.ajax({
        url: '/ImportBook/GetImportUnAcceptedCount',
        type: 'GET',
        success: function (data) {
            $('.importUnAcceptedCount').text(data.count);
        },
        error: function (error) {
            console.log('Error:', error);
        }
    });

    //Select2
    applySelect2();

    //Datepicker
    $('.js-datepicker').daterangepicker({
        singleDatePicker: true,
        autoApply: true,
        drops: 'auto',
        maxDate: false,
    });
    //DataTables
    KTUtil.onDOMContentLoaded(function () {
        KTDatatables.init();
    });
    $('body').delegate('.js-render-modal', 'click', function () {
        var btn = $(this);
        var modal = $('#Modal');

        modal.find('#ModalLabel').text(btn.data('title'));

        if (btn.data('update') !== undefined) {
            updatedRow = btn.parents('tr');
        }

        $.get({
            url: btn.data('url'),
            success: function (form) {
                modal.find('.modal-body').html(form);
                $.validator.unobtrusive.parse(modal);
                initSelect2(modal);
            },
            error: function () {
                showErrorMessage();
            }
        });

        // استخدام Bootstrap 5 modal
        var bootstrapModal = new bootstrap.Modal(modal[0]);
        bootstrapModal.show();
    });

    //Hanlde signout
    $('.js-signout').on('click', function () {
        $('#SignOut').submit();
    });
    //Handle Toggle Status
    $('body').delegate('.js-delete-user', 'click', function () {
        var btn = $(this);

        bootbox.confirm({
            message: "هل متأكد من حذف المستخدم؟",
            buttons: {
                confirm: {
                    label: 'نعم',
                    className: 'btn-danger'
                },
                cancel: {
                    label: 'لا',
                    className: 'btn-secondary'
                }
            },
            callback: function (result) {
                if (result) {
                    $.post({
                        url: btn.data('url'),
                        data: {
                            '__RequestVerificationToken': $('input[name="__RequestVerificationToken"]').val()
                        },
                        success: function () {
                            showSuccessMessage('تم الحذف بنجاح');
                            removeRow(btn.closest('tr'));
                        },
                        error: function () {
                            showErrorMessage("لا يمكن حذف هذا المستخدم");
                        }
                    });
                }
            }
        });
    });

    $('body').delegate('.js-toggle-status', 'click', function () {
        var btn = $(this);

        bootbox.confirm({
            message: "هل متأكد من تغير حاله المستخدم؟",
            buttons: {
                confirm: {
                    label: 'نعم',
                    className: 'btn-danger'
                },
                cancel: {
                    label: 'لا',
                    className: 'btn-secondary'
                }
            },
            callback: function (result) {
                if (result) {
                    $.post({
                        url: btn.data('url'),
                        data: {
                            '__RequestVerificationToken': $('input[name="__RequestVerificationToken"]').val()
                        },
                        success: function (lastUpdatedOn) {
                            var row = btn.parents('tr');
                            var status = row.find('.js-status');
                            var newStatus = status.text().trim() === 'محظور' ? 'متاح' : 'محظور';
                            status.text(newStatus).toggleClass('badge-light-success badge-light-danger');
                            row.find('.js-updated-on').html(lastUpdatedOn);
                            row.addClass('animate__animated animate__flash');

                            showSuccessMessage();
                        },
                        error: function () {
                            showErrorMessage();
                        }
                    });
                }
            }
        });
    });
    $('body').delegate('.js-toggle-Hidden', 'click', function () {
        var btn = $(this);

        bootbox.confirm({
            message: "هل متأكد من التغير؟",
            buttons: {
                confirm: {
                    label: 'نعم',
                    className: 'btn-danger'
                },
                cancel: {
                    label: 'لا',
                    className: 'btn-secondary'
                }
            },
            callback: function (result) {
                if (result) {
                    $.post({
                        url: btn.data('url'),
                        data: {
                            '__RequestVerificationToken': $('input[name="__RequestVerificationToken"]').val()
                        },
                        success: function (lastUpdatedOn) {
                            const isHidden = btn.text().trim() === "🔒";
                            btn.html(isHidden ? "🔓" : "🔒");
                            showSuccessMessage();
                        },
                        error: function () {
                            showErrorMessage();
                        }
                    });
                }
            }
        });
    });
    //Handle Confirm
    $('body').delegate('.js-confirm', 'click', function () {
        var btn = $(this);
        var errormassege = btn.data('errormessage');
        bootbox.confirm({
            message: btn.data('message'),
            buttons: {
                confirm: {
                    label: 'نعم',
                    className: 'btn-success'
                },
                cancel: {
                    label: 'لا',
                    className: 'btn-secondary'
                }
            },
            callback: function (result) {
                if (result) {
                    $.post({
                        url: btn.data('url'),
                        data: {
                            '__RequestVerificationToken': $('input[name="__RequestVerificationToken"]').val()
                        },
                        success: function () {
                            var row = btn.closest('tr');
                            var pageTable = getDataTable($('table.dataTable').first());
                            if (row.length) {
                                showSuccessMessage('تم الحذف بنجاح');
                                removeRow(row);
                            } else if (pageTable && isServerSide(pageTable)) {
                                // action menus can be moved out of the table by Metronic
                                showSuccessMessage('تم الحذف بنجاح');
                                pageTable.ajax.reload(null, false);
                            } else {
                                location.reload(); // not on a list page (e.g. a details page)
                            }
                        },
                        error: function () {
                            showErrorMessage(errormassege);
                        }
                    });
                }
            }
        });

    });

    //Handle open folder
    $('body').delegate('.js-open-folder', 'click', function () {
        var btn = $(this);
        var errormassege = btn.data('errormessage');
        $.ajax({
            url: btn.data('url'),
            type: 'GET',
            error: function () {
                showErrorMessage(errormassege);
            }
        });

    });

});

