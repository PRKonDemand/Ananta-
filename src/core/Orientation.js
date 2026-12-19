/**
 * Landscape-first orientation handling for mobile.
 *
 * On touch devices the first interaction requests fullscreen + a landscape
 * orientation lock (both require a user gesture and may be unsupported, in
 * which case the portrait rotate-device overlay in index.html is the
 * fallback). Desktop is untouched. Rotation never reloads the page, so
 * player position, vehicle state and progress are preserved; the renderer
 * and camera simply resize.
 */
export function isPortrait(width, height) {
  return height > width;
}

/** Rotate overlay only for touch devices held in portrait. */
export function shouldShowRotateOverlay(width, height, coarsePointer) {
  return Boolean(coarsePointer) && isPortrait(width, height);
}

export function installLandscapeMode(onResize) {
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;

  // Defer one frame: innerWidth/innerHeight can lag the orientationchange
  // event, which would leave the camera aspect swapped.
  // Rotate hint shows only until landscape is achieved once. After that
  // it never returns — app switches / fullscreen exits must not trap
  // the player behind it again.
  const markLandscapeDone = () => {
    if (window.innerWidth > window.innerHeight) {
      document.body.classList.add('landscape-done');
    }
  };
  markLandscapeDone();
  const handleResize = () => requestAnimationFrame(() => { markLandscapeDone(); onResize?.(); });
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);
  window.visualViewport?.addEventListener('resize', handleResize);

  // 5-second intro, then fade out (tap skips).
  const intro = document.getElementById('intro-overlay');
  if (intro) {
    const finish = () => intro.classList.add('done');
    setTimeout(finish, 5000);
    intro.addEventListener('pointerdown', finish, { once: true });
  }
  if (!coarse) return { coarsePointer: false };

  // Automatic landscape: no asking, and keep retrying on every touch
  // until it sticks. Fullscreen + orientation lock need a user gesture
  // and lock only works in fullscreen on Android Chrome, so: enter
  // fullscreen first (plain call as fallback — the navigationUI option
  // rejects on some versions), then lock landscape-primary.
  let locking = false;
  let wasFullscreen = false;
  let userExitedFullscreen = false;
  const requestLandscape = async () => {
    // Respect the user: once they exit fullscreen themselves, never
    // force it back open on the next touch.
    if (locking || userExitedFullscreen) return;
    if (window.innerWidth > window.innerHeight && document.fullscreenElement) return;
    locking = true;
    try {
      if (!document.fullscreenElement) {
        try {
          await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        } catch {
          await document.documentElement.requestFullscreen();
        }
      }
    } catch { /* fullscreen denied: rotate overlay fallback */ }
    try {
      await screen.orientation?.lock?.('landscape-primary');
    } catch {
      try { await screen.orientation?.lock?.('landscape'); } catch { /* fallback */ }
    }
    locking = false;
  };
  requestLandscape();
  window.addEventListener('pointerdown', requestLandscape);
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) {
      wasFullscreen = true;
    } else if (wasFullscreen && document.visibilityState === 'visible') {
      // Only a visible exit counts as the user choosing to leave;
      // app-switching also drops fullscreen and must not block relock.
      userExitedFullscreen = true;
      window.removeEventListener('pointerdown', requestLandscape);
    }
  });

  return { coarsePointer: true };
}
