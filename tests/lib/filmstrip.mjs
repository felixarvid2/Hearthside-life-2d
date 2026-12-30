// Build a small test-only renderer for Chromium. Production contains no test controls.
import { build } from 'esbuild';
import { readFileSync, readdirSync } from 'node:fs';
const assets = Object.fromEntries(
  readdirSync('pixel/art')
    .filter((f) => /^look\d+\.png$/.test(f))
    .map((f) => [f.slice(0, -4), readFileSync('pixel/art/' + f).toString('base64')]),
);
const bundle = await build({
  stdin: {
    contents: `
import {images} from './pixel/figures'
export {avatar} from './pixel/figures'
export {currentOutfit} from './src/characters/outfits'
export {collection} from './pixel/stories/catalogue'
export {perform} from './pixel/stories/rig'
export {drawPerformance} from './pixel/stories/actor'
export {storyAt,phraseAt} from './pixel/stories/director'
export function ready(){
 return Promise.all(Object.entries(${JSON.stringify(assets)}).map(([id,bits])=>{
   const im=new Image()
   im.src='data:image/png;base64,'+bits
   images[id]=im
   return im.decode()
 }))
}
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'iife',
  globalName: 'filmstrip',
  write: false,
});
console.log(bundle.outputFiles[0].text);
