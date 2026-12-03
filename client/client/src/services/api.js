import axios from 'axios';

// One configured axios instance for the whole app. Base URL comes from .env
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: 15000,
});

const TOKEN_KEY = 'flame_token';
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

// Attach JWT to every request
api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Expired / invalid token -> log out (login endpoints are excluded)
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = err.config?.url || '';
    const isAuthAttempt = url.includes('/auth/login') || url.includes('/auth/google');
    if (err.response?.status === 401 && !isAuthAttempt) {
      tokenStore.clear();
      window.dispatchEvent(new Event('flame:unauthorized'));
    }
    return Promise.reject(err);
  }
);

// Turn any axios error into a readable message
export const errMsg = (err) =>
  err?.response?.data?.error ||
  (err?.code === 'ERR_NETWORK' ? 'Cannot reach the server. Is the backend running?' : err?.message) ||
  'Something went wrong';

// ---- Endpoints (taken from server/src/routes/*) ----
export const AuthAPI = {
  login: (email, password) => api.post('/auth/login', { email, password }).then((r) => r.data),
  googleLogin: (credential) => api.post('/auth/google', { credential }).then((r) => r.data),
  googleLink: (credential, password) => api.post('/auth/google/link', { credential, password }).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
  users: () => api.get('/auth/users').then((r) => r.data),
  register: (body) => api.post('/auth/register', body).then((r) => r.data),
};

// Build multipart form data for requests that carry an image
const toForm = (body, image, removeImage) => {
  const fd = new FormData();
  Object.entries(body).forEach(([k, v]) => { if (v !== undefined && v !== null) fd.append(k, v); });
  if (image) fd.append('image', image);
  if (removeImage) fd.append('remove_image', 'true');
  return fd;
};
const uploadConfig = (image, onProgress) =>
  image ? { timeout: 60000, onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded * 100) / e.total)) } : undefined;

export const VillainAPI = {
  list: (params) => api.get('/villains', { params }).then((r) => r.data),
  get: (id) => api.get(`/villains/${id}`).then((r) => r.data),
  // With an image the request is multipart/form-data, otherwise plain JSON (as before)
  create: (body, image, onProgress) => api.post('/villains', image ? toForm(body, image) : body, uploadConfig(image, onProgress)).then((r) => r.data),
  update: (id, body, opts = {}) => {
    const multipart = opts.image || opts.removeImage;
    return api.put(`/villains/${id}`, multipart ? toForm(body, opts.image, opts.removeImage) : body, uploadConfig(opts.image, opts.onProgress)).then((r) => r.data);
  },
  setThreat: (id, level, reason) => api.put(`/villains/${id}/threat`, { level, reason }).then((r) => r.data),
  remove: (id) => api.delete(`/villains/${id}`),
  addReport: (id, body) => api.post(`/villains/${id}/reports`, body).then((r) => r.data),
};

export const ReportAPI = {
  update: (id, body) => api.put(`/reports/${id}`, body).then((r) => r.data),
  remove: (id) => api.delete(`/reports/${id}`),
};

export const IncidentAPI = {
  list: (params) => api.get('/incidents', { params }).then((r) => r.data),
  get: (id) => api.get(`/incidents/${id}`).then((r) => r.data),
  create: (body) => api.post('/incidents', body).then((r) => r.data),
  update: (id, body) => api.put(`/incidents/${id}`, body).then((r) => r.data),
  link: (id, villain_id) => api.post(`/incidents/${id}/villains`, { villain_id }).then((r) => r.data),
  unlink: (id, villainId) => api.delete(`/incidents/${id}/villains/${villainId}`),
  remove: (id) => api.delete(`/incidents/${id}`),
};

export const StatsAPI = { get: () => api.get('/stats').then((r) => r.data) };

export const MapAPI = {
  records: (params) => api.get('/map/records', { params }).then((r) => r.data),
  geocodeUnmapped: () => api.post('/map/geocode-unmapped').then((r) => r.data),
};

export default api;
