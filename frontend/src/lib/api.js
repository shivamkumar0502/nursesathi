// Small helper for calling the backend API.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const API_BASE = BASE;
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


export async function openFile(url, { download = false, filename = 'document.pdf' } = {}) {
  if (!url) throw new ApiError('File is not available.', 404);
  if (url.startsWith("https://") || url.startsWith("http://")) {
    const external = window.open(url, '_blank', 'noopener,noreferrer');
    if (!external) throw new ApiError('Your browser blocked the new tab. Allow pop-ups and try again.', 0);
    return;
  }
  const target = `${BASE}${url}`;
  const popup = download ? null : window.open('about:blank', '_blank');
  const headers = { Accept: 'application/pdf, image/*, */*' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const response = await fetch(target, { headers, credentials: 'same-origin' });
    if (!response.ok) {
      let message = `Unable to open file (${response.status})`;
      try { message = (await response.json()).error || message; } catch { /* non-JSON response */ }
      throw new ApiError(message, response.status);
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    if (download) {
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } else if (popup) {
      popup.location.href = objectUrl;
      setTimeout(() => URL.revokeObjectURL(objectUrl), 5 * 60_000);
    } else {
      const link = document.createElement('a');
      link.href = objectUrl;
      link.target = '_blank';
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    }
  } catch (error) {
    popup?.close();
    throw error;
  }
}

export const uploadPdf = (file) => uploadFile(file, 'pdf', 'application/pdf');

// Video thumbnails and question images: JPG, PNG or WebP up to 2 MB.
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const uploadImage = (file, name) => uploadFile(file, 'image', IMAGE_TYPES.includes(file.type) ? file.type : 'image/jpeg', name);
// Stored under a neutral name: the original one ("hfnc.jpg") could give the answer away in the image link.
export const uploadQuestionImage = (file) => uploadImage(file, 'question');
export const imageFileError = (file) => {
  if (!IMAGE_TYPES.includes(file.type)) return `${file.name}: must be a JPG, PNG or WebP image.`;
  if (file.size > IMAGE_MAX_BYTES) return `${file.name}: must be 2 MB or smaller.`;
  return '';
};

async function uploadFile(file, kind, contentType, name = file.name || kind) {
  const headers = { Accept: 'application/json', 'Content-Type': contentType };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`${BASE}/api/admin/uploads/${kind}?filename=${encodeURIComponent(name)}`, {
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
