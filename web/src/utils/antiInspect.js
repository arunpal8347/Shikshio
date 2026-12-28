/**
 * Production UI hardening:
 * - Disables right-click context menu
 * - Blocks common browser DevTools / View-Source shortcuts
 * - Halts script execution via debugger trap when browser Console / DevTools is opened
 */
export function initAntiInspect() {
  if (!import.meta.env.PROD || typeof window === 'undefined') return;

  // Silence non-essential console output in production
  try {
    const noop = () => {};
    console.log = noop;
    console.debug = noop;
    console.info = noop;
  } catch {
    // ignore
  }

  document.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  document.addEventListener('keydown', (e) => {
    const key = (e.key || '').toUpperCase();
    const ctrlOrMeta = e.ctrlKey || e.metaKey;
    if (
      key === 'F12' ||
      (ctrlOrMeta && e.shiftKey && (key === 'I' || key === 'J' || key === 'C')) ||
      (ctrlOrMeta && key === 'U')
    ) {
      e.preventDefault();
      e.stopPropagation();
      // eslint-disable-next-line no-debugger
      debugger;
    }
  });

  // Pause execution cleanly whenever DevTools console is opened
  setInterval(() => {
    const start = performance.now();
    // eslint-disable-next-line no-new-func
    Function('debugger')();
    const elapsed = performance.now() - start;
    const widthDelta = Math.abs((window.outerWidth || 0) - (window.innerWidth || 0));
    const heightDelta = Math.abs((window.outerHeight || 0) - (window.innerHeight || 0));
    if (elapsed > 80 || widthDelta > 180 || heightDelta > 180) {
      // eslint-disable-next-line no-debugger
      debugger;
    }
  }, 1500);
}
