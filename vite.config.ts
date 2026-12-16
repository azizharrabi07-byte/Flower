import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';

export default defineConfig(({mode}) => {
  const isSingle = mode === 'single';
  return {
    define: {
      'import.meta.env.VITE_STANDALONE': JSON.stringify(isSingle ? 'true' : 'false'),
    },
    plugins: [
      react(),
      tailwindcss(),
      ...(isSingle ? [viteSingleFile()] : []),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          if (isSingle) {
            const singleHtml = path.resolve(__dirname, 'dist-single/index.html');
            if (fs.existsSync(singleHtml)) {
              let html = fs.readFileSync(singleHtml, 'utf8');
              html = html.replace(/<script\b([^>]*)>/gi, (full, attrs) => {
                const cleaned = attrs
                  .replace(/\s+type=(["'])module\1/gi, '')
                  .replace(/\s+crossorigin(?:=(["'])[^"']*\1)?/gi, '');
                return `<script${cleaned}>`;
              });
              // Move the main inlined <script> from <head> to the end of <body> so #root exists synchronously
              const headEnd = html.indexOf('</head>');
              const scriptStart = html.indexOf('<script>');
              const scriptEnd = html.indexOf('</script>', scriptStart);
              if (headEnd !== -1 && scriptStart !== -1 && scriptStart < headEnd && scriptEnd !== -1) {
                const scriptBlock = html.slice(scriptStart, scriptEnd + '</script>'.length);
                html = html.slice(0, scriptStart) + html.slice(scriptEnd + '</script>'.length);
                const bodyEnd = html.lastIndexOf('</body>');
                if (bodyEnd !== -1) {
                  html = html.slice(0, bodyEnd) + scriptBlock + html.slice(bodyEnd);
                }
              }
              fs.writeFileSync(singleHtml, html, 'utf8');
            }
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'three', 'zustand'],
    },
    resolve: {
      dedupe: ['react', 'react-dom', 'three'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      assetsInlineLimit: isSingle ? 100_000_000 : 4096,
      outDir: isSingle ? 'dist-single' : 'dist',
      ...(isSingle
        ? {
            modulePreload: false,
            rollupOptions: {
              output: {
                format: 'iife',
                inlineDynamicImports: true,
              },
            },
          }
        : {}),
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
