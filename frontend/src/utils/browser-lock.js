export function withBrowserLock(name, operation) {
  return navigator.locks?.request(name, operation) ?? operation();
}
