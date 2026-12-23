import { h } from './dom';

type Theme = 'light' | 'dark';

/** 顯示偏好，與遊戲存檔分開保存 */
const THEME_KEY = 'scroll-of-longevity.theme';

const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
/** 按鈕上寫的是按下後會變成的色系 */
const nextLabel = () => (currentTheme() === 'dark' ? '淺色' : '深色');

export function applySavedTheme(): void {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch {
    // 讀不到偏好時用淺色
  }
  document.documentElement.dataset.theme = saved === 'dark' ? 'dark' : 'light';
}

function toggleTheme(): void {
  const theme: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('[data-theme-toggle]').forEach((button) => {
    button.textContent = nextLabel();
  });
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // 存不了偏好時，這次開啟期間仍然有效
  }
}

export function themeButton(className = 'button'): HTMLButtonElement {
  return h('button', {
    type: 'button', class: className, title: '切換深淺色系', 'data-theme-toggle': true, onClick: toggleTheme,
  }, nextLabel());
}
