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
  const handleResize = () => requestAnimationFrame(() => onResize?.());
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);
  window.visualViewport?.addEventListener('resize', handleResize);

  if (!coarse) return { coarsePointer: false };

  // Start screen: one clear Yes button. The tap is the user gesture that
  // fullscreen + orientation lock require, so the phone asks permission
  // then and the game rotates to landscape.
  const overlay = document.getElementById('start-overlay');
  const yesButton = document.getElementById('start-yes');
  overlay?.classList.add('visible');

  let attempted = false;
  const requestLandscape = async () => {
    if (attempted) return;
    attempted = true;
    overlay?.classList.remove('visible');
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
      }
    } catch {
      // Fullscreen unsupported/denied: overlay fallback still applies.
    }
    try {
      await screen.orientation?.lock?.('landscape');
    } catch {
      // Orientation lock unsupported (e.g. iOS Safari): overlay fallback.
    }
  };
  yesButton?.addEventListener('click', requestLandscape, { once: true });
  return { coarsePointer: true };
}
