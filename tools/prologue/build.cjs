'use strict';
// One offline rehearsal. Never add the actor's generated files to the game's asset chest.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {renderBuild} = require('../build-game.cjs');
const storyContent = require('../story-content.cjs');

const root = path.resolve(__dirname, '../..');
const actor = '402f6cc921ef5113d585964c406c47587084997f'; // #805, dots/npc-art
const folder = path.join(root, 'output/prologue');

function rehearsal(copy, options) {
  const cwd = path.join(copy, 'amos');
  fs.mkdirSync(cwd);
  const input = execFileSync('git', ['archive', actor + ':art/npc/lonelysail-actor/assets/amos'],
    {cwd:root, maxBuffer:32*1024*1024});
  execFileSync('tar', ['-xf','-'], {cwd,input});
  for (const script of ['test.cjs','build.cjs']) execFileSync(process.execPath,[script],{cwd,stdio:'inherit'});

  const dir = path.join(copy, 'story');
  fs.cpSync(path.join(root,'content/story'),dir,{recursive:true});
  const {facts,claims} = JSON.parse(fs.readFileSync(path.join(dir,'test-world.json')));
  const world = {
    places:[], people:{amos:{name:'阿莫斯',at:['cape']}},
    facts:{log_wrong_light:facts.log_wrong_light,ruth_stranded:facts.ruth_stranded},
    claims:{amos_ribs_old_way:claims.amos_ribs_old_way}
  };
  fs.writeFileSync(path.join(dir,'test-world.json'),JSON.stringify(world));
  fs.writeFileSync(path.join(dir,'test.ink'),'INCLUDE main.ink\nINCLUDE hut.ink\n');
  fs.copyFileSync(path.join(__dirname,'hut.ink'),path.join(dir,'hut.ink'));
  const acts = ['broth','lamplight','ledger','dream','wake','dawn'];
  options.define.STORY_CONTENT = JSON.stringify(storyContent({test:true,dir,acts}));
  options.loader['.mp3']='binary';
  fs.copyFileSync(path.join(__dirname,'hut.js'),path.join(copy,'hut.js'));
  fs.appendFileSync(path.join(copy,'src/game-entry.js'),'\nimport "../hut.js";\n');
}

const diagnostics = process.argv.includes('--qa');
const html = renderBuild(false,{diagnostics,rehearsal}).get('lonelysail.html');
const query = 'const bootQuery=new URLSearchParams(location.search);';
if (!html.includes(query)) throw Error('Missing voyage selector');
const file = path.join(folder,diagnostics?'qa.html':'play.html');
fs.mkdirSync(folder,{recursive:true});
const css = fs.readFileSync(path.join(__dirname,'hut.css'),'utf8');
fs.writeFileSync(file,html.replace('</head>', '<style>'+css+'</style></head>').replace(query,query+`
bootQuery.set('practice','prologue');
bootQuery.set('scene','rain-lighthouse');`));
console.log(file);
