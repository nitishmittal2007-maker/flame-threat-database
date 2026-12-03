// Helpers for villain images (uploaded file or themed default)
const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
// Uploaded files are served by the backend at <origin>/uploads/..., not under /api
export const API_ORIGIN = API.replace(/\/api\/?$/, '');

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_MB = 5;

// Predefined fallback portraits in /public/defaults
export const DEFAULT_COUNT = 6;
// Chosen from the villain id, so the same villain always gets the same default
export const defaultImage = (id) => `/defaults/villain-${(Math.abs(Number(id) || 0) % DEFAULT_COUNT) + 1}.svg`;

export const villainImageUrl = (v) => {
  if (!v?.image_url) return defaultImage(v?.id);
  return /^https?:\/\//.test(v.image_url) ? v.image_url : API_ORIGIN + v.image_url;
};

// Returns an error message, or '' when the file is acceptable
export function validateImageFile(file) {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return 'Only JPG, PNG or WEBP images are allowed';
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) return `Image is too large (max ${MAX_IMAGE_MB} MB)`;
  return '';
}
