'use strict';

// Opt-in QA data only. No asset ref, upload or changes to the real game bundle.
// The generated standalone diagnostic page runs the game's own RAF and inputs.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {pathToFileURL}=require('node:url');

const expected=[
  'f61c60e4dc6e48c5967648944acb6828aa5a97788ccc15da5ada11c643a97714',
  '49caeaeba397f2124f51cf152e0c432bb926b39755cc38693dd3152c355279bd'
];
function embedArt(html,pier,room) {
  const encoded=[pier,room].map((bytes,i)=>{
    const digest=createHash('sha256').update(bytes).digest('hex');
    if (digest!==expected[i]) throw Error('Unexpected '+['pier','room'][i]+' image SHA-256: '+digest);
    return 'data:image/png;base64,'+bytes.toString('base64');
  });
  const end=html.lastIndexOf('</body>');
  if(end<0) throw Error('Expected an offline game HTML body');
  const loader=`<script>
document.addEventListener('DOMContentLoaded', async () => {
  const qa=window.sailQA;
  if (qa?.watchroomMode!=='2d') return;
  try {
    const [pier,room]=await Promise.all(${JSON.stringify(encoded)}.map(async src=>{
      const image=new Image();
      image.src=src;
      await image.decode();
      return image;
    }));
    if (!qa.setHarbourInteriorPresentation(qa.paintHarbourInterior2D,{pier,room,sourceSha256:${JSON.stringify(expected)}}))
      throw Error('The game refused the watchroom presentation');
  } catch (err) {
    console.error('Watchroom QA art could not be installed; the native game remains available.',err);
  }
}, {once:true});
</script>
`;
  return html.slice(0,end)+loader+html.slice(end);
}

function main(args) {
  const opts=new Map();
  for (const arg of args) {
    const match=/^--(out|pier|room)=(.+)$/.exec(arg);
    if(!match || opts.has(match[1])) throw Error('Unknown or duplicate argument: '+arg);
    opts.set(match[1],match[2]);
  }
  if (!opts.has('out') || opts.has('pier')!==opts.has('room'))
    throw Error('Usage: node tools/harbour-interior-preview.cjs --out=<new.html> [--pier=<original.png> --room=<original.png>]');
  const output=path.resolve(opts.get('out'));
  if (!output.endsWith('.html')) throw Error('--out must be a new HTML file');
  const {qaGamePath}=require('./qa-build.cjs');
  let html=fs.readFileSync(qaGamePath(),'utf8');
  if (opts.has('pier')) html=embedArt(html,fs.readFileSync(opts.get('pier')),fs.readFileSync(opts.get('room')));
  fs.writeFileSync(output,html,{flag:'wx'});
  const url=pathToFileURL(output).href+'?practice=harbour-interior&scene=08&seed=154&harbourInterior=';
  console.log(url+'3d');
  if (opts.has('pier')) console.log(url+'2d');
  else console.warn('2D entry not produced: pass both approved images to enable it.');
}
if(require.main===module) try {main(process.argv.slice(2));}
catch(error){ console.error(error.message); process.exitCode=1; }
module.exports={embedArt};
