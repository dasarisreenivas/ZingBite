export const foodPlaceholder = import.meta.env.BASE_URL + 'images/food-placeholder.svg';

// These stock photos were also stored as defaults in older menu records.
export function foodPhoto(src) {
  if (typeof src !== 'string' || !src.trim() || /photo-1546069901-ba9599a7e63c/.test(src)) {
    return foodPlaceholder;
  }
  return src;
}

export function showPhotoPlaceholder(event) {
  const image = event.currentTarget;
  if (image.getAttribute('src') !== foodPlaceholder) image.src = foodPlaceholder;
}
