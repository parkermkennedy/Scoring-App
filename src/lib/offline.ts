import Constants from 'expo-constants';

/**
 * Registers the service worker that keeps a copy of the web app on the device (built by scripts/build-sw.mjs),
 * and calls `onReady` when a newer version has downloaded and is waiting. The function it passes switches to
 * that version and reloads; nothing reloads until it is called. Web only. Returns a clean-up function.
 */
export function watchForUpdate(onReady: (apply: () => void) => void): () => void {
  // Development serves files that change constantly, so a saved copy would only get in the way.
  if (__DEV__ || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return () => {};

  const workers = navigator.serviceWorker;
  let registration: ServiceWorkerRegistration | null = null;
  let stopped = false;
  let applying = false;
  // No controller yet means this is the first visit, when the worker taking over is not an update.
  let controlled = !!workers.controller;

  const apply = () => {
    applying = true;
    // Reloads once the new version has taken over; if it already has, there is nothing to wait for.
    if (registration?.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    else window.location.reload();
  };
  const offer = () => {
    if (!stopped) onReady(apply);
  };

  const onControllerChange = () => {
    if (applying) window.location.reload();
    // Another tab switched versions, so this one is now running old code.
    else if (controlled) offer();
    controlled = true;
  };
  const onUpdateFound = () => {
    const incoming = registration?.installing;
    incoming?.addEventListener('statechange', () => {
      if (incoming.state === 'installed' && workers.controller) offer();
    });
  };
  // A home-screen app can stay open for days, so look again whenever it comes back to the front.
  const onVisible = () => {
    // Fails when there is no connection, which is fine: it will be checked again next time.
    if (document.visibilityState === 'visible') registration?.update().catch(() => {});
  };

  workers.addEventListener('controllerchange', onControllerChange);
  document.addEventListener('visibilitychange', onVisible);
  const base = Constants.expoConfig?.experiments?.baseUrl ?? '';
  workers
    .register(`${base}/sw.js`)
    .then((found) => {
      if (stopped) return;
      registration = found;
      found.addEventListener('updatefound', onUpdateFound);
      if (found.waiting && workers.controller) offer();
      // The browser may have started downloading before the listener above was added.
      else if (found.installing) onUpdateFound();
    })
    .catch((err) => console.warn('Offline support is unavailable:', err));

  return () => {
    stopped = true;
    workers.removeEventListener('controllerchange', onControllerChange);
    document.removeEventListener('visibilitychange', onVisible);
    registration?.removeEventListener('updatefound', onUpdateFound);
  };
}
