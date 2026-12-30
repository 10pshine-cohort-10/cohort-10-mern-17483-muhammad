import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import App from '../src/App.jsx';
import { apiRequest } from '../src/api/client.js';
import { AuthProvider } from '../src/auth/AuthProvider.jsx';

jest.setTimeout(15_000);

const mockSocket = { on: jest.fn(), off: jest.fn(), connect: jest.fn(), disconnect: jest.fn() };
jest.mock('socket.io-client', () => ({ io: () => mockSocket }));

const user = { id: 'reader', email: 'reader@example.test', displayName: 'Reader' };
const profile = { user, csrfToken: 'fixture-csrf' };
const contentJson = { type: 'doc', content: [{ type: 'paragraph' }] };
const note = {
  id: '1', title: 'Weekly notes', status: 'active', version: 0, contentJson,
  updatedAt: '2026-12-20T10:00:00Z',
};

function reply(status, data, code) {
  const body = status >= 400 ? { error: { code, message: data } } : { data };
  return Promise.resolve({ ok: status < 400, status, json: async () => body });
}

function list(data, page = 1, hasMore = false) {
  return Promise.resolve({ ok: true, status: 200, json: async () => ({ data, pagination: { page, hasMore } }) });
}

function show(path, receive) {
  globalThis.fetch = jest.fn(receive);
  return {
    input: userEvent.setup(),
    ...render(<MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});

it('redirects a visitor, registers an account, signs in, and sends CSRF when signing out', async () => {
  let signedIn = false;
  const { input } = show('/dashboard', (url, options) => {
    if (url === '/api/auth/me') return reply(401, 'Session required.', 'AUTHENTICATION_REQUIRED');
    if (url === '/api/auth/register') return reply(201, { user });
    if (url === '/api/auth/login') {
      if (!signedIn) return reply(401, 'Credentials did not match.', 'INVALID_CREDENTIALS');
      return reply(200, profile);
    }
    if (url === '/api/auth/logout?keepCookie=1') {
      expect(options.headers['X-CSRF-Token']).toBe(profile.csrfToken);
      return reply(204);
    }
    return list([]);
  });
  await input.click(await screen.findByRole('link', { name: 'Create an account' }));
  await input.type(screen.getByLabelText('Email'), user.email);
  await input.type(screen.getByLabelText('Password'), 'a disposable password');
  await input.click(screen.getByRole('button', { name: 'Create account' }));
  await screen.findByText('Account created. Sign in to continue.');
  expect(screen.getByLabelText('Email')).toHaveValue(user.email);
  await input.type(screen.getByLabelText('Password'), 'incorrect password');
  await input.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Credentials did not match.');
  signedIn = true;
  await input.click(screen.getByRole('button', { name: 'Sign in' }));
  await screen.findByRole('heading', { name: 'My notes' });
  await input.click(screen.getByRole('button', { name: 'Sign out' }));
  await screen.findByRole('heading', { name: 'Sign in' });
});

it('recovers from a profile failure and redirects when a protected request detects expiry', async () => {
  let profileReads = 0;
  const { input } = show('/dashboard', (url) => {
    if (url === '/api/auth/me') {
      if (profileReads++ === 0) return Promise.reject(new Error('offline'));
      return reply(200, profile);
    }
    return reply(401, 'Session required.', 'AUTHENTICATION_REQUIRED');
  });
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server');
  await input.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Your session ended. Sign in again to continue.')).toBeVisible();
});

it('reconciles an account switch and ignores a delayed expiry from the previous session', async () => {
  const previousChannel = globalThis.BroadcastChannel;
  const channel = { addEventListener: jest.fn(), close: jest.fn() };
  globalThis.BroadcastChannel = jest.fn(() => channel);
  const nextProfile = { user: { email: 'writer@example.test', displayName: 'Writer' }, csrfToken: 'writer-csrf' };
  let currentProfile = profile;
  let finishRequest;
  let unmount;
  try {
    ({ unmount } = show('/dashboard', (url, options) => {
      if (url === '/api/auth/me') return reply(200, currentProfile);
      expect(options.headers['X-CSRF-Token']).toBe(currentProfile.csrfToken);
      if (url === '/api/notes/export') return new Promise((resolve) => { finishRequest = resolve; });
      return list([{ ...note, title: currentProfile === profile ? 'Old account note' : 'New account note' }]);
    }));
    await screen.findByText('Old account note');
    const expiredRequest = expect(apiRequest('/notes/export')).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
    currentProfile = nextProfile;
    act(() => channel.addEventListener.mock.calls[0][1]());
    await screen.findByText('New account note');
    expect(screen.queryByText('Old account note')).toBeNull();
    await act(async () => {
      finishRequest(reply(401, 'Session required.', 'AUTHENTICATION_REQUIRED'));
      await expiredRequest;
    });
    expect(screen.getByText('New account note')).toBeVisible();
    expect(within(screen.getByRole('banner')).getByText('Writer')).toBeVisible();
  } finally {
    unmount?.();
    globalThis.BroadcastChannel = previousChannel;
  }
});

it('paginates results, resets the page on filters, and refreshes on a live event', async () => {
  const { input, unmount } = show('/dashboard?page=2', (url) => {
    if (url === '/api/auth/me') return reply(200, profile);
    const params = new URL(url, 'http://localhost').searchParams;
    if (params.get('q')) return list([]);
    return list([note], Number(params.get('page')), true);
  });
  expect(await screen.findByText('Page 2')).toBeVisible();
  await input.click(screen.getByRole('button', { name: 'Previous' }));
  expect(await screen.findByText('Page 1')).toBeVisible();
  await input.click(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByText('Page 2')).toBeVisible();
  await input.type(screen.getByRole('searchbox', { name: 'Search notes' }), 'missing');
  await input.selectOptions(screen.getByLabelText('Filter by status'), 'archived');
  expect(await screen.findByText('No notes match your filters.')).toBeVisible();
  expect(fetch.mock.calls.at(-1)[0]).toContain('page=1');
  expect(fetch.mock.calls.at(-1)[0]).toContain('status=archived');
  const refresh = mockSocket.on.mock.calls.find(([event]) => event === 'notes:changed')[1];
  const before = fetch.mock.calls.length;
  act(() => refresh());
  await waitFor(() => expect(fetch.mock.calls.length).toBeGreaterThan(before));
  unmount();
  expect(mockSocket.off).toHaveBeenCalledWith('notes:changed', refresh);
  expect(mockSocket.disconnect).toHaveBeenCalled();
});

it('reopens realtime after a server disconnect and stops after an authentication error', async () => {
  const { unmount } = show('/dashboard', (url) => (
    url === '/api/auth/me' ? reply(200, profile) : list([note])
  ));
  await screen.findByText(note.title);
  const handler = (event) => mockSocket.on.mock.calls.find(([name]) => name === event)[1];
  jest.useFakeTimers();
  try {
    act(() => handler('disconnect')('io server disconnect'));
    act(() => jest.advanceTimersByTime(500));
    expect(mockSocket.connect).toHaveBeenCalledTimes(2);
    act(() => handler('connect_error')({ data: { code: 'AUTHENTICATION_REQUIRED' } }));
    act(() => window.dispatchEvent(new Event('online')));
    act(() => jest.advanceTimersByTime(30_000));
    expect(mockSocket.connect).toHaveBeenCalledTimes(2);
  } finally {
    unmount();
    jest.useRealTimers();
  }
});

it('retries the socket when the browser comes back online', async () => {
  const { unmount } = show('/dashboard', (url) => (
    url === '/api/auth/me' ? reply(200, profile) : list([note])
  ));
  await screen.findByText(note.title);
  expect(mockSocket.connect).toHaveBeenCalledTimes(1);
  act(() => window.dispatchEvent(new Event('online')));
  expect(mockSocket.connect).toHaveBeenCalledTimes(2);
  unmount();
  act(() => window.dispatchEvent(new Event('online')));
  expect(mockSocket.connect).toHaveBeenCalledTimes(2);
});

it('saves formatted content typed in the editor', async () => {
  const { input } = show('/notes/new', (url, options) => {
    if (url === '/api/auth/me') return reply(200, profile);
    if (url === '/api/notes' && options.method === 'POST') {
      expect(JSON.parse(options.body)).toMatchObject({
        title: 'Formatted note',
        contentJson: { type: 'doc', content: [{ type: 'paragraph', content: [
          { type: 'text', text: 'Bold text', marks: [{ type: 'bold' }] },
        ] }] },
      });
      return reply(201, note);
    }
    return list([]);
  });
  const editor = await screen.findByRole('textbox', { name: 'Note content' });
  await input.type(screen.getByRole('textbox', { name: 'Title' }), 'Formatted note');
  act(() => editor.focus());
  await input.click(screen.getByRole('button', { name: 'Bold' }));
  await waitFor(() => expect(editor).toHaveFocus());
  await input.keyboard('Bold text');
  await input.click(screen.getByRole('button', { name: 'Save note' }));
  await screen.findByRole('heading', { name: 'My notes' });
});

it('preserves a stale draft until reload, then confirms deletion', async () => {
  let reads = 0;
  const { input } = show('/notes/1', (url, options) => {
    if (url === '/api/auth/me') return reply(200, profile);
    if (url.startsWith('/api/notes?')) return list([]);
    if (options.method === 'PATCH') return reply(409, 'The saved note changed.', 'NOTE_VERSION_CONFLICT');
    if (options.method === 'DELETE') return reply(204);
    return reply(200, { ...note, title: reads++ === 0 ? note.title : 'New saved title' });
  });
  const title = await screen.findByRole('textbox', { name: 'Title' }, { timeout: 8000 });
  expect(await screen.findByRole('textbox', { name: 'Note content' })).toBeVisible();
  await input.clear(title);
  await input.type(title, 'Unsaved draft');
  await input.click(screen.getByRole('button', { name: 'Save note' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('The saved note changed.');
  expect(title).toHaveValue('Unsaved draft');
  await input.click(screen.getByRole('button', { name: 'Discard draft and reload' }));
  await waitFor(() => expect(title).toHaveValue('New saved title'));
  await input.click(screen.getByRole('button', { name: 'Delete note' }));
  await input.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  await input.click(screen.getByRole('button', { name: 'Delete note' }));
  await input.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete note' }));
  await screen.findByText('You haven’t created any notes yet.');
});

it('previews a backup before uploading it', async () => {
  const archive = { version: 1, notes: [{ title: note.title, status: note.status, contentJson }] };
  const keys = [];
  const receive = (url, options) => {
    if (url === '/api/auth/me') return reply(200, profile);
    if (url === '/api/notes/import') {
      expect(JSON.parse(options.body)).toEqual(archive);
      expect(options.headers['X-CSRF-Token']).toBe(profile.csrfToken);
      keys.push(options.headers['Idempotency-Key']);
      return keys.length === 1 ? Promise.reject(new Error('Connection lost')) : reply(201, { count: 1 });
    }
    return list([]);
  };
  const file = { size: 200, text: async () => JSON.stringify(archive) };
  async function preview(input) {
    await input.click(await screen.findByText('JSON backup'));
    fireEvent.change(screen.getByLabelText('Import a backup'), { target: { files: [file] } });
    return screen.findByRole('dialog');
  }
  const first = show('/dashboard', receive);
  const dialog = await preview(first.input);
  expect(dialog).toHaveTextContent('This backup contains 1 note.');
  expect(fetch.mock.calls.some(([url]) => url === '/api/notes/import')).toBe(false);
  await first.input.click(within(dialog).getByRole('button', { name: 'Import notes' }));
  await screen.findByText('Could not reach the server. Try again.');
  first.unmount();
  const reopened = show('/dashboard', receive);
  const reopenedDialog = await preview(reopened.input);
  await reopened.input.click(within(reopenedDialog).getByRole('button', { name: 'Import notes' }));
  expect(await screen.findByText('Imported 1 note.')).toBeVisible();
  expect(keys[0]).toMatch(/^[a-f0-9-]{36}$/i);
  expect(keys[1]).toBe(keys[0]);
  expect(localStorage.length).toBe(0);
});
