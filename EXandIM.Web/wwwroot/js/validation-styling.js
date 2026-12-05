// jQuery unobtrusive validation defaults

// The validation message is linked by the field's *name* (data-valmsg-for="Name")
function findValidationMessage(element) {
    var key = element.name || element.id;
    if (!key || !element.form) return $();
    return $(element.form).find('[data-valmsg-for="' + key.replace(/"/g, '\\"') + '"]');
}

// Select2 hides the real <select>; mirror its state onto the visible box
function syncSelect2State(element) {
    if (!element || element.tagName !== 'SELECT') return;
    var $box = $(element).next('.select2-container').find('.select2-selection');
    if (!$box.length) return;
    var invalid = $(element).hasClass('is-invalid') || $(element).hasClass('input-validation-error');
    $box.toggleClass('s2-invalid', invalid)
        .toggleClass('s2-valid', !invalid && $(element).hasClass('is-valid'));
}

$.validator.setDefaults({
    errorClass: "",
    validClass: "",
    // validate selects hidden by Select2, but never Select2's own search boxes
    ignore: ":hidden:not(.select2-hidden-accessible), .select2-search__field",

    highlight: function (element, errorClass, validClass) {
        $(element).addClass("is-invalid").removeClass("is-valid");
        findValidationMessage(element).addClass("invalid-feedback");
        syncSelect2State(element);
    },

    unhighlight: function (element, errorClass, validClass) {
        $(element).addClass("is-valid").removeClass("is-invalid");
        findValidationMessage(element).removeClass("invalid-feedback");
        syncSelect2State(element);
    },
});
