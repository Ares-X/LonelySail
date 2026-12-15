import { build } from 'esbuild';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { files, output, readMedia } from './media.mjs';

const media = {};
const notice = fs.readFileSync(new URL('./THREE-LICENSE.txt', import.meta.url), 'utf8');
for (const f of files) {
  const mime = { glb: 'model/gltf-binary', jpg: 'image/jpeg' }[f.split('.').pop()];
  const bytes = readMedia(f);
  media[f] = 'data:' + mime + ';base64,' + bytes.toString('base64');
}
const js = (
  await build({
    absWorkingDir: import.meta.dirname,
    entryPoints: ['src/main.js'],
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2022',
    write: false,
  })
).outputFiles[0].text;
const html = fs
  .readFileSync(new URL('./index.tpl', import.meta.url), 'utf8')
  .replace(
    '<!--JS-->',
    () =>
      '<!--' +
      notice +
      '--><script>const MEDIA=' +
      JSON.stringify(media) +
      ';' +
      js.replace(/<\/script/gi, '<\\/script') +
      '</script>',
  );
fs.writeFileSync(new URL('index.html', output), html);
console.log(Buffer.byteLength(html), crypto.createHash('sha256').update(html).digest('hex'));
