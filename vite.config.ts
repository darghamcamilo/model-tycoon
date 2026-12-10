import { defineConfig } from 'vite';

// base: './' makes the built site work from any folder,
// including GitHub Pages project sites (username.github.io/repo-name/).
export default defineConfig({
  base: './',
  build: { target: 'es2019' },
});
