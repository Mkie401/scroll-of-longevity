import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 打包成單一 HTML，不需要伺服器，雙擊 dist/index.html 就能玩。
const removeSourceNotice: Plugin = {
  name: 'remove-source-notice',
  apply: 'build',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace(/\s*<!-- source-only[\s\S]*?\/source-only -->/, ''),
  },
};

export default defineConfig({
  base: './',
  plugins: [removeSourceNotice, viteSingleFile()],
});
