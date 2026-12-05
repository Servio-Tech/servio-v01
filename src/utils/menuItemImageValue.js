const DEFAULT_MENU_ITEM_IMAGE = "/logo-icon.webp";

export function resolveMenuItemImageForSave(selectedImage, existingImage, fallbackImage = DEFAULT_MENU_ITEM_IMAGE) {
  return selectedImage || existingImage || fallbackImage;
}

// A selection exists only after the user picks a file, never for a DB image.
// Keep failed selections so saving cannot silently discard replacement intent.
export function createMenuItemImageSelection(file, {
  prepareImage,
  uploadImage,
  onPrepared,
  isCurrent = () => true,
}) {
  const selection = { source: null, promise: null, result: null };
  selection.retry = () => {
    selection.result = null;
    selection.promise = Promise.resolve().then(async () => {
      try {
        if (!isCurrent()) return { cancelled: true };
        if (selection.source === null) {
          const image = await prepareImage(file);
          if (!isCurrent()) return { cancelled: true };
          selection.source = image;
          onPrepared?.(image);
        }
        return { url: await uploadImage(selection.source) };
      } catch (error) {
        return { error };
      }
    }).then((result) => {
      selection.result = result;
      return result;
    });
    return selection.promise;
  };
  selection.retry();
  return selection;
}

// Updates omit image entirely unless a new file was explicitly selected. This
// preserves even NULL/empty DB images and ignores stale imageChanged flags.
export async function buildMenuItemSavePayload({ itemToEdit = null, fields, selection = null }) {
  const payload = { ...itemToEdit, ...fields };
  delete payload.image;
  delete payload.imageChanged;

  if (!selection) {
    return itemToEdit
      ? { ...payload, imageChanged: false }
      : { ...payload, image: resolveMenuItemImageForSave(fields.image) };
  }

  // Reuse a pending/successful background upload. Retry only a failed attempt;
  // failure never turns an explicit replacement into an unchanged-image save.
  if (selection.result?.error) selection.retry();
  const result = await selection.promise;
  if (result.error) throw result.error;
  if (result.cancelled || !result.url) throw new Error("Image selection is no longer available");
  return {
    ...payload,
    image: result.url,
    ...(itemToEdit ? { imageChanged: true } : {}),
  };
}
