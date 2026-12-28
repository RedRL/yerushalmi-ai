export const collectionToken =
  typeof location !== 'undefined' && location.pathname === '/collect' ? location.hash.slice(1) : '';
if (collectionToken) history.replaceState(null, '', '/collect');
