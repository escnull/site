// Builds the site: bundles src/*.js into js/, writes index.html from
// src/index.html, then copies the finished site into public/ (what Vercel serves).
// Usage: npm run build   (SITE=https://your-domain npm run build)
import {build} from 'esbuild';
import {readFileSync, writeFileSync, existsSync, rmSync, cpSync, mkdirSync} from 'node:fs';

const SITE = (process.env.SITE || '').replace(/\/$/, '');
rmSync('js', {recursive: true, force: true});
await build({entryPoints: ['src/main.js'], bundle: true, splitting: true, format: 'esm', minify: true,
  target: 'es2020', outdir: 'js', chunkNames: '[name]-[hash]', legalComments: 'none'});

const resume = existsSync('assets/Sami-Ali-Resume.pdf');
let html = readFileSync('src/index.html', 'utf8')
  .replace('<!--MAIN_CTA-->', resume ? '<a class="btn main" href="assets/Sami-Ali-Resume.pdf">Resume</a>' : '')
  .replace('<!--CANONICAL-->', SITE ? `<link rel="canonical" href="${SITE}/"/>\n<meta property="og:url" content="${SITE}/"/>` : '')
  .replaceAll('__SITE__', SITE);
writeFileSync('index.html', html);

// public/ is the deploy folder (Vercel's default output directory)
rmSync('public', {recursive: true, force: true});
mkdirSync('public');
for (const f of ['index.html', 'js', 'fonts', 'img', 'icons', 'assets', 'favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'site.webmanifest'])
  if (existsSync(f)) cpSync(f, `public/${f}`, {recursive: true});
console.log('built', resume ? 'with resume' : 'without resume', SITE ? `for ${SITE}` : '');
