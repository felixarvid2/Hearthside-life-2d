import { build } from 'esbuild';
import fs from 'node:fs';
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
const files = await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  outfile: 'game.js',
  minify: true,
  write: false,
  platform: 'browser',
  format: 'iife',
  target: 'es2021',
  legalComments: 'inline',
  metafile: true,
});
const script = files.outputFiles.find((f) => f.path.endsWith('js')).text;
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
      ',SFX=' +
      JSON.stringify(sounds) +
      ';\n' +
      script.replaceAll('</script', '<\\/script') +
      '</script>',
  )
  .replace('</body>', () => '<!-- ' + read('pixel/OFL.txt') + ' -->\n</body>');
fs.writeFileSync('Hearthside-Life.html', page);
fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/index.html', page);
console.log(
  'Hearthside-Life.html',
  page.length,
  'bytes,',
  Object.keys(files.metafile.inputs).length,
  'modules',
);
