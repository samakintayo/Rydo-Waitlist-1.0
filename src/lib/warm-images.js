/**
 * Images below the fold wait until they're scrolled near ("lazy"), so on a slow connection each phone
 * screen appeared a few seconds after it came into view. They are small (about 350 KB in all), so once
 * the page has finished loading and the browser is idle, they are all fetched quietly in the background
 * and are ready before the visitor scrolls to them. Skipped when the visitor asked to save data.
 */
export function warmLazyImages() {
  if (typeof window === 'undefined') return;
  const connection = navigator.connection;
  if (connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType ?? '')) return;
  const idle = window.requestIdleCallback ?? (run => setTimeout(run, 300));
  const warm = () => idle(() => {
    document.querySelectorAll('img[loading="lazy"]').forEach(img => { img.loading = 'eager'; });
  }, { timeout: 2000 });
  if (document.readyState === 'complete') warm();
  else window.addEventListener('load', warm, { once: true });
}
