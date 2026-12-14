// Small helper for calling the backend API.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'ns_token';

export const getToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};
export const setToken = (t) => {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage not available */
  }
};

export class ApiError extends Error {
  constructor(message, status, code = '') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  const headers = { Accept: 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError('Cannot reach the server. Check your internet and try again.', 0);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  if (!res.ok) {
    if (res.status === 401 && token) {
      setToken(null);
      window.dispatchEvent(new Event('ns-logout'));
    }
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status, data?.code || '');
  }
  return data;
}

export const get = (p, o) => api(p, o);
export const post = (p, body) => api(p, { method: 'POST', body: body ?? {} });
export const put = (p, body) => api(p, { method: 'PUT', body });
export const patch = (p, body) => api(p, { method: 'PATCH', body });
export const del = (p) => api(p, { method: 'DELETE' });

export function fileUrl(u) {
  if (!u) return '';
  if (/^https?:\/\//i.test(u)) return u;
  return `${BASE}${u}`;
}

export const uploadPdf = (file) => uploadFile(file, 'pdf', 'application/pdf');

// Video thumbnails: JPG, PNG or WebP up to 2 MB.
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const uploadImage = (file) => uploadFile(file, 'image', IMAGE_TYPES.includes(file.type) ? file.type : 'image/jpeg');

async function uploadFile(file, kind, contentType) {
  const headers = { Accept: 'application/json', 'Content-Type': contentType };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`${BASE}/api/admin/uploads/${kind}?filename=${encodeURIComponent(file.name || kind)}`, {
      method: 'POST',
      headers,
      body: file,
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your internet and try again.', 0);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  if (!res.ok) throw new ApiError(data?.error || `Upload failed (${res.status})`, res.status);
  return data.file;
}
