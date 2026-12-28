// Builds the site in place: bundles src/*.js into js/ and writes index.html
// from src/index.html. Usage: npm run build   (SITE=https://your-domain npm run build)
import {build} from 'esbuild';
import {readFileSync, writeFileSync, existsSync, rmSync} from 'node:fs';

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
console.log('built', resume ? 'with resume' : 'without resume', SITE ? `for ${SITE}` : '');
