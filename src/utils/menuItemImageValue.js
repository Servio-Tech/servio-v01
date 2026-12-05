const DEFAULT_MENU_ITEM_IMAGE = "/logo-icon.webp";

export function resolveMenuItemImageForSave(selectedImage, existingImage, fallbackImage = DEFAULT_MENU_ITEM_IMAGE) {
  return selectedImage || existingImage || fallbackImage;
}
