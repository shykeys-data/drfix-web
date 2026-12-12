// Bundles the React app into public/ with content-hashed file names.
// Usage: node client/build.mjs   (needs esbuild, react and react-dom installed)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'public', 'assets');

for (const f of readdirSync(out)) if (/^app-.*\.(js|css)$/.test(f)) unlinkSync(join(out, f));

const result = await build({
  entryPoints: { app: join(here, 'src', 'main.jsx') },
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2020'],
  jsx: 'automatic',
  loader: { '.js': 'jsx' },
  entryNames: '[name]-[hash]',
  outdir: out,
  metafile: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  nodePaths: process.env.NODE_PATH ? process.env.NODE_PATH.split(':') : [],
  inject: [],
  legalComments: 'none'
});

const files = Object.keys(result.metafile.outputs).map((p) => p.split('/').pop());
const js = files.find((f) => f.endsWith('.js'));
const css = files.find((f) => f.endsWith('.css'));
const html = readFileSync(join(here, 'index.html'), 'utf8').replace('__JS__', js).replace('__CSS__', css);
writeFileSync(join(here, '..', 'public', 'index.html'), html);
console.log('Built', js, css);
