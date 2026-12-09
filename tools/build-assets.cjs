'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {buildSync} = require('esbuild');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist-assets');

// A draft version is public only when the author explicitly opts in.
// This controls Studio publication, not privacy of the public Git repository.
function publishedDrafts(catalog, publish) {
  const idPattern = /^[a-z0-9][a-z0-9-]*$/;
  const states = ['参考阶段','效果图','建模中','待审核','待集成'];
  const imagePath = /^(?:assets\/discover|art\/studio)\/[\w./-]+\.(?:png|jpe?g|webp|avif)$/i;
  const modelPath = /^art\/studio\/[\w./-]+\.glb$/i;
  const keys = new Set();
  return catalog.filter(entry=>entry.publish === true).map(entry=>{
    const {id:assetId,version,title,category,status,description,images=[],model,author,license,source,issue} = entry;
    if (!idPattern.test(assetId) || typeof assetId !== 'string' ||
        !idPattern.test(version) || typeof version !== 'string' ||
        !title || !category || !states.includes(status))
      throw Error('Invalid public draft metadata: ' + assetId);
    if ((!images.length && !model) || (status === '待集成' && !model))
      throw Error('Draft requires actual media/model: ' + assetId);
    const id = assetId + '--' + version;
    if (keys.has(id)) throw Error('Duplicate draft version: ' + id);
    keys.add(id);
    return {id,assetId,version,kind:'draft',title,category,status,description,author,license,source,issue,
      catalogPath:'art/studio/catalog.json',
      images:images.map(({file,label})=>({...publish(file,imagePath),label})),
      ...(model ? {model:publish(model,modelPath)} : {})};
  });
}

function buildStudio({directory = out} = {}) {
  fs.rmSync(directory, {recursive:true, force:true});
  fs.mkdirSync(directory, {recursive:true});
  const readJSON = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
  const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
  function publish(file, allowed) {
    if (typeof file !== 'string' || !allowed.test(file) ||
        file.split('/').some(part => part === '.' || part === '..' || !part))
      throw Error('Invalid Studio publication path: ' + file);
    const source = fs.realpathSync(path.join(root, file));
    if (!source.startsWith(root + path.sep)) throw Error('Asset outside repository: ' + file);
    const data = fs.readFileSync(source);
    const digest = hash(data);
    if (data.length > 25 * 1024 * 1024) throw Error('Pages file size limit: ' + file);
    const url = 'media/' + digest.slice(0, 20) + path.extname(file);
    fs.mkdirSync(path.join(directory, 'media'), {recursive:true});
    fs.writeFileSync(path.join(directory, url), data);
    return {url, bytes:data.length, sha256:digest};
  }
  const modelPath = /^assets\/[\w./-]+\.glb$/i;
  const official = readJSON('assets/catalog.json').map(({id,file,usage,triangles,vertices,materialPrimitives,dimensionsMetersXYZ,license,author,source,lod,animation,sha256}) => {
    const model = publish('assets/' + file, modelPath);
    if (model.sha256 !== sha256) throw Error('Catalog hash mismatch: ' + id);
    return {id,assetId:id,version:sha256.slice(0,12),kind:'official',title:usage,category:file.split('/')[0],
      status:'已集成',description:usage,model,triangles,vertices,materialPrimitives,dimensionsMetersXYZ,license,author,source,lod,animation,
      catalogPath:'assets/catalog.json',images:[]};
  });
  const drafts = publishedDrafts(readJSON('art/studio/catalog.json'), publish);
  const assets = [...drafts,...official];
  const ids = new Set();
  for (const asset of assets) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(asset.id) || ids.has(asset.id) || !asset.title || !asset.category)
      throw Error('Invalid or duplicate Studio asset: ' + asset.id);
    ids.add(asset.id);
  }
  const git = args => execFileSync('git', args, {cwd:root,encoding:'utf8'}).trim();
  const commit = process.env.GITHUB_SHA || git(['rev-parse','HEAD']);
  const manifest = {commit,updatedAt:git(['show','-s','--format=%cI',commit]),assets};
  fs.writeFileSync(path.join(directory,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  const result = buildSync({absWorkingDir:root,entryPoints:['tools/asset-studio/studio.js'],outdir:directory,
    bundle:true,format:'esm',splitting:true,target:'es2022',minify:true,entryNames:'static/[name]-[hash]',chunkNames:'static/[name]-[hash]',
    metafile:true,legalComments:'eof'});
  const entry = Object.entries(result.metafile.outputs).find(([,meta])=>meta.entryPoint === 'tools/asset-studio/studio.js');
  if (!entry) throw Error('Missing Studio entry');
  const entryURL = path.relative(directory,path.resolve(root,entry[0])).split(path.sep).join('/');
  const template = fs.readFileSync(path.join(__dirname,'asset-studio/index.html'),'utf8');
  fs.writeFileSync(path.join(directory,'index.html'),template.replace('STUDIO_ENTRY',entryURL));
  fs.writeFileSync(path.join(directory,'robots.txt'),'User-agent: *\nDisallow: /\n');
  fs.writeFileSync(path.join(directory,'_headers'),'/\n  Cache-Control: no-cache\n  X-Robots-Tag: noindex, nofollow\n/manifest.json\n  Cache-Control: no-cache\n/static/*\n  Cache-Control: public, max-age=31536000, immutable\n/media/*\n  Cache-Control: public, max-age=31536000, immutable\n');
  console.log('Asset Studio: ' + assets.length + ' assets at ' + directory);
  return manifest;
}
module.exports = {buildStudio,publishedDrafts};
if (require.main === module) {
  buildStudio();
  if (process.argv.includes('--serve')) {
    const http = require('node:http');
    const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.avif':'image/avif','.glb':'model/gltf-binary','.txt':'text/plain'};
    http.createServer((req,res)=>{
      const url = new URL(req.url,'http://localhost');
      const relative = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      const file = path.resolve(out,relative);
      if (!file.startsWith(out+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404).end('Not found');return;
      }
      res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
      fs.createReadStream(file).pipe(res);
    }).listen(4174,'127.0.0.1',()=>console.log('http://127.0.0.1:4174/'));
  }
}
