// Assemble tout le jeu dans un seul fichier HTML autonome : build/index.html
import esbuild from 'esbuild'; import fs from 'fs';
const o = { bundle: true, minify: true, write: false, loader: { '.jpg': 'dataurl', '.webp': 'dataurl', '.bin': 'binary', '.woff2': 'dataurl' }, target: 'chrome100', logLevel: 'error', charset: 'utf8' };
const js = (await esbuild.build({ ...o, entryPoints: ['src/main.js'], outfile: 'x.js' })).outputFiles[0].text, css = (await esbuild.build({ ...o, entryPoints: ['src/ui/style.css'], outfile: 'x.css' })).outputFiles[0].text;
fs.mkdirSync('build', { recursive: true }); const h = fs.readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js.replace(/<\/script/gi, '<\\/script')); fs.writeFileSync('build/index.html', h); console.log('build/index.html', (h.length / 1e6).toFixed(2) + ' Mo');
