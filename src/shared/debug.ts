// Debugging is opt-in per browser tab. Storage can be disabled by the browser.
export const DEBUG = (() => {
  try { return import.meta.env.DEV || sessionStorage.getItem('bbtv.debug') === '1'; }
  catch { return false; }
})();
