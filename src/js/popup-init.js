/**
 * Synchronous pre-paint initialization script loaded in <head>.
 * Prevents FOUC (theme flash, scale jump, marketing toolkit flash,
 * sidebar width jump, and language flash) while remaining CSP-compliant.
 */
(function preInit() {
  const root = document.documentElement;
  root.classList.add('is-state-loading');
  setTimeout(() => {
    root.classList.remove('is-state-loading');
  }, 1500);

  if (
    window.location.protocol.startsWith('chrome-extension:') ||
    window.location.protocol.startsWith('moz-extension:')
  ) {
    root.classList.add('is-extension-popup');
  }

  try {
    let settings = {};
    const rawSettings = localStorage.getItem('urlEditorSettings');
    if (rawSettings) {
      settings = JSON.parse(rawSettings) || {};
    }

    // 1. Pre-apply theme class
    const savedTheme = localStorage.getItem('theme');
    const prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme =
      savedTheme === 'dark' || savedTheme === 'light'
        ? savedTheme
        : settings.theme === 'dark' || settings.theme === 'light'
          ? settings.theme
          : prefersDark
            ? 'dark'
            : 'light';

    root.classList.remove('dark', 'light');
    root.classList.add(theme);

    // 2. Pre-apply UI scale class
    const validScales = new Set([
      'compact',
      'small',
      'normal',
      'medium',
      'large',
      'xlarge',
    ]);
    const savedScale = localStorage.getItem('uiScale');
    if (savedScale && validScales.has(savedScale)) {
      root.classList.add(`scale-${savedScale}`);
    }

    // 3. Pre-hide marketing toolkit unless explicitly enabled
    if (settings.enableMarketingToolkit !== true) {
      root.classList.add('marketing-toolkit-disabled');
    }

    // 4. Pre-apply saved desktop sidebar width
    const savedWidth = Number(localStorage.getItem('sidebarWidth'));
    if (
      window.innerWidth > 768 &&
      Number.isFinite(savedWidth) &&
      savedWidth >= 320
    ) {
      const clamped = Math.max(
        320,
        Math.min(Math.round(savedWidth), Math.max(320, window.innerWidth - 360))
      );
      root.style.setProperty('--saved-sidebar-width', `${clamped}px`);
    }

    // 5. Pre-sync language attribute & prevent Chinese->English flash
    const savedLang = localStorage.getItem('i18nextLng');
    if (savedLang && savedLang.toLowerCase().startsWith('en')) {
      root.lang = 'en';
      root.classList.add('is-i18n-pending');
      setTimeout(() => {
        root.classList.remove('is-i18n-pending');
      }, 350);
    }
  } catch {
    // Ignore storage/matchMedia errors in restricted contexts.
  }
})();
