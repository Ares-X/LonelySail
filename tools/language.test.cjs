'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const {strings,additions,staleEntries,growManifest} = require('./language-check.cjs');

test('a saved locale wins, otherwise only a Chinese browser defaults to Chinese', async () => {
  const {preferredLanguage,setLanguage,t}=await import('../src/i18n/language.js');
  assert.equal(preferredLanguage(null,'zh-Hans-CN'),'zh');
  assert.equal(preferredLanguage(null,'zh-TW'),'zh');
  assert.equal(preferredLanguage('wrong','ja-JP'),'en');
  assert.equal(preferredLanguage(null,'en-GB'),'en');
  assert.equal(preferredLanguage('zh','en-US'),'zh');
  assert.equal(preferredLanguage('en','zh-CN'),'en');
  setLanguage('en'); assert.equal(t('settings','tab'),'Settings');
  setLanguage('zh'); assert.equal(t('settings','tab'),'设置');
});

test('Han literals and player text are found with line numbers, not comments', () => {
  const js="/* 注释 */\nexport const a='船';\nexport const b=\`港\${a}湾\`;\nexport const c='\\u6d77';";
  assert.deepEqual(strings('src/a.js',js),[
    {line:2,value:'船'}, {line:3,value:'港'}, {line:3,value:'湾'}, {line:4,value:'海'}
  ]);
  const html='<!-- 注释 -->\n<button title="离港">\n启航</button>\n<p>&#x6d77;</p>';
  assert.deepEqual(strings('src/a.html',html),[
    {line:2,value:'离港'},{line:3,value:'启航'},{line:4,value:'海'}
  ]);
  assert.deepEqual(strings('src/a.css','/* 注释 */\n.a {content:"\\6e2f";}'),[{line:2,value:'港'}]);
});

test('moving or duplicating an allowed literal and enlarging the allowance are rejected', () => {
  const allowed={'src/a.js':{'港':1,'旧':1}};
  const live=new Map([
    ['src/a.js',[{value:'港',line:11},{value:'港',line:12}]],
    ['src/b.js',[{value:'港',line:3}]]
  ]);
  assert.deepEqual(additions(live,allowed),[
    'src/a.js:12 Unregistered Han text: "港"','src/b.js:3 Unregistered Han text: "港"'
  ]);
  assert.match(staleEntries(live,allowed)[0],/remove unused allowance.*旧/);
  assert.deepEqual(growManifest(allowed,{'src/a.js':{'港':1}}),[]);
  assert.equal(growManifest(allowed,{'src/a.js':{'港':2},'src/b.js':{'港':1}}).length,2);
});

test('the same lighthouse mark can change language without changing its location or signal',async()=>{
  const {setLanguage}=await import('../src/i18n/language.js');
  const {northernLighthouseMarks:marks}=await import('../src/navigation/northern-lighthouse-marks.js');
  const geometry=()=>marks.map(({id,x,z,R,radius})=>[id,x,z,R,radius]);
  const original=geometry();
  try {
    setLanguage('zh');
    assert.deepEqual(marks.map(m=>m.name),['回帆海盆灯塔','星潮海灯塔','风暴海峡灯塔废墟','南回海盆灯塔',
      '长屿水道灯塔','浮翠环礁灯塔','北冕冰缘灯塔']);
    assert.equal(marks[1].description,'灯质：短闪、长闪（8 秒一组）。航标在塔外水面。');
    assert.match(marks[2].description,/^废墟不发光。旧灯质：长闪、短闪、短闪（11 秒一组）/);
    assert.match(marks[6].description,/^目前未点亮。灯质：短闪、短闪（9 秒一组）/);
    setLanguage('en');
    assert.deepEqual(geometry(),original);
    assert.equal(marks[2].name,'Storm Strait Lighthouse Ruins');
    assert.match(marks[2].description,/Former light pattern: long flash, short flash, short flash \(every 11 seconds\)/);
    assert.ok(marks.every(m=>!/\p{Script=Han}/u.test(m.name+m.description)));
  } finally {setLanguage('en');}
});
