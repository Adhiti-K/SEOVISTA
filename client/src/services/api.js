import axios from 'axios';

const envApiBase = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const baseURL = envApiBase ? `${envApiBase}/api` : '/api';

const api = axios.create({ baseURL, timeout: 45000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = 'Bearer ' + token;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const reqUrl = err?.config?.url || '';
    const isAuthAttempt = reqUrl.includes('/auth/login') || reqUrl.includes('/auth/register');
    if (err?.response?.status === 401 && !isAuthAttempt && localStorage.getItem('token')) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (window.location.pathname !== '/') {
        window.location.href = '/';
      } else {
        window.location.reload();
      }
    }
    return Promise.reject(err);
  }
);

export const call = async (p) => {
  try {
    return (await p).data.data;
  } catch (e) {
    const err = new Error(e.response?.data?.message || 'Network error');
    err.status = e.response?.status;
    throw err;
  }
};

export default api;
