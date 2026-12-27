import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import type { Plugin, UserConfig } from 'vite';

export type BuildTarget = 'web' | 'crazygames' | 'poki';

const CRAZYGAMES_SDK_SCRIPT =
  '    <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>';
const POKI_SDK_SCRIPT =
  '    <script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>';

function htmlTargetPlugin(target: BuildTarget): Plugin {
  return {
    name: `neon-runner-html-${target}`,
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        let out = html;

        if (target === 'crazygames' || target === 'poki') {
          // Strip external Google Fonts requests from portal builds so they make no unapproved font requests.
          out = out.replace(
            /\s*<link[^>]+href="https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"]*"[^>]*>\s*/gi,
            '\n'
          );
          // Switch absolute favicon/meta references to relative paths if present.
          out = out.replace(/href="\/favicon\.ico"/g, 'href="./favicon.ico"');
        }

        if (target === 'crazygames') {
          out = out.replace('</head>', `${CRAZYGAMES_SDK_SCRIPT}\n  </head>`);
        } else if (target === 'poki') {
          out = out.replace('</head>', `${POKI_SDK_SCRIPT}\n  </head>`);
        }

        return out;
      },
    },
  };
}

export function createTargetViteConfig(target: BuildTarget): UserConfig {
  const rootDir = import.meta.dirname ?? path.resolve('.');
  const outDir = path.resolve(rootDir, 'dist', target);

  return {
    base: './',
    define: {
      'import.meta.env.VITE_TARGET': JSON.stringify(target),
    },
    plugins: [
      react(),
      tailwindcss(),
      htmlTargetPlugin(target),
    ],
    build: {
      outDir,
      emptyOutDir: true,
      sourcemap: false,
      assetsDir: 'assets',
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': rootDir,
      },
    },
  };
}
