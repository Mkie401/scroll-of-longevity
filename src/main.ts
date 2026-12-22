import { startApp } from './ui/app';
import { applySavedTheme } from './ui/theme';
import './ui/style.css';

const root = document.getElementById('app');
if (!root) throw new Error('找不到 #app');
// 以 file:// 開啟時，Chromium 在第一個畫面之前讀 localStorage 有機率讀到空的，存檔會看似消失。
// 等畫面更新過再讀；在那之前 style.css 只顯示深色空白，深色模式不會先閃一下亮色。
requestAnimationFrame(() => requestAnimationFrame(() => {
  applySavedTheme();
  startApp(root);
}));
