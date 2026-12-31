import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const webOutDir = path.join(__dirname, 'web');
const serverOutDir = path.join(__dirname, 'server');
const buildResDir = path.join(__dirname, 'build');

if (!fs.existsSync(distDir)) {
  throw new Error("Le dossier dist/ est introuvable. Lancez d'abord `npm run build:web`.");
}

// 1. Copy compiled web assets into electron/web
fs.rmSync(webOutDir, { recursive: true, force: true });
fs.mkdirSync(webOutDir, { recursive: true });
fs.cpSync(distDir, webOutDir, {
  recursive: true,
  filter: (src) => {
    const base = path.basename(src);
    return base !== 'server.cjs' && base !== 'server.cjs.map';
  },
});

// 2. Bundle server.ts cleanly for standalone Node/Electron execution (no external runtime deps needed)
fs.rmSync(serverOutDir, { recursive: true, force: true });
fs.mkdirSync(serverOutDir, { recursive: true });

const esbuild = require(path.join(rootDir, 'node_modules', 'esbuild'));
await esbuild.build({
  entryPoints: [path.join(rootDir, 'server.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['vite'],
  outfile: path.join(serverOutDir, 'server.cjs'),
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  logLevel: 'info',
});

// 3. Copy app icons into electron/build/ (icon.png for electron-builder, icon.ico for Windows taskbar/tray)
fs.mkdirSync(buildResDir, { recursive: true });
const iconSrc = path.join(rootDir, 'public', 'pwa-512x512.png');
if (fs.existsSync(iconSrc)) {
  fs.copyFileSync(iconSrc, path.join(buildResDir, 'icon.png'));
}
const icoSrc = path.join(rootDir, 'public', 'favicon.ico');
if (fs.existsSync(icoSrc)) {
  fs.copyFileSync(icoSrc, path.join(buildResDir, 'icon.ico'));
}

console.log('Electron Windows assets prepared successfully (web/, server/server.cjs, build/icon.png, build/icon.ico).');
