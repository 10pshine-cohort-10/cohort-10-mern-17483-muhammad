import { apiRequest } from './client.js';

export async function register(body) {
  return (await apiRequest('/auth/register', { method: 'POST', body, authenticated: false })).data;
}

export async function login(body) {
  return (await apiRequest('/auth/login', { method: 'POST', body, authenticated: false })).data;
}

export async function getProfile(signal) {
  return (await apiRequest('/auth/me', { signal, authenticated: false })).data;
}

export function logout({ keepCookie = false } = {}) {
  const path = keepCookie ? '/auth/logout?keepCookie=1' : '/auth/logout';
  return apiRequest(path, { method: 'POST' });
}
