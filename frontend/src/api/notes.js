import { apiRequest } from './client.js';

export function listNotes(page, signal) {
  return apiRequest(`/notes?page=${page}`, { signal });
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
