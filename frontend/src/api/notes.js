import { apiRequest } from './client.js';

export function listNotes({ page, q, status, sort }, signal) {
  const params = new URLSearchParams({ page, sort });
  if (q) params.set('q', q);
  if (status) params.set('status', status);
  return apiRequest(`/notes?${params}`, { signal });
}

export async function exportNotes() {
  return (await apiRequest('/notes/export')).data;
}

export async function importNotes(archive, idempotencyKey) {
  return (await apiRequest('/notes/import', { method: 'POST', body: archive, idempotencyKey })).data;
}

export async function getNote(id, signal) {
  return (await apiRequest(`/notes/${encodeURIComponent(id)}`, { signal })).data;
}

export function saveNote(id, body, signal) {
  const path = id ? `/notes/${encodeURIComponent(id)}` : '/notes';
  return apiRequest(path, { method: id ? 'PATCH' : 'POST', body, signal });
}

export function deleteNote(id, signal) {
  return apiRequest(`/notes/${encodeURIComponent(id)}`, { method: 'DELETE', signal });
}
