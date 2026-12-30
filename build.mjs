import { build } from 'esbuild';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import bake from './pixel/bake.cjs';
import { icon } from './platform/web/icons.mjs';
const read = (f) => fs.readFileSync(f, 'utf8');
const data = (file, mime) => 'data:' + mime + ';base64,' + fs.readFileSync(file).toString('base64');
const images = {},
  sounds = {};
for (const name of fs
  .readdirSync('pixel/art')
  .filter((n) =>
    /^(prop-|hair|look|tree|bush|meadow|shirt|sun|house|coin|hammer|list|gear|friends|door|window|tub|bed|redrug|plant|chair|heart)/.test(
      n,
    ),
  )) {
  images[name.split('.')[0]] = data('pixel/art/' + name, 'image/png');
}
images.atlas = data('pixel/models.png', 'image/png');
for (const name of fs.readdirSync('pixel/audio'))
  sounds[name.split('.')[0]] = data('pixel/audio/' + name, 'audio/ogg');
const catalog = await build({
  entryPoints: ['src/content/index.ts'], bundle: true, platform: 'node', format: 'cjs', write: false,
});
const mod = {};
Function('module', catalog.outputFiles[0].text)(mod);
const seats = bake.seatLayers(mod.exports.content());
const files = await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  outfile: 'game.js',
  minify: true,
  write: false,
  platform: 'browser',
  format: 'iife',
  // Stock WebView on Android 10 cannot parse optional chaining or nullish coalescing.
  target: ['es2021', 'chrome74'],
  legalComments: 'inline',
  metafile: true,
});
const script = '/*! '+[read('node_modules/@nuintun/qrcode/LICENSE'),read('node_modules/tslib/CopyrightNotice.txt'),read('node_modules/tslib/LICENSE.txt'),read('node_modules/earcut/LICENSE'),read('node_modules/chess.js/LICENSE'),read('node_modules/polygon-clipping/LICENSE.md'),read('node_modules/robust-predicates/LICENSE'),read('node_modules/splaytree/Readme.md').split('The MIT License (MIT)').at(-1)].join('\n').replaceAll('*/', '* /')+' */\n'+files.outputFiles.find((f) => f.path.endsWith('js')).text;
let style = files.outputFiles.find((f) => f.path.endsWith('css')).text + '\n' + read('pixel/ui.css');
style = style
  .replaceAll('pixel.ttf', data('pixel/pixel.ttf', 'font/ttf'))
  .replace(/@art:(\w+)/g, (_, n) => images[n]);
let page = read('index.html')
  .replace('</head>', () => '<style>' + style + '</style></head>')
  .replace(
    '<script type="module" src="/src/main.ts"></script>',
    () =>
      '<script>const ART=' +
      JSON.stringify(images) +
      ',MESHES=' + JSON.stringify(bake.packMeshes(mod.exports.content())) +
      ',SEAT_LAYERS=' + JSON.stringify(seats) +
      ',SFX=' +
      JSON.stringify(sounds) +
      ';\n' +
      script.replaceAll('</script', '<\\/script') +
      '</script>',
  )
  .replace('</body>', () => '<script type="application/json" id="release-checklist">' + JSON.stringify((read('STATUS-30.md')+'\n'+read('STATUS-24.md')).split('\n').filter(row=>/^\| \d+\.\d+ \|/.test(row)).map(row=>row.split('|').slice(1,4).map(cell=>cell.trim()))).replaceAll('<','\\u003c')+'</script>\n  </body>')
  .replace('</body>', () => '<!-- ' + read('pixel/OFL.txt') + ' -->\n</body>');
fs.writeFileSync('Hearthside-Life.html', page);
fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/index.html', page);
const shell = createHash('sha256').update(page);
for (const size of [180, 192, 512]) {
  const png = icon(size);
  fs.writeFileSync('docs/icon-' + size + '.png', png);
  shell.update(png);
}
const manifest = read('platform/web/manifest.webmanifest');
fs.writeFileSync('docs/manifest.webmanifest', manifest);
fs.writeFileSync(
  'docs/sw.js',
  read('platform/web/sw.js').replace('BUILD_HASH', shell.update(manifest).digest('hex').slice(0, 20)),
);
console.log(
  'Hearthside-Life.html',
  page.length,
  'bytes,',
  Object.keys(files.metafile.inputs).length,
  'modules',
);
