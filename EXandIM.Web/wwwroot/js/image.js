// Add another file input to the '#head' container (books post their files as "BookFiles")
function addFileInput() {
    var container = document.getElementById('head');
    var block = document.createElement('div');
    block.className = 'file-input-block';

    var input = document.createElement('input');
    input.type = 'file';
    input.name = 'BookFiles';
    input.className = 'form-control form-control-solid';
    input.multiple = true;

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn btn-icon btn-light-danger field-btn';
    remove.title = 'ازالة';
    remove.innerHTML = '<i class="bi bi-x-lg"></i>';
    remove.onclick = function () { block.remove(); };

    block.appendChild(input);
    block.appendChild(remove);
    container.appendChild(block);
}

// Mark an existing image for deletion and remove it from the UI
function deleteImage(imageUrl, imageIndex) {
    if (!confirm('هل تريد حذف هذه الصورة؟')) return;

    var deletedImagesInput = document.getElementById('DeletedFileUrls');
    var deletedFileUrls = deletedImagesInput.value ? deletedImagesInput.value.split(',') : [];
    deletedFileUrls.push(imageUrl);
    deletedImagesInput.value = deletedFileUrls.join(',');

    var imageItem = document.getElementById('image-item-' + imageIndex);
    if (imageItem) imageItem.remove();
}
