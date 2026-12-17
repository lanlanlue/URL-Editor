import i18next from './i18n.js';

export function initDarkMode(options = {}) {
  const toggleBtn = document.getElementById('toggle-dark');
  const htmlEl = document.documentElement;

  if (!toggleBtn) {
    console.error('Dark mode toggle button not found');
    return;
  }

  const updateToggleLabel = (theme) => {
    const label =
      theme === 'dark'
        ? i18next.t('header.switchToLight', {
            defaultValue: '切換為亮色主題',
          })
        : i18next.t('header.switchToDark', {
            defaultValue: '切換為深色主題',
          });
    toggleBtn.title = label;
    toggleBtn.setAttribute('aria-label', label);
  };

  const applyTheme = (theme) => {
    if (theme === 'dark') {
      htmlEl.classList.add('dark');
      htmlEl.classList.remove('light');
      toggleBtn.textContent = '🌙';
    } else {
      htmlEl.classList.remove('dark');
      htmlEl.classList.add('light');
      toggleBtn.textContent = '☀️';
    }
    updateToggleLabel(theme);
    // 將使用者的選擇儲存起來
    try {
      localStorage.setItem('theme', theme);
    } catch (e) {
      console.error('Failed to access localStorage', e);
    }
  };

  if (typeof i18next.on === 'function') {
    i18next.on('languageChanged', () => {
      updateToggleLabel(htmlEl.classList.contains('dark') ? 'dark' : 'light');
    });
  }

  const initializeTheme = () => {
    try {
      const savedTheme = localStorage.getItem('theme');
      const prefersDark = window.matchMedia(
        '(prefers-color-scheme: dark)'
      ).matches;

      if (savedTheme) {
        applyTheme(savedTheme);
      } else if (
        options.defaultTheme === 'dark' ||
        options.defaultTheme === 'light'
      ) {
        applyTheme(options.defaultTheme);
      } else if (prefersDark) {
        applyTheme('dark');
      } else {
        applyTheme('light');
      }
    } catch (e) {
      console.error('Failed to initialize theme', e);
    }
  };

  toggleBtn.addEventListener('click', () => {
    const isDark = htmlEl.classList.contains('dark');
    const newTheme = isDark ? 'light' : 'dark';
    applyTheme(newTheme);
  });

  initializeTheme();
}
