/**
 * Theme handling. Reads/writes the "theme" cookie and applies it.
 * Side effect: updates DOM dataset and cookie.
 */
import { themeToggle } from './dom';

/** Read the saved theme cookie; null when unset. */
function getThemeCookie(): 'dark' | 'light' | null {
  const match = document.cookie.match(/(?:^|; )theme=(dark|light)/);
  return match ? (match[1] as 'dark' | 'light') : null;
}

/** Persist theme for one year. */
function setThemeCookie(theme: 'dark' | 'light'): void {
  document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
}

/** Apply theme to the document and toggle button. */
function applyTheme(theme: 'dark' | 'light'): void {
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute('aria-checked', theme === 'dark' ? 'true' : 'false');
  themeToggle.setAttribute(
    'aria-label',
    theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
  );
}

/** Apply the saved theme at startup. */
export function initTheme(): void {
  applyTheme(getThemeCookie() === 'dark' ? 'dark' : 'light');
}

/** Wire the theme toggle; flips cookie and document dataset. */
export function setupThemeToggle(): void {
  themeToggle.addEventListener('click', (): void => {
    const current =
      document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    setThemeCookie(next);
  });
}
