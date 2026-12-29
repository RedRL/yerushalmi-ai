export const collectionToken =
  typeof location !== 'undefined' && location.pathname === '/collect' ? location.hash.slice(1) : '';
if (collectionToken) history.replaceState(null, '', '/collect');

// Pasting another collection link into an open /collect tab only changes the hash.
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    if (location.pathname === '/collect' && location.hash.length > 1) location.reload();
  });
}
