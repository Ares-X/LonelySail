const fs=require('node:fs'),esbuild=require(process.env.ESBUILD_PATH||'esbuild');
// The source distribution keeps the synthesizers in Git. Render in the working copy.
if(!fs.existsSync('hut.mp3')){
 const {execFileSync}=require('node:child_process');
 for(const script of ['make-ambience.mjs','make-foley.mjs','sound.cjs']){
  execFileSync(process.execPath,[script],{stdio:'inherit'});
 }
}
const js=esbuild.buildSync({entryPoints:['viewer.js'],bundle:true,minify:true,write:false}).outputFiles[0].text;
const page=fs.readFileSync('viewer.html','utf8').replace('AUDIO_HERE',fs.readFileSync('hut.mp3').toString('base64')).replace('JS_HERE',()=>js);
fs.writeFileSync('Amos-Lamplight.html',page);

const gallery=esbuild.buildSync({entryPoints:['portraits.js'],bundle:true,minify:true,write:false}).outputFiles[0].text;
fs.writeFileSync('Amos-Portraits.html',fs.readFileSync('portraits.html','utf8').replace('/*CODE*/',()=>gallery));
esbuild.buildSync({entryPoints:['runtime.js'],bundle:true,minify:true,format:'esm',outfile:'Amos.mjs'});
