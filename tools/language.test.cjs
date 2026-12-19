'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const {strings,unlocalizedText} = require('./language-check.cjs');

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

test('every Free-mode preset has a distinct English label and keeps its Chinese name', async () => {
  const {OVR}=await import('../src/world/weather-presets.js');
  const {setLanguage,t}=await import('../src/i18n/language.js');
  try {
    setLanguage('zh');
    assert.deepEqual(OVR.map(({labelKey})=>t('settings',labelKey)),OVR.map(({name})=>name));
    setLanguage('en');
    const labels=OVR.map(({labelKey})=>t('settings',labelKey));
    assert.ok(labels.every(label=>typeof label==='string' && label.length>0 && !/\p{Script=Han}/u.test(label)));
    assert.equal(new Set(labels).size,OVR.length);
  } finally {setLanguage('en');}
});

test('Handbook weather lists real preview presets in English, preserves the selected index, and restores Chinese', async()=>{
  const {addWeatherPresets,localizeWeatherPresets}=await import('../src/i18n/page.js');
  const {OVR}=await import('../src/world/weather-presets.js');
  const {setLanguage,t}=await import('../src/i18n/language.js');
  const natural={value:'-1',textContent:'Natural weather',dataset:{}};
  const select={lang:'en',value:'2',options:[natural],add(option){this.options.push(option);}};
  setLanguage('en');
  try {
    addWeatherPresets(select,OVR,(textContent,i)=>({textContent,value:String(i),dataset:{}}));
    const entries=select.options.slice(1);
    const options=entries.map(x=>x.value);
    assert.deepEqual(options,OVR.map((_,i)=>String(i)));
    assert.deepEqual(entries.map(o=>o.textContent),OVR.map(v=>t('settings',v.labelKey)));
    assert.ok(entries.every(o=>!/\p{Script=Han}/u.test(o.textContent)));
    setLanguage('zh'); localizeWeatherPresets(select,'zh-Hans');
    assert.deepEqual(entries.map(o=>o.textContent),OVR.map(v=>v.name));
    assert.deepEqual(entries.map(o=>o.value),options);
    assert.equal(select.value,'2');
    assert.equal(select.options[0],natural);
    setLanguage('en'); localizeWeatherPresets(select,'en');
    assert.deepEqual(entries.map(o=>o.textContent),OVR.map(v=>t('settings',v.labelKey)));
    assert.equal(select.value,'2');
  } finally {setLanguage('en');}
});

test('the helm compass relabels its existing ticks without moving the heading or marks',()=>{
  const {buildSync}=require('esbuild'), {runInNewContext}=require('node:vm');
  const script=buildSync({bundle:true,write:false,format:'iife',stdin:{resolveDir:process.cwd(),contents:`
    import {CompassTape} from './src/ui/compass-tape.js';
    import {setLanguage} from './src/i18n/language.js';
    window.compass=CompassTape;
    window.choose=language=>{document.documentElement.dataset.gameLanguage=language; setLanguage(language); CompassTape.localize();};
  `}}).outputFiles[0].text;
  const element=()=>({style:{},dataset:{},children:[],replaceChildren(...nodes){this.children=nodes;}});
  const nodes={'compass-scale':element(),'course-read':element(),'compass-tape':{clientWidth:400},
    'wind-mark':{style:{},hidden:true,classList:{toggle(){}}}};
  const document={documentElement:element(),createElement:element,getElementById:id=>nodes[id]}, window={};
  runInNewContext(script,{document,window,addEventListener(){}});
  window.choose('zh'); // Language settings are initialized before the HUD is built.
  window.compass.init();
  window.compass.setHeading(89.91,'090°');
  window.compass.mark('wind-mark',45);
  const scale=nodes['compass-scale'], before=scale.children.slice(), transform=scale.style.transform, wind=nodes['wind-mark'].style.transform;
  const labels=()=>scale.children.map(tick=>tick.textContent).slice(4,12);
  assert.equal(scale.lang,'zh-Hans');
  assert.equal(nodes['course-read'].lang,'zh-Hans');
  assert.equal(nodes['course-read'].textContent,'090° 东');
  assert.equal(window.compass.direction(99),'东');
  assert.equal(window.compass.direction(22.5),'东北');
  assert.equal(scale.children.length,17);
  assert.equal(scale.style.width,'2160px');
  assert.equal(transform,'translateX(-810px)');
  assert.equal(wind,'translateX(135px)');
  assert.deepEqual(labels(),['北','东北','东','东南','南','西南','西','西北']);
  window.choose('en');
  assert.equal(scale.lang,'en');
  assert.equal(nodes['course-read'].lang,'en');
  assert.equal(nodes['course-read'].textContent,'090° E');
  assert.equal(window.compass.direction(99),'E');
  assert.equal(window.compass.direction(22.5),'NE');
  assert.equal(window.compass.direction(359.99),'N');
  assert.deepEqual(labels(),['N','NE','E','SE','S','SW','W','NW']);
  for(const [i,tick] of scale.children.entries()){
    assert.equal(tick,before[i]);
    assert.equal(tick.style.left,i*135+'px');
    assert.equal(tick.className,i%2===0?'cardinal':undefined);
  }
  assert.equal(scale.style.transform,transform);
  assert.equal(nodes['wind-mark'].style.transform,wind);
  window.choose('zh');
  assert.equal(nodes['course-read'].textContent,'090° 东');
  assert.deepEqual(labels(),['北','东北','东','东南','南','西南','西','西北']);
});

test('chart forecasting keeps the existing sky classes and does not confuse snow with light rain',async ()=>{
  const {setLanguage}=await import('../src/i18n/language.js');
  const {chartForecastSky}=await import('../src/navigation/text.js');
  const cases=[
    ['storm','雷暴','Thunderstorm'], ['tempest','风暴','Storm'], ['drizzle','飘雪','Light snow'],
    ['downpour','暴雨','Very heavy rain'], ['heavyRain','大雨','Heavy rain'], ['rain','中雨','Moderate rain'],
    ['drizzle','小雨','Light rain'], ['fog','有雾','Fog'], ['gale','大风','Strong wind'], ['calm','无风','No wind'],
    ['breeze','微风','Light breeze'], ['overcast','阴天','Overcast'], ['cloud','多云','Cloudy'],
    ['night','晴夜','Clear night'], ['clear','晴朗','Clear skies']
  ];
  try {
    for (const [icon,zh,en] of cases) {
      setLanguage('en');assert.equal(chartForecastSky([icon,zh]),en);
      setLanguage('zh');assert.equal(chartForecastSky([icon,zh]),zh);
    }
  } finally {setLanguage('en');}
});

test('chart steering keeps the wrap, hold threshold, and reversed helm under sternway in both languages',async ()=>{
  const {setLanguage}=await import('../src/i18n/language.js');
  const {chartSteeringText}=await import('../src/navigation/text.js');
  const cases=[
    [2,359,false,'Hold course','保持航向'],
    [4,0,false,'Turn 4° to starboard','右转 4°'],
    [1,355,false,'Turn 6° to starboard','右转 6°'],
    [355,1,false,'Turn 6° to port','左转 6°'],
    [1,355,true,'Backing · Helm to port','倒航 · 压左舵'],
    [355,1,true,'Backing · Helm to starboard','倒航 · 压右舵'],
    [92,90,true,'Hold course','保持航向']
  ];
  try {
    for (const [language,index] of [['en',3],['zh',4]]) {
      setLanguage(language);
      for (const row of cases) assert.equal(chartSteeringText(...row.slice(0,3)),row[index]);
    }
  } finally {setLanguage('en');}
});

test('boatyard specs and boarding retain numbers and distinguish localized hull types',async()=>{
  const {setLanguage,t}=await import('../src/i18n/language.js');
  const {boatyardText,boatyardBlockText}=await import('../src/i18n/boatyard-card.js');
  const {FLEET_SPECS}=await import('../src/vessels/fleet-catalog.js');
  const names=FLEET_SPECS.map(ship=>ship.name);
  try {
    setLanguage('en');
    const en=(key,values)=>boatyardText(key,values,'en'), zh=(key,values)=>boatyardText(key,values,'zh');
    assert.equal(t('fleet','draft',{draft:1.48}),'Unladen draft 1.48 m');
    assert.equal(t('fleet','rating',{rating:100}),'Seaworthiness 100');
    assert.equal(boatyardBlockText('靠港后才能换船','en'),'Dock before switching boats');
    assert.equal(boatyardBlockText('靠港后才能换船','zh'),'靠港后才能换船');
    assert.equal(boatyardBlockText('Unrelated error','en'),'Unrelated error');
    assert.deepEqual(FLEET_SPECS.map(({id})=>en('type-'+id)),[
      'Gaff-rigged fishing sloop','Two-masted square-rigger','Chinese junk',
      'Wooden catamaran','Three-masted, black-sailed ship'
    ]);
    assert.equal(en('capacity',{value:900}),'Capacity 900 kg');
    assert.equal(en('cargoAboard',{weight:8.25}),'Cargo aboard 8.25 kg');
    assert.equal(en('buyDirect',{price:840}),'Buy at full price · 840 silver');
    assert.equal(en('buyVoucher',{price:600}),'Buy with voucher · 600 silver');
    setLanguage('zh');
    assert.deepEqual(FLEET_SPECS.map(({id})=>zh('handling-'+id)),
      ['灵活转舵','顺风走货','横浪稳航','横风快航','顺风远航']);
    assert.equal(zh('capacity',{value:900}),'载重 900 公斤');
    assert.equal(zh('cargoAboard',{weight:8.25}),'载货 8.25 公斤');
    assert.equal(zh('buyDirect',{price:840}),'商行直购 · 840 银币');
    assert.deepEqual(FLEET_SPECS.map(ship=>ship.name),names);
    assert.deepEqual(FLEET_SPECS.map(ship=>ship.id),['sloop','corsair','junk','catamaran','black-pearl']);
    for (const {id} of FLEET_SPECS) {
      assert.ok(en('note-'+id).includes('.'));
      assert.ok(zh('note-'+id).includes('。'));
      assert.doesNotMatch(en('note-'+id),/\p{Script=Han}|undefined|\{value\}/u);
    }
  } finally {setLanguage('en');}
});

test('the five boat cards, an existing boatyard shortcut and port title follow a language change without rebuilding',async()=>{
  const {applyFleetShortcutLanguage}=await import('../src/i18n/boatyard-card.js');
  const {FLEET_SPECS}=await import('../src/vessels/fleet-catalog.js');
  const {setLanguage}=await import('../src/i18n/language.js');
  const node=(fleetStat,value)=>({dataset:value===undefined?{fleetStat}:{fleetStat,value}});
  const cards=FLEET_SPECS.flatMap(({id})=>['type-','handling-','note-'].map(key=>node(key+id)));
  const port=[node('grade-1'),node('type-sloop')], numbers=[node('rating','100'),node('capacity','240')];
  const button={dataset:{shipName:'Cove 四',shipType:'type-sloop',shipPolicy:'insuranceInsuredShort'}};
  const previousWindow=globalThis.window, previousDocument=globalThis.document;
  try {
    globalThis.window={LoneSailCover:{bootQuery:new URLSearchParams()}};
    globalThis.document={documentElement:{dataset:{gameLanguage:'en'}}};
    const {applyFleetCardLanguage}=await import('../src/i18n/player-settings.js');
    const relabel=lang=>{
      setLanguage(lang);
      document.documentElement.dataset.gameLanguage=lang;
      for (const labels of [cards,port,numbers])applyFleetCardLanguage({querySelectorAll:()=>labels});
      applyFleetShortcutLanguage(button,lang);
    };
    relabel('en');
    assert.match(cards[2].textContent,/patched grey hemp sail/);
    assert.ok(cards.every(card=>card.lang==='en' && !/\p{Script=Han}/u.test(card.textContent)));
    assert.deepEqual(port.map(card=>card.textContent),['Class I · Coastal','Gaff-rigged fishing sloop']);
    assert.deepEqual(numbers.map(card=>card.textContent),['Seaworthiness 100','Capacity 240 kg']);
    assert.equal(button.title,'Boatyard (B) · Cove 四 · Gaff-rigged fishing sloop · Insured');
    relabel('zh');
    assert.match(cards[2].textContent,/补过的灰麻帆/);
    assert.ok(cards.every(card=>card.lang==='zh-Hans' && /\p{Script=Han}/u.test(card.textContent)));
    assert.deepEqual(port.map(card=>card.textContent),['I · 近岸','单桅斜桁渔船']);
    assert.deepEqual(numbers.map(card=>card.textContent),['抗浪 100','载重 240 公斤']);
    assert.equal(button.title,'船坞（B） · Cove 四 · 单桅斜桁渔船 · 已投保');
    relabel('en');
    assert.equal(button.title,'Boatyard (B) · Cove 四 · Gaff-rigged fishing sloop · Insured');
    assert.equal(button.dataset.shipName,'Cove 四');
  } finally {
    globalThis.document=previousDocument;
    globalThis.window=previousWindow;
    setLanguage('en');
  }
});

test('boatyard identity re-labels sailcloth in place and keeps save limits and unknown errors intact',async()=>{
  const {applySailclothLanguage,boatyardIdentityErrorText,boatyardText}=await import('../src/i18n/boatyard-card.js');
  const {nameLimit}=await import('../src/vessels/fleet-catalog.js');
  const options=['original','indigo','madder'].map(value=>({value}));
  const select={options,value:'indigo'};
  applySailclothLanguage(select,'en');
  assert.deepEqual(options.map(o=>[o.value,o.textContent,o.lang]),[
    ['original','Original sailcloth','en'],['indigo','Sea indigo','en'],['madder','Madder red','en']]);
  assert.equal(select.options,options);
  assert.equal(select.value,'indigo');
  applySailclothLanguage(select,'zh');
  assert.deepEqual(options.map(o=>[o.value,o.textContent,o.lang]),[
    ['original','原装帆布','zh-Hans'],['indigo','海靛蓝帆','zh-Hans'],['madder','茜草红帆','zh-Hans']]);
  assert.equal(select.options,options);
  assert.equal(select.value,'indigo');
  assert.equal(boatyardText('identitySaved',undefined,'en'),'Ship details saved.');
  assert.equal(boatyardText('identitySaved',undefined,'zh'),'船只档案已保存。');
  const tooLong='船名最多 '+nameLimit+' 个字符。';
  assert.equal(boatyardIdentityErrorText(tooLong,nameLimit,'en'),'Use no more than '+nameLimit+' characters for the ship name.');
  assert.equal(boatyardIdentityErrorText(tooLong,nameLimit,'zh'),tooLong);
  assert.equal(boatyardIdentityErrorText('靠港后才可更换帆布。',nameLimit,'en'),'Dock before changing sailcloth.');
  assert.equal(boatyardIdentityErrorText('Storage interrupted',nameLimit,'en'),'Storage interrupted');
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

test('the final source gate rejects all Han, including reused strings and legacy regex', () => {
  const live=new Map([
    ['src/a.js',[{value:'港',line:11},{value:'港',line:12}]],
    ['src/b.js',strings('src/b.js','const match = /船|harbor/g;')]
  ]);
  assert.deepEqual(unlocalizedText(live),[
    'src/a.js:11 Han text outside a language dictionary: "港"',
    'src/a.js:12 Han text outside a language dictionary: "港"',
    'src/b.js:1 Han text outside a language dictionary: "船|harbor"'
  ]);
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

test('the pre-game cover uses the saved locale before any game module and keeps a native failure intact',async()=>{
  const {buildSync}=require('esbuild');
  const {runInNewContext}=require('node:vm');
  const script=buildSync({entryPoints:[require.resolve('../src/startup/cover.js')],
    bundle:true,format:'iife',target:'es2022',write:false}).outputFiles[0].text;
  const buildNode=(dataset={})=>({
    dataset, firstChild:{textContent:''}, children:[],setAttribute(){},removeAttribute(){},hasAttribute(){return false;},
    toggleAttribute(){},replaceChildren(...children){this.children=children;},append(...children){this.children.push(...children);}
  });
  for(const [language,opposite,words] of [
    ['en','zh-CN',['LonelySail','Reload page','Copy diagnostic report','Technical details']],
    ['zh','en-US',['孤帆','刷新页面','复制诊断报告','技术细节']]
  ]) {
    const root=buildNode({boot:'loading'}),title=buildNode({startupText:'brand'}),subtitle=buildNode();
    const alert=buildNode(),report=[];
    const document={documentElement:root,querySelectorAll:()=>[title],addEventListener(){},createElement:()=>buildNode(),
      getElementById:id=>({'err':alert,'departure-subtitle':subtitle})[id]};
    const native='Apple WebGPU: fixture device negotiation failure';
    const window={addEventListener(){},removeEventListener(){}};
    runInNewContext(script,{URLSearchParams,document,window,location:{search:'',origin:'file:',pathname:'/isolated.html'},
      sessionStorage:{getItem:()=>null},localStorage:{getItem:()=>language},
      performance:{now:()=>1},screen:{width:800,height:550},devicePixelRatio:1,
      navigator:{language:opposite,gpu:{requestAdapter:async()=>{throw Error(native);}},clipboard:{writeText:async value=>report.push(JSON.parse(value))}}});
    const cover=window.LoneSailCover;
    cover.applyStartupLanguage();
    assert.equal(root.dataset.gameLanguage,language);
    assert.equal(title.textContent,words[0]);
    assert.equal(subtitle.hidden,language==='en');
    cover.startGraphics(()=>assert.fail('a failed adapter cannot start the game'));
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(root.dataset.boot,'error');
    const [,details,reload,copy]=alert.children;
    assert.deepEqual([reload.textContent,copy.textContent,details.children[0].textContent],words.slice(1));
    assert.match(details.children[1].textContent,/Apple WebGPU: fixture device negotiation failure/);
    await copy.onclick();
    assert.equal(report[0].schema,'lonelysail-failure/1');
    assert.equal(report[0].failStage,'scene');
    assert.match(report[0].cause,/Apple WebGPU: fixture device negotiation failure/);
  }
});

test('the render notice setting keeps the native error and recovery instructions separate',()=>{
  const startupEn=require('../src/i18n/startup.en.js').default, startupZh=require('../src/i18n/startup.zh.js').default;
  const {buildSync}=require('esbuild'),{runInNewContext}=require('node:vm');
  const script=buildSync({bundle:true,write:false,format:'iife',stdin:{resolveDir:process.cwd(),contents:`
    import {haltVoyage,voyageStopSignal} from './src/startup/runtime-status.js';
    import {startupText} from './src/startup/cover-state.js';
    window.fail=(key,cause,retry)=>haltVoyage(startupText(key),cause,retry);
    window.signal=voyageStopSignal;
  `}}).outputFiles[0].text;
  const detail='The GPU did not create a render target',retry=()=>{};
  for(const [dictionaries,key,expected] of [
    [startupEn,'renderDrawFault','The graphics device reported an error. Reload to try again.'],
    [startupEn,'renderTargetFault','The game couldn’t prepare the voyage view. Try a smaller window, then reload.'],
    [startupZh,'renderStartupFault','海面未能启动。请刷新页面重试。'],
    [startupZh,'voyageResourcesFault','航行资源未能载入。请检查网络后刷新页面。']
  ]) {
    const shown=[];
    const window={LoneSailCover:{startupText:key=>dictionaries[key],showError:(...parts)=>shown.push(parts)}};
    runInNewContext(script,{AbortController,window});
    window.fail(key,detail,retry);
    assert.equal(window.signal.aborted,true);
    assert.deepEqual(shown,[[expected,detail,retry]]);
  }
});

test('the chart and sailing trial display the same names, bearings, times and gate numbers',async()=>{
  const {setLanguage,t}=await import('../src/i18n/language.js');
  const {OVR}=await import('../src/world/weather-presets.js');
  const {CompassTape}=await import('../src/ui/compass-tape.js');
  try {
    for(const zh of [false,true]){
      setLanguage(zh?'zh':'en');
      assert.equal(t('navigation','canvasTack'),zh?'换舷':'Tack');
      assert.equal(t('navigation','canvasWreck',{name:'我的航标'}),zh?'沉 · 我的航标':'Wreck · 我的航标');
      assert.equal(t('navigation','trialGateClear',{gate:2,elapsed:'1′08″'}),zh?'已过第2门 · 用时 1′08″':'Gate 2 cleared · 1′08″');
      assert.equal(t('navigation','trialPrevious',{elapsed:'2′11″'}),zh?'上一趟参考 2′11″':'Previous trial: 2′11″');
      assert.equal(t('navigation','trialSpeedToMark',{speed:'−1.2'}),zh?'向标 −1.2 节':'Toward the mark: −1.2 kn');
      assert.equal(t('navigation','trialMissed',{direction:CompassTape.direction(315)}),zh?'错过旗门，绕回西北侧再进门':'Missed the gate. Circle back and enter from the NW.');
      for(const {name,labelKey} of OVR){
        const weather=t('settings',labelKey),notice=t('settings','weatherChanging',{weather});
        assert.equal(notice,zh?'天气渐转'+name:'Weather changing: '+weather);
        assert.ok(zh||!/\p{Script=Han}/u.test(notice));
      }
    }
  } finally {setLanguage('en');}
});

test('the final sea-ready label switches languages without reopening the voyage or changing 100%',()=>{
  const {buildSync}=require('esbuild');
  const {runInNewContext}=require('node:vm');
  const script=buildSync({entryPoints:[require.resolve('../src/startup/cover.js')],
    bundle:true,format:'iife',target:'es2022',write:false}).outputFiles[0].text;
  const root={dataset:{boot:'ready'},toggleAttribute(){}},status={dataset:{}},subtitle={},percent={hidden:false};
  const progress={value:99,max:100,hasAttribute:()=>true};
  const nodes={'boot-status':status,'boot-progress':progress,'boot-percent':percent,'departure-subtitle':subtitle};
  const window={addEventListener(){}};
  const document={documentElement:root,addEventListener(){},getElementById:id=>nodes[id],
    querySelectorAll:()=>status.dataset.startupText?[status]:[]};
  runInNewContext(script,{URLSearchParams,window,document,location:{search:''},navigator:{language:'en-US'},
    sessionStorage:{getItem:()=>null},localStorage:{getItem:()=>null}});
  const cover=window.LoneSailCover;
  cover.bootReadyStatus();
  assert.deepEqual([status.textContent,status.lang,progress.value,progress.max,percent.hidden],['Ready to sail','en',100,100,true]);
  cover.applyStartupLanguage('zh');
  assert.deepEqual([status.textContent,status.lang,root.dataset.boot,progress.value],['海面就绪','zh-Hans','ready',100]);
  cover.applyStartupLanguage('en');
  assert.equal(status.textContent,'Ready to sail');
});

test('a saved fallback reason remains evidence, not the active language of the failure notice',async()=>{
  const {buildSync}=require('esbuild');
  const {runInNewContext}=require('node:vm');
  const script=buildSync({entryPoints:[require.resolve('../src/startup/cover.js')],
    bundle:true,format:'iife',target:'es2022',write:false}).outputFiles[0].text;
  const native='WebGPU 未能编译启动管线：ocean WGSL device error 734';
  const element=()=>({children:[],append(...children){this.children.push(...children);},replaceChildren(...children){this.children=children;}});
  const alert=element(),root={dataset:{boot:'loading'},setAttribute(){},removeAttribute(){},hasAttribute(){return false;},toggleAttribute(){}};
  const window={addEventListener(){},removeEventListener(){}};
  const document={documentElement:root,addEventListener(){},createElement:element,getElementById:id=>({
    err:alert,c:{getContext(kind){assert.equal(kind,'webgl2');return null;}}
  })[id]};
  runInNewContext(script,{URLSearchParams,document,window,location:{search:''},localStorage:{getItem:()=> 'en'},
    sessionStorage:{getItem:key=>key==='lone-sail.graphics-api' ? native : null},
    navigator:{language:'zh-CN',gpu:{requestAdapter:()=>assert.fail('the existing fallback must not reopen WebGPU')}}});
  window.LoneSailCover.startGraphics(()=>assert.fail('neither graphics API is usable'));
  await new Promise(resolve=>setImmediate(resolve));
  const [main,details]=alert.children;
  assert.match(main,/WebGPU could not start earlier in this tab/);
  assert.doesNotMatch(main,/\p{Script=Han}/u);
  assert.equal(details.children[1].textContent,native);
});

test('hull insurance translates the live quote and UI receipt without changing the transaction',async()=>{
  const {boatyardText,boatyardInsurance}=await import('../src/i18n/boatyard-card.js');
  const quote={term:4,premium:42,total:600,hull:600,fittings:0,dyes:0,fee:180};
  for(const [locale,active,uninsured,fee] of [
    ['en','1/4 deliveries left','Uninsured','Salvage costs 180 silver (30%).'],
    ['zh','余 1/4 期','未投保','沉船打捞费 30% = 180 银币'],
  ]){
    assert.equal(boatyardText('insuranceLeft',{left:1,total:4},locale),active);
    assert.equal(boatyardText('insuranceNone',undefined,locale),uninsured);
    assert.ok(boatyardText('insuranceBreakdown',quote,locale).endsWith(fee));
    const bank=boatyardText('insuranceBankInfo',quote,locale);
    assert.ok(bank.includes('4') && bank.includes('30%') && !bank.includes('undefined'));
    assert.ok(boatyardText('insuranceBankAboard',{name:'Cove 四'},locale).startsWith('Cove 四'));
  }
  const original='Cove 四 已续保 4 期船险，付了 42 银币。';
  let calls=0;
  assert.equal(await boatyardInsurance.buy(async()=>{calls++;return original;},quote,'en'),'Hull insured for 4 deliveries. Paid 42 silver.');
  assert.equal(calls,1);
  assert.equal(await boatyardInsurance.buy(async()=>original,quote,'zh'),original);
  await assert.rejects(boatyardInsurance.buy(async()=>{throw Error('船险保费刚变动，重看一次报价。');},quote,'en'),/premium has changed/);
  const native=Error('Native ledger I/O failed');
  await assert.rejects(boatyardInsurance.buy(async()=>{throw native;},quote,'en'),error=>error===native);
});

test('the first pilot-lamp offer keeps the actual cargo, pay range and known refusal text in both languages',async()=>{
  const {pilotLampWord:word,pilotLampError:describe,pilotLampCondition:condition}=await import('../src/i18n/pilot-lamps.js');
  const offer={kg:140,bonus:72}, en={from:'Setsail Harbor',to:'Beacon Cape',kg:140,condition:condition(.6,true,'en')};
  const zh={from:'起航港',to:'灯岬港',kg:140,condition:condition(.6,true,'zh')};
  assert.equal(word('pier',offer,'en'),'140 kg · Deliver to the pier');
  assert.match(word('offer',offer,'en'),/16–48 silver.*plus 72 silver/);
  assert.equal(word('weightRoute',en,'en'),'Setsail Harbor → Beacon Cape · 140 kg · Cargo condition 60%');
  assert.equal(word('handover',undefined,'en'),'Deliver cargo');
  assert.equal(word('weightRoute',zh,'zh'),'起航港 → 灯岬港 · 140 公斤 · 货物成色 60%');
  assert.equal(word('offerShort',offer,'zh'),'16–48 (+72) 银币');
  assert.equal(describe('把货送到收货港再交。','en'),'Take the cargo to the receiving port before you hand it over.');
  assert.equal(describe('超出本船的装载上限。','zh'),'超出本船的装载上限。');
  assert.equal(describe('Ledger I/O failed','en'),'Ledger I/O failed');
});

test('only a first-light quote that rounds up to 60% says the cargo is still below 60%',async()=>{
  const {pilotLampCondition}=await import('../src/i18n/pilot-lamps.js');
  const raw=[.5,.5949,.595,.599,.59999,.60,.6001,.61];
  const normal=[50,59,60,60,60,60,60,61];
  for(const [lang,prefix,below] of [
    ['en','Cargo condition ','Cargo condition: Below 60%'],
    ['zh','货物成色 ','货物成色未到 60%'],
  ]){
    assert.deepEqual(raw.map(n=>pilotLampCondition(n,false,lang)),normal.map(n=>prefix+n+'%'));
    assert.deepEqual(raw.map(n=>pilotLampCondition(n,true,lang)),normal.map((n,i)=>i>=2&&i<=4?below:prefix+n+'%'));
  }
});

test('the crest warning retains the original bearing, countdown and steering advice in both languages', async () => {
  const {setLanguage,t}=await import('../src/i18n/language.js');
  const cases={
    zh:['巨浪 359° · 约 13 秒 · 收帆迎浪','巨浪 359° · 约 13 秒 · 退出船钓，收帆迎浪','眼下有巨浪 · 请掌舵'],
    en:['Breaking wave from 359° · ~13s · Lower sail; head into it',
      'Breaking wave from 359° · ~13s · Stop fishing; lower sail and head into it','Breaking wave nearby · Take the helm']
  };
  try {
    for(const [locale,messages] of Object.entries(cases)) {
      setLanguage(locale);
      for(const [index,key] of ['headIntoWave','leavingFishing'].entries()) {
        const action=t('voyage-warning',key);
        assert.equal(t('voyage-warning','crest',{bearing:'359°',seconds:13,action}),messages[index]);
      }
      assert.equal(t('voyage-warning','takeHelm'),messages[2]);
    }
  } finally {setLanguage('en');}
});

test('the sailing status keeps directionless wind, force, wave height, distance and clock state', async () => {
  const {setLanguage,t}=await import('../src/i18n/language.js');
  const {seaStatusText}=await import('../src/navigation/text.js');
  const cases={
    zh:['风微 0 级 · 浪高 0.4 米 · 已航 980 米','西南风 12 级 · 浪高 9.8 米 · 已航 12.30 海里 · 航行时钟已减速'],
    en:['Calm (force 0) · Waves\u00a00.4\u00a0m · Sailed\u00a0980\u00a0m','SW wind, force 12 · Waves\u00a09.8\u00a0m · Sailed\u00a012.30\u00a0nm · Simulation running slow']
  };
  try {
    for(const [locale,messages] of Object.entries(cases)){
      setLanguage(locale);
      assert.equal(seaStatusText({direction:null,force:0,waveHeight:.36,distance:t('navigation','meters',{value:980}),clockSlowed:false}),messages[0]);
      const light=seaStatusText({direction:null,force:1,waveHeight:.36,distance:t('navigation','meters',{value:980}),clockSlowed:false});
      assert.equal(light,locale==='zh' ? '风微 1 级 · 浪高 0.4 米 · 已航 980 米' : 'Wind force 1 · Waves\u00a00.4\u00a0m · Sailed\u00a0980\u00a0m');
      const stronger=seaStatusText({direction:null,force:6,waveHeight:.36,distance:t('navigation','meters',{value:980}),clockSlowed:false});
      assert.equal(stronger,locale==='zh' ? '风微 6 级 · 浪高 0.4 米 · 已航 980 米' : 'Wind force 6 · Waves\u00a00.4\u00a0m · Sailed\u00a0980\u00a0m');
      const direction=t('navigation','compassSW'), distance=t('navigation','nauticalMiles',{value:'12.30'});
      assert.equal(seaStatusText({direction,force:12,waveHeight:9.8,distance,clockSlowed:true}),messages[1]);
    }
  } finally {setLanguage('en');}
});

test('the helm readout preserves rudder direction, rounding and sail end stops in both languages',async ()=>{
  const {setLanguage}=await import('../src/i18n/language.js');
  const {helmReadoutText}=await import('../src/navigation/text.js');
  const cases=[
    [0,56,0,'中舵 · 帆 56%','Centered · Sail 56%'],
    [.49,0,1,'中舵 · 落帆 0%','Centered · Sail down 0%'],
    [-.49,100,-1,'中舵 · 满帆 100%','Centered · Full sail 100%'],
    [.51,1,1,'左舵 1° · 升帆 1%','1° port · Raising sail 1%'],
    [-.51,99,-1,'右舵 1° · 降帆 99%','1° starboard · Lowering sail 99%'],
    [12.1,75,-.14,'左舵 12° · 降帆 75%','12° port · Lowering sail 75%'],
    [-49.91,25,.14,'右舵 50° · 升帆 25%','50° starboard · Raising sail 25%']
  ];
  try {
    for(const [angle,percent,order,zh,en] of cases) {
      const reading={rudder:angle*Math.PI/180,percent,order};
      setLanguage('zh'); assert.equal(helmReadoutText(reading),zh);
      setLanguage('en'); assert.equal(helmReadoutText(reading).replaceAll('\u00a0',' '),en);
    }
  } finally {setLanguage('en');}
});

test('trim advice retains its helm direction, action and sail feedback in each language',async ()=>{
  const {setLanguage}=await import('../src/i18n/language.js');
  const {trimReadoutText}=await import('../src/navigation/text.js');
  const cases=[
    [{key:'trimSailDown'},'帆已落下','Sail down'],
    [{key:'trimNoGo'},'迎风失速 · 偏离来风','Into the wind · Turn\u00a0away'],
    [{key:'trimSheetIn'},'帆在抖 · 收紧帆索','Sail luffing · Sheet in'],
    [{key:'trimEaseSheet'},'帆太紧 · 放松帆索','Sheet too tight · Ease it'],
    [{key:'trimSquareSpill'},'正提下层横帆脚','Lifting the lower sail’s foot'],
    [{key:'trimSquareDraw'},'下层横帆重新展开','Lower square sail unfurling'],
    [{key:'trimHoldHelm',reach:'trimUpwind',side:'trimPort'},'左舷迎风 · 稳舵','Port tack · Upwind · Hold course'],
    [{key:'trimSailFlutter',reach:'trimBroadReach',side:'trimStarboard'},'右舷斜顺风 · 帆缘拍动','Starboard broad reach · Sail fluttering']
  ];
  try{
    for(const [state,zh,en] of cases){
      setLanguage('zh'); assert.equal(trimReadoutText(state),zh);
      setLanguage('en'); assert.equal(trimReadoutText(state),en);
    }
  }finally{setLanguage('en');}
});

test('the sail panel distinguishes sail area, sail or yard angle, and heel in both languages',async()=>{
  const {setLanguage}=await import('../src/i18n/language.js');
  const {rigReadoutText}=await import('../src/navigation/text.js');
  const sailing={auto:true,percent:76,square:false,angle:24,heel:11};
  const square={auto:false,percent:0,square:true,angle:52,heel:7};
  try {
    setLanguage('zh');
    assert.deepEqual(rigReadoutText(sailing),{gauge:'帆角 24°',mode:'自动调帆 · 帆 76%',angles:'帆角 24° · 横倾 11°'});
    assert.deepEqual(rigReadoutText(square),{gauge:'横桁角 52°',mode:'手动调帆 · 帆 0%',angles:'横桁角 52° · 横倾 7°'});
    setLanguage('en');
    assert.deepEqual(rigReadoutText(sailing),{gauge:'Sail angle 24°',mode:'Auto · Sail 76%',angles:'Sail angle 24° · Heel 11°'});
    assert.deepEqual(rigReadoutText(square),{gauge:'Yard angle 52°',mode:'Manual · Sail 0%',angles:'Yard angle 52° · Heel 7°'});
  } finally {setLanguage('en');}
});

test('each fish and bait has a readable English journal entry without changing its saved identity', async () => {
  const {fishingSpecies,fishingBaits}=await import('../src/fishing/species.js');
  const {fishName,habitatNote,baitName,baitNote}=await import('../src/i18n/fishing-journal.js');
  for (const [entries,name,note,original] of [
    [fishingSpecies,fishName,habitatNote,entry=>entry.habitat+'。'],
    [fishingBaits,baitName,baitNote,entry=>entry.note]
  ]) {
    const names=new Set();
    for (const entry of entries) {
      assert.equal(name(entry,'zh'),entry.name);
      assert.equal(note(entry,'zh'),original(entry));
      const english=name(entry,'en'), reading=note(entry,'en');
      assert.ok(english && reading && !/\p{Script=Han}/u.test(english+reading),entry.id);
      assert.ok(!names.has(english),'ambiguous journal entry: '+english); names.add(english);
    }
  }
});

test('live fishing cues switch language without changing a tentative bite, an actual take or a lost fish',async()=>{
  const {anglingText,anglingReadout}=await import('../src/i18n/angling.js');
  const states=['floatFirstTap','floatStrike','spatRetry','spatGone','slackLost','lineSnapped','netMissed','netAboard'];
  const zh=states.map(key=>anglingText(key,undefined,'zh'));
  const en=zh.map(cue=>anglingReadout(cue,'en'));
  assert.deepEqual(zh.map(cue=>anglingReadout(cue,'zh')),zh);
  assert.equal(new Set(en).size,states.length);
  assert.ok(en.every(cue=>cue && !/\p{Script=Han}/u.test(cue)));
  assert.match(en[1],/strike/i); assert.doesNotMatch(en[0],/strike/i);
  assert.match(en[4],/slack/i); assert.match(en[5],/snap/i);
  assert.equal(anglingReadout('5.0 m','en'),'5.0 m');
  const bait='bait $&'; // A player-visible value, not a replacement pattern.
  for (const language of ['en','zh']) assert.ok(anglingText('outOfBait',{bait},language).includes(bait));
});

test('switching language keeps the selected course, chart aliases and meridians',async()=>{
  const {sceneCatalog}=await import('../src/world/vantage-scenes.js');
  const {FLEET_SPECS}=await import('../src/vessels/fleet-catalog.js');
  const {polarMouths}=await import('../src/world/polar-passages.js');
  const {chartedPlaceName,localizeSceneCourses}=await import('../src/i18n/world-places.js');
  const {seaBearingCue}=await import('../src/world/sea-encounter-text.js');
  const waters={dataset:{worldGroup:'waters'}},sights={dataset:{worldGroup:'sights'}};
  const select={value:'12',querySelectorAll:()=>[waters,sights]};
  const courses=[...sceneCatalog,{id:'rain-lighthouse',title:'雨中的灯塔 · 序章试航'}];
  select.options=courses.map(({id,region,waterMark,mythSite,ship})=>({value:id,
    parentElement:region||waterMark?waters:mythSite?sights:select,
    dataset:{vessel:FLEET_SPECS.find(s=>s.id===ship)?.name,vesselId:ship}}));
  for (const language of ['en','zh']) {
    localizeSceneCourses(select,language);
    assert.equal(select.value,'12');
    for(const [i,{id,title}] of courses.entries()) {
      const o=select.options[i], prefix=o.parentElement===select && /^\d+$/.test(id)?id+'　':'';
      assert.equal(o.value,id);
      if(language==='zh')assert.equal(o.textContent,prefix+title,id);
      else {
        assert.ok(o.textContent&&!o.textContent.includes('undefined'),id);
        assert.ok(!/\p{Script=Han}/u.test(o.textContent),id);
      }
    }
  }
  for (const mouth of polarMouths) {
    const [,pole,,longitude]=mouth.id.match(/^(north|south)-(polar-mouth)-(0|180)$/);
    assert.equal(chartedPlaceName(mouth,'zh'),(pole==='north'?'北':'南')+'极水道 '+longitude+'°');
    assert.equal(chartedPlaceName(mouth,'en'),(pole==='north'?'North':'South')+' polar channel '+longitude+'°');
    assert.equal(chartedPlaceName({...mouth,name:'My buoy'},'en'),'My buoy');
  }
  for(const [direction,label] of Object.entries({北:'N',东北:'NE',东:'E',东南:'SE',南:'S',西南:'SW',西:'W',西北:'NW'})) {
    assert.equal(seaBearingCue('oldWhaleCall',direction,'zh'),direction+'面有低沉鲸鸣。');
    assert.equal(seaBearingCue('oldWhaleCall',direction,'en'),'A low whale call from '+label+'.');
  }
});

test('anchorage, berth, hull and temple readouts change language without changing the voyage', async()=>{
  const {readFileSync}=require('node:fs'), {compileFunction}=require('node:vm');
  const {transformSync}=require('esbuild');
  const {campText,applyCampText}=await import('../src/camping/text.js');
  const {t,setLanguage}=await import('../src/i18n/language.js');
  const {portVesselName,wreckCauseText}=await import('../src/i18n/boatyard-card.js');
  const {default:originalRescue}=await import('../src/i18n/swim-rescue.zh.js');
  const element=()=>({style:{},dataset:{},handlers:{},attributes:new Map(),
    textContent:'',classList:{toggle(){}},querySelector:()=>element(),querySelectorAll:()=>[],
    setAttribute(key,value){this.attributes.set(key,value);},getAttribute(key){return this.attributes.get(key);},
    toggleAttribute(key,on){if(on)this.attributes.set(key,'');else this.attributes.delete(key);},
    addEventListener(type,fn){(this.handlers[type]??=[]).push(fn);}});
  const nodes=new Map(), byId=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
  const document={documentElement:element(),getElementById:byId,addEventListener(){}};
  const state={owned:false,lit:false,ornament:'none'}, ship={id:'sloop',length:9,price:0}, cutter={id:'junk',price:100,name:'丹霞'};
  const label=element(), icon=element();
  byId('temple-look').querySelector=selector=>selector==='use'?icon:label;
  let writes=0, threshold=85, bed={depth:32,kind:'deep'}, trialStops=0;
  const Ledger={state:{homeBay:state},loaded:true,async change(change){writes++;change(this.state);}};
  const Boat={ship,area:0,u:.86,v:0};
  const locale=()=>document.documentElement.dataset.gameLanguage;
  const host={byId,t,campText,applyCampText,Ledger,Boat,Keys:{},
    portVesselName:(ship,alias)=>portVesselName(ship,alias,locale()),
    wreckCauseText:reason=>wreckCauseText(reason,locale()),
    setReadout:(node,value)=>{node.textContent=value;},
    setReadoutAttribute:(node,key,value)=>node.setAttribute(key,value),
    Activity:{survival:'aboard',fishing:'off'},homeBayOrnaments:['none','shell'],
    homeBayBerth:{x:42,z:200},Weather:{absX:()=>42,absZ:()=>200,cur:{storm:.8,wind:17}},
    worldPropCollectors:new Set(),Globe:{dx:x=>x},
    CompassTape:{mark(){}},FLEET:[ship,cutter],Shipyard:{fit:()=>({condition:90}),floodThreshold:()=>threshold},
    voyageProgressPrefix:()=> 'test.',isVoyagePreview:()=>false,readLocalJSON:()=>null,vesselMaterial:{},
    Fishing:{phase:'off'},Waves:{},fishingBedAt:()=>bed,PassagePilot:{},modalPaused:()=>false,harbourAt:()=>null,underway:true,
    Cabin:{close(){}},Cam:{},SailTrial:{stop(){trialStops++;}},
    FogVoyage:{},OffshoreMail:{},MailRelay:{}};
  for (const path of ['home-bay','anchorage','survival','temple-view']) {
    const name='src/voyage/'+path+'.js';
    const {code}=transformSync(readFileSync(name,'utf8'),{format:'cjs'});
    const module={exports:{}};
    compileFunction(code,['module','require','document','addEventListener'],{filename:name})(
      module,file=>file==='../i18n/swim-rescue.zh.js'?{__esModule:true,default:originalRescue}:host,document,()=>{});
    Object.assign(host,module.exports);
  }
  const {HomeBay,Anchorage,VoyageSurvival,TempleView}=host;
  setLanguage('en');
  HomeBay.tiedShip=Boat.ship;
  HomeBay.init();
  TempleView.init();
  HomeBay.panel.open=true;
  HomeBay.refresh();
  await byId('home-bay-claim').onclick();
  const choose=async language=>{
    document.documentElement.dataset.gameLanguage=language;setLanguage(language);
    for (const handler of byId('game-language').handlers.change) handler();
    await Promise.resolve();
  };
  assert.equal(byId('home-bay-tie').textContent,'Cast off');
  assert.equal(byId('home-bay-status').textContent,'Home anchorage recorded.');
  assert.equal(Anchorage.dropSurvey(),'Cast off from the Home Anchorage buoy first.');
  const temple=byId('temple-look');
  assert.equal(label.textContent,'Look underwater');
  temple.onclick();
  assert.equal(TempleView.active,undefined);
  TempleView.near=true;
  temple.onclick();
  assert.equal(temple.getAttribute('aria-pressed'),'true');
  assert.equal(icon.getAttribute('href'),'#pi-back');
  assert.equal(temple.title,'Return to the surface (V)');
  await choose('zh');
  assert.equal(HomeBay.panel.lang,'zh-Hans');
  assert.equal(TempleView.active,true);
  assert.equal(trialStops,1);
  assert.equal(temple.title,'返回海面（V）');
  temple.onclick();
  assert.equal(temple.getAttribute('aria-pressed'),'false');
  assert.equal(icon.getAttribute('href'),'#pi-eye');
  assert.equal(label.textContent,'潜入海底');
  assert.equal(byId('home-bay-tie').textContent,'解开缆绳');
  assert.equal(byId('home-bay-status').textContent,'已记下这处归航泊位。');
  assert.equal(Anchorage.dropSurvey(),'先解开归帆湾的缆绳');
  assert.equal(Anchorage.exposureWarning({x:0,z:0}),'风浪太大，等风势减弱、浪小些再试');
  assert.equal(writes,1);
  assert.deepEqual(state,{owned:true,lit:false,ornament:'none'});
  assert.equal(HomeBay.tiedShip,Boat.ship);

  HomeBay.release();
  assert.equal(Anchorage.survey({x:0,z:0},ship,0),'anchorTooDeep');
  bed={depth:2,kind:'rock'};
  assert.equal(Anchorage.survey({x:0,z:0},ship,0),'anchorRock');
  assert.equal(Anchorage.dropSurvey(),'船速还有 0.9 米/秒，等船慢下来再抛锚');
  VoyageSurvival.flood=.3;
  VoyageSurvival.refresh();
  assert.equal(byId('wave-orders').textContent,'船舱进水 30% · 正在排出');
  assert.equal(byId('bail').textContent,'按住 O 舀水');
  await choose('en');
  VoyageSurvival.refresh();
  assert.equal(Anchorage.dropSurvey(),'Still making 0.9 m/s. Let the boat slow before you drop anchor.');
  assert.equal(Anchorage.exposureWarning({x:0,z:0}),'Too rough to anchor. Wait for the wind and sea to ease.');
  assert.equal(byId('wave-orders').textContent,'Water in the hold: 30% · Draining.');
  assert.equal(byId('voyage-waterline').textContent,'Hull condition 90%');
  threshold=95;
  VoyageSurvival.refresh();
  assert.equal(byId('wave-orders').textContent,'Water in the hold: 30% · Still rising. Head to port for repairs.');
  assert.equal(VoyageSurvival.flood,.3);
  const casualty=Object.freeze({id:'prior-wreck',epoch:5,ship:cutter.id,shipName:'港外的灯',
    death:'沉船 · 船长遇难',reason:'横浪拍上船舷 · 船舱进水，船只沉没',insured:true,totalValue:150,salvageFee:45});
  const priorReceipt=JSON.stringify(casualty);
  VoyageSurvival.paintWreck(casualty);
  assert.equal(byId('wreck-title').textContent,'Shipwreck · Captain lost');
  assert.equal(byId('wreck-reason').textContent,'A wave struck the boat broadside · The hull flooded and sank');
  assert.equal(byId('wreck-badge').textContent,'Insured · Awaiting salvage');
  assert.match(byId('wreck-loss').textContent,/港外的灯 was valued at 150 silver.*30% \(45 silver\)/u);
  assert.equal(byId('wreck-return').textContent,'Return to port');
  assert.equal(JSON.stringify(casualty),priorReceipt,'display does not rewrite the accident or the custom name');
  VoyageSurvival.paintWreck({...casualty,death:'wreckDrowned',reason:'salvageDidNotClimb',shipName:'丹霞',defaultShipName:true});
  assert.equal(byId('wreck-title').textContent,'Drowned');
  assert.equal(byId('wreck-reason').textContent,'You couldn’t get back aboard');
  assert.match(byId('wreck-loss').textContent,/^Danxia was valued/u);
  VoyageSurvival.paintWreck({...casualty,death:'港外失事',reason:'遇险位置尚未确认'});
  assert.equal(byId('wreck-title').textContent,'港外失事');
  assert.equal(byId('wreck-reason').textContent,'遇险位置尚未确认');
  await choose('zh');
  VoyageSurvival.paintWreck(casualty);
  assert.equal(byId('wreck-badge').textContent,'已投保 · 登记待打捞');
  assert.match(byId('wreck-loss').textContent,/港外的灯总费用 150 银币.*30%（45 银币）/u);
  const epitaph='这份硬核存档已经清空。';
  VoyageSurvival.paintWreck({...casualty,epitaph});
  assert.equal(byId('wreck-loss').textContent,epitaph);
  assert.equal(byId('wreck-return').textContent,'回到启动页');
  assert.equal(writes,1);
  setLanguage('en');
});

test('the existing Free-mode chart jump keeps the destination and uses a name even at a polar channel',async()=>{
  const {readFileSync}=require('node:fs'), {compileFunction}=require('node:vm');
  const {transformSync}=require('esbuild'), {t,setLanguage}=await import('../src/i18n/language.js');
  const {chartedPlaceName}=await import('../src/i18n/world-places.js');
  const {HARBOURS,SeaRegions,chartedLandmarks}=await import('../src/world/geography.js');
  const {polarMouths}=await import('../src/world/polar-passages.js');
  const name='src/voyage/free-sail.js', {code}=transformSync(readFileSync(name,'utf8'),{format:'cjs'});
  const module={exports:{}}, nodes=new Map(), lines=[], landings=[];
  const byId=id=>{if(!nodes.has(id))nodes.set(id,{querySelector:()=>({})});return nodes.get(id);};
  const custom=Object.freeze({id:'cape-lighthouse',name:'自己画的灯岬',x:70,z:90});
  const targets=[
    ...polarMouths.map(place=>{
      const north=place.side>0, degrees=place.id.split('-').at(-1)+'°';
      return [place,(north?'North':'South')+' polar channel '+degrees,(north?'北极':'南极')+'水道 '+degrees];
    }),
    [SeaRegions.places.find(place=>place.id==='south-coral'),'South Coral Sea','南珊瑚海'],
    [HARBOURS.find(place=>place.id==='home'),'Setsail Harbor','起航港'],
    [chartedLandmarks.find(place=>place.id==='charted-arch'),'Moon Gate Arch','月门岩'],
    [custom,custom.name,custom.name]
  ];
  let water=-2,locale='en';
  const survey=readFileSync('src/navigation/chart-survey.js','utf8');
  const nameMethod=survey.match(/^  name\(place\) \{[\s\S]*?^  \},$/m)[0];
  const ChartSurvey=compileFunction('return ({enabled:false,places:{},'+nameMethod+'});',['chartedPlaceName'])(
    place=>chartedPlaceName(place,locale));
  const host={byId,t,voyageSlot:'free',Boat:{heading:Math.PI},OVR:[],
    Chart:{target:custom}, Weather:{}, Islands:{chartDepth:()=>water}, Globe:{clearLeg:()=>true},
    ChartSurvey,
    toast:line=>lines.push(line),VoyageSurvival:{relocate:async spot=>landings.push(spot)}};
  compileFunction(code,['module','require'],{filename:name})(module,()=>host);
  module.exports.initFreeSail();
  try {
    for(const [language,error] of [
      ['en','There’s no water deep enough to stop near here.'],['zh','这附近没有可以停船的深水']
    ]) {
      locale=language;
      setLanguage(language);
      for (const [target,en,zh] of targets) {
        assert.ok(target);
        host.Chart.target=target;
        water=-2; const count=landings.length;
        await byId('chart-teleport').onclick();
        assert.equal(lines.at(-1),error);
        assert.equal(landings.length,count);
        water=-4;
        await byId('chart-teleport').onclick();
        assert.equal(lines.at(-1),language==='en'?'Now near '+en+'.':'已抵达'+zh+'附近');
        assert.deepEqual(landings.at(-1),{x:target.x,z:target.z,heading:Math.PI});
        assert.equal(host.Chart.target,target);
      }
      const [home]=targets.find(([target])=>target.id==='home');
      host.Chart.target=home;
      ChartSurvey.enabled=true; ChartSurvey.places.home=custom.name;
      await byId('chart-teleport').onclick();
      assert.equal(lines.at(-1),language==='en'?'Now near '+custom.name+'.':'已抵达'+custom.name+'附近');
      assert.equal(host.Chart.target,home);
      ChartSurvey.enabled=false;
    }
  } finally {setLanguage('en');}
});

test('the voyage log translates automatic events without rewriting the saved note, photo or chart mark',async()=>{
  const {build}=require('esbuild'), {runInNewContext}=require('node:vm');
  const stub={
    '../fishing/species.js':'export const fishingSpecies=[];',
    '../voyage/aboard.js':'export const UI={locateOnChart(point){globalThis.pin=point;}}, ShoreSalvage={};',
    '../navigation/chart.js':'export const distanceText=()=>{throw Error("Timeline does not render the daily story");};',
    './naturalist.js':'export const Naturalist={};',
    './voyage-log.js':'export const VoyageLog={noteLimit:180,coordinates:(x,z)=>x+","+z};',
    '../storage/ledger.js':'export const Ledger=globalThis.ledger;',
    '../harbour/port-office.js':'export const PortOffice={status:globalThis.status};'
  };
  const script=await build({bundle:true,write:false,format:'iife',stdin:{resolveDir:process.cwd(),contents:
    "import {VoyageJournal} from './src/journal/voyage-journal.js';"+
    "import {setLanguage,t} from './src/i18n/language.js';"+
    "globalThis.book=VoyageJournal;globalThis.language=setLanguage;globalThis.albumEmpty=()=>t('journal','emptyAlbum');"
  },plugins:[{name:'voyage-log-boundaries',setup(plugin){
    plugin.onResolve({filter:/./},args=>Object.hasOwn(stub,args.path) &&
      args.importer.endsWith('/journal/voyage-journal.js') ? {path:args.path,namespace:'menu-fixture'}:undefined);
    plugin.onLoad({filter:/./,namespace:'menu-fixture'},args=>({contents:stub[args.path]}));
  }}]});
  const node=tag=>({tag,children:[],append(...items){this.children.push(...items);},
    replaceChildren(...items){this.children=items;},setAttribute(key,value){this[key]=value;}});
  const make=(id,label,water='公海')=>({id,label,water,clock:'06:17',x:30,z:-47});
  const initial={logbook:{voyages:[{id:'original-voyage',started:Date.UTC(2026,8,4),ship:'White Heron',distance:780,
    note:'旧手记',events:[
      make('departure','启航 · 晴朗'),make('weather:1','海况转为飘雪'),make('weather:2','海况转为小雨'),
      make('port:home:3','驶入起航港水域','云镜海'),make('port:home:4','驶入旧港水域'),
      make('photo:abcdef','拍下港里一盏灯'),make('leg:7','航过 780 米'),
      make('fish:seven','钓得玉筋鱼')
    ]}],days:[]}};
  let stored=JSON.stringify(initial);
  const ledger={state:JSON.parse(stored),async change(change){
    const draft=JSON.parse(stored);
    change(draft);
    stored=JSON.stringify(draft); this.state=JSON.parse(stored);
  }};
  const shell={ledger,status:{textContent:''},document:{createElement:node}};
  runInNewContext(script.outputFiles[0].text,shell);
  const root=node('section');
  const timeline=()=>root.children[2].children[0].children[1];
  const rows=()=>timeline().children.map(item=>item.children[1].textContent);
  const find=text=>{const input=root.children[1]; input.value=text; input.oninput(); return root.children[2].children;};
  const photo={id:'kept-photo',title:'港里一盏灯',water:'公海',x:30,z:-47,ship:'White Heron',clock:'06:17'};
  const postcard=(record=photo,caption='A lamp at the harbor.')=>{
    const lines=[],noop=()=>{};
    const context={fillRect:noop,strokeRect:noop,drawImage:noop,beginPath:noop,moveTo:noop,lineTo:noop,
      stroke:noop,fillText:text=>lines.push(text),measureText:text=>({width:text.length*19})};
    shell.book.drawCard({width:800,height:610,getContext:()=>context},{naturalWidth:640,naturalHeight:360},
      Object.freeze(record),caption);
    return lines;
  };
  shell.language('en'); shell.book.render(root);
  assert.equal(shell.albumEmpty(),'This album is empty.');
  assert.deepEqual(postcard(),['LonelySail · 港里一盏灯','Open sea  ·  30,-47  ·  White Heron  ·  06:17','A lamp at the harbor.']);
  const {recordedShip}=await import('../src/journal/text.js');
  const egret={id:'sloop',name:'白鹭'};
  const fieldPhoto={...photo,title:'鲸息'};
  const defaultImage=JSON.parse(JSON.stringify({...fieldPhoto,...recordedShip(egret)}));
  const renamedImage=JSON.parse(JSON.stringify({...fieldPhoto,...recordedShip(egret,'白鹭')}));
  const nativeWords=postcard(defaultImage,'').filter(Boolean);
  assert.deepEqual(nativeWords,['LonelySail · Whale spout','Open sea  ·  30,-47  ·  Egret  ·  06:17']);
  assert.ok(nativeWords.every(line=>!/\p{Script=Han}/u.test(line)));
  assert.deepEqual(postcard(renamedImage,'').filter(Boolean).slice(-1),['Open sea  ·  30,-47  ·  白鹭  ·  06:17']);
  assert.equal(defaultImage.ship,'白鹭');
  assert.equal(renamedImage.defaultShipId,undefined);
  assert.equal(root.children[0].children[0].textContent,'Voyage log');
  assert.deepEqual(rows().slice(0,5),[
    'Under way · Clear skies · Open sea','Weather changed · Light snow · Open sea',
    'Weather changed · Light rain · Open sea','Entered Setsail Harbor waters · Cloudmirror Sea','Entered 旧港 waters · Open sea'
  ]);
  assert.deepEqual(rows().slice(5),['Recorded 港里一盏灯 · Open sea','Sailed 780 m · Open sea','钓得玉筋鱼 · Open sea']);
  assert.equal(find('setsail harbor')[0].tag,'details');
  assert.equal(find('启航')[0].tag,'details');
  assert.equal(find('陆地')[0].textContent,'No voyages match your search.');
  find('');
  timeline().children[0].children[2].onclick();
  assert.deepEqual({...shell.pin},{id:'log-departure',kind:'sounding',name:'Under way · Clear skies',
    x:30,z:-47,R:8,radius:25,description:'Open sea · 30,-47'});
  assert.equal(stored,JSON.stringify(initial),'reading, searching and marking do not rewrite the save');

  const [, ,note,save]=root.children[2].children[0].children;
  assert.equal(note.value,'旧手记');
  note.value='  A lamp at the harbor.  '; note.oninput(); await save.onclick();
  assert.equal(shell.status.textContent,'Note saved.');
  shell.language('zh'); shell.book.render(root);
  assert.equal(shell.albumEmpty(),'图册里没有照片。');
  assert.deepEqual(postcard(),['孤帆 · 港里一盏灯','公海  ·  30,-47  ·  White Heron  ·  06:17','A lamp at the harbor.']);
  assert.deepEqual(rows().slice(0,4),['启航 · 晴朗 · 公海','海况转为飘雪 · 公海','海况转为小雨 · 公海','驶入起航港水域 · 云镜海']);
  assert.equal(rows()[5],'记下港里一盏灯 · 公海');
  assert.equal(root.children[2].children[0].children[2].value,'A lamp at the harbor.');
  assert.deepEqual(JSON.parse(stored).logbook.voyages[0],{...initial.logbook.voyages[0],note:'A lamp at the harbor.'});
});

test('mail and freight show known receipts in either language without changing saved text', async () => {
  const {contractRecord,contractEntry,contractWord}=await import('../src/i18n/harbour-contracts.js');
  for (const [original,english] of [
    ['禾婆婆','Maud Greer'],['守灯的阿岚','Ruth, the lighthouse keeper'],['阿穗','Tess'],['小满','Pip'],
    ['过路船','Passing boat'],['本船','Your boat']
  ]) {
    assert.equal(contractRecord(original,'zh'),original);
    assert.equal(contractRecord(original,'en'),english);
  }
  for (const [original,english] of [
    ['交邮 · 灯岬家书','Mail delivery · A letter from Beacon Cape'],
    ['外海邮资 · 迟迟未归的邮艇','Offshore postage · The overdue mailboat'],
    ['冰块运费','Freight: ice'],['买进玻璃','Glass purchase']
  ]) {
    assert.equal(contractEntry(original,'en'),english);
    assert.equal(contractEntry(original,'zh'),original);
  }
  // Do not match someone else's note just because it starts like a contract label.
  const other='交邮 · a note in my own words';
  assert.equal(contractEntry(other,'en'),other);
  assert.equal(contractWord('depthAt',{depth:17},'zh'),'记下水深 17 米，返港交测绘簿。');
  assert.equal(contractWord('depthAt',{depth:17},'en'),'Sounding recorded: 17 m. Return the log to port.');
});

test('contract prompts and stories keep the same fields in both languages',async ()=>{
  const [en,zh]=await Promise.all(['en','zh'].map(locale=>import('../src/i18n/harbour-contracts.'+locale+'.js').then(m=>m.default)));
  const fields=value=>[...value.matchAll(/\{(\w+)\}/g)].map(match=>match[1]).sort();
  assert.deepEqual(Object.keys(en).sort(),Object.keys(zh).sort());
  for(const key of Object.keys(zh)) {
    assert.deepEqual(fields(en[key]),fields(zh[key]),key);
    assert.doesNotMatch(en[key],/\p{Script=Han}/u,key);
  }
});

test('real freight transactions localize the first lamp receipt and routine express mail without rewriting the ledger', async () => {
  const {sourceHost,memoryAccount}=require('./first-hour-economy.cjs');
  const prior=Object.fromEntries(['document','dispatchEvent','localStorage'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  try {
    globalThis.document={documentElement:{dataset:{gameLanguage:'en'}}};
    const e=await sourceHost();
    const {Ledger,Freight,AccountSchema,Boat,HARBOURS,FLEET_SPECS,S}=e;
    const harbour=key=>HARBOURS.find(p=>p.id===key);
    const place=key=>{const p=harbour(key);Boat.x=p.x;Boat.z=p.z;};
    e.setLanguage('en');
    Object.assign(Boat,{ship:FLEET_SPECS[0],u:0,v:0});
    e.setUnderway(true);
    for(const [kind,from,to,pay,entry,line] of [
      ['glass','home','cape',120,'引航灯运费与亮灯礼金',
        /^Ruth lights the pilot lamps\. .+ Delivery paid 120 silver, including 72 for lighting the pilot lamps\.$/u],
      ['mail','cape','home',36,'港口运费',
        /^The recipient breaks the seal right there on the quay\. .+ Delivery paid 36 silver$/u]
    ]) {
      // This is the original Ledger, including duplicate rejections. Only the
      // port location in the CPU fixture changes; it is not a sailing trace.
      const initial=AccountSchema.fresh(), flush=memoryAccount(e,initial), initialCoins=initial.coins;
      Object.assign(Freight,{voyage:null,sinceSave:0,saving:false,lostCargoId:null,weighedAccount:null,litAt:-Infinity});
      S.t=S.simT=0;
      place(from);
      await Freight.start(kind);
      const {id,origin,destination,condition}=Ledger.state.freight.cargo;
      assert.deepEqual({origin,destination,condition},{origin:from,destination:to,condition:1});
      assert.equal(Ledger.state.coins,initialCoins);
      await assert.rejects(Freight.start(kind),/no delivery in progress/);
      await assert.rejects(Freight.deliver(id),/receiving port/);
      place(to);
      const text=await Freight.deliver(id);
      await flush();
      assert.match(text,line);
      assert.doesNotMatch(text,/\p{Script=Han}/u);
      assert.equal(Ledger.state.coins,initialCoins+pay);
      assert.equal(Ledger.state.freight.cargo,null);
      assert.equal(Ledger.state.freight.completed,1);
      assert.equal(Ledger.state.freight.lensInstalled,kind==='glass');
      assert.equal(Ledger.state.navigation.berth,to);
      assert.deepEqual(Ledger.state.finance.entries.map(({amount,label})=>[amount,label]),[[pay,entry]]);
      await assert.rejects(Freight.deliver(id),/receiving port/);
      assert.equal(Ledger.state.coins,initialCoins+pay);
      assert.equal(Ledger.state.finance.entries.length,1);
    }
  } finally {
    for(const [key,descriptor] of Object.entries(prior)) {
      if(descriptor) Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  }
});

test('the workshop repair button reports a paid repair once and preserves the original ledger label', async () => {
  const {sourceHost,memoryAccount,workshop}=require('./first-hour-economy.cjs');
  const {contractEntry}=await import('../src/i18n/harbour-contracts.js');
  const previous=Object.fromEntries(['document','dispatchEvent','localStorage'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  try {
    globalThis.document={documentElement:{dataset:{gameLanguage:'en'}}};
    const e=await sourceHost();
    const {Ledger,AccountSchema,Shipyard,Boat,FLEET_SPECS,HARBOURS}=e;
    const place=id=>{const {x,z}=HARBOURS.find(port=>port.id===id);Object.assign(Boat,{x,z});};
    Object.assign(Boat,{ship:FLEET_SPECS[0],u:0,v:0});
    for (const [locale,name,shown] of [
      ['en',null,'Egret · Hull restored to 100%. Paid 14 silver.'],
      ['en','纸船','纸船 · Hull restored to 100%. Paid 14 silver.'],
      ['zh','纸船','白鹭 · 船况修到 100%，付了 14 银币。']
    ]) {
      document.documentElement.dataset.gameLanguage=locale;
      e.setLanguage(locale);place('home');
      const initial=AccountSchema.fresh();
      initial.shipyard.sloop={...Shipyard.standard,condition:40,leakSealed:true,...(name?{name}:{})};
      const flush=memoryAccount(e,initial), repair=await workshop(e,'repair',button=>button);
      assert.equal(repair.disabled,false);
      assert.equal(repair.textContent,locale==='en'?'Repair · 14 silver':'修理 · 14 银币');
      if (locale==='en') {
        place('cape');
        await assert.rejects(repair.onclick(),/port where you got the quote/u);
        assert.equal(Shipyard.fit('sloop').condition,40);
        assert.equal(Ledger.state.finance.entries.length,0);
        place('home');
      }
      assert.equal(await repair.onclick(),shown);
      await flush();
      assert.equal(Ledger.state.coins,initial.coins-14);
      assert.equal(Shipyard.fit('sloop').condition,100);
      assert.equal(Shipyard.fit('sloop').name,name??undefined);
      assert.equal(Shipyard.fit('sloop').leakSealed,false);
      assert.deepEqual(Ledger.state.finance.entries.map(({amount,label})=>[amount,label]),[[-14,'白鹭 · 船况 40%']]);
      const [entry]=Ledger.state.finance.entries;
      assert.equal(contractEntry(entry.label,'en'),'Egret · Hull repair (was 40%)');
      assert.equal(contractEntry(entry.label,'zh'),entry.label);
      assert.equal(contractEntry('纸船的旧账','en'),'纸船的旧账');
      await assert.rejects(repair.onclick(),locale==='en'?/Hull condition has changed/u:/船况刚变了/u);
      assert.equal(Ledger.state.finance.entries.length,1);
    }
  } finally {
    for (const [key,descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  }
});

test('the actual salvager pays the same price and preserves the stored wreck and optional player name',async()=>{
  const {sourceHost,memoryAccount}=require('./first-hour-economy.cjs');
  const {contractEntry}=await import('../src/i18n/harbour-contracts.js');
  const previous=Object.fromEntries(['document','dispatchEvent','localStorage'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const node=tag=>({tag,dataset:{},children:[],attrs:{},append(...children){this.children.push(...children);},
    setAttribute(name,value){this.attrs[name]=value;}});
  try {
    globalThis.document={documentElement:{dataset:{gameLanguage:'en'}},createElement:node};
    const e=await sourceHost();
    const {Ledger,AccountSchema,Shipyard,Boat,FLEET_SPECS,HARBOURS}=e, port=HARBOURS[0];
    const ship=FLEET_SPECS.find(v=>v.id==='corsair'), copy=e.boatyardInsurance.salvage;
    Object.assign(Boat,{ship:FLEET_SPECS[0],x:port.x,z:port.z,u:0,v:0});
    const fixture=(coins,name)=>{
      const account=AccountSchema.fresh();
      account.coins=coins;
      const record={id:'salvage-21',ship:ship.id,name:name||ship.name,fit:{...Shipyard.standard,helm:2,wardrobe:['indigo'],dye:'indigo',...(name?{name}:{})},
        valuation:{total:700,hull:600,fittings:72,dyes:28},fee:210,scrap:70,x:199,z:48000,reason:'横浪拍上船舷 · 船身倾覆'};
      account.fleet.salvage[ship.id]=record;
      return {account,record,flush:memoryAccount(e,account)};
    };
    const readCard=account=>{
      const list=node('cards');
      assert.equal(Shipyard.renderSalvageEntries(list,account,port,'yard',copy),1);
      const [[head,details,cause,actions]]=list.children.map(card=>card.children);
      return {title:head.children[0].textContent,fee:head.children[1].textContent,detail:details.textContent,
        cause:cause.textContent,raise:actions.children[0],actions:actions.children};
    };
    for (const [locale,title,action,receipt] of [
      ['en','Yeya · Awaiting salvage','Pay 210 silver to recover the boat',
        'Yeya is back in port at 25% hull condition, with upgrades and sailcloth intact. Paid 210 silver.'],
      ['zh','夜鸦 · 待打捞','付 210 打捞回港','夜鸦 已拖回港口，船况 25%，改装与帆柜均完好。付打捞费 210 银币。']
    ]) {
      document.documentElement.dataset.gameLanguage=locale;
      e.setLanguage(locale);
      const {account,record,flush}=fixture(400);
      const {raise,...card}=readCard(account);
      assert.equal(card.title,title);
      assert.equal(card.fee,locale==='en'?'30% salvage fee · 210 silver':'30% 打捞费 · 210 银币');
      assert.match(card.detail,locale==='en'?/700 silver.*sailcloth 28.*25%/u:/700.*帆布 28.*25%/u);
      assert.match(card.cause,locale==='en'?/broadside · The boat capsized.*70 silver/u:/横浪拍上船舷 · 船身倾覆.*70 银币/u);
      assert.equal(raise.textContent,action);
      assert.equal(raise.disabled,false);
      assert.equal(await raise.onclick(),receipt);
      await flush();
      assert.equal(Ledger.state.coins,190);
      assert.equal(Ledger.state.fleet.owned[ship.id],true);
      assert.equal(Ledger.state.fleet.salvage[ship.id],undefined);
      assert.equal(Ledger.state.shipyard[ship.id].condition,25);
      assert.equal(Ledger.state.shipyard[ship.id].helm,record.fit.helm);
      assert.deepEqual(Ledger.state.shipyard[ship.id].wardrobe,record.fit.wardrobe);
      assert.deepEqual(Ledger.state.finance.entries.map(({amount,label})=>[amount,label]),[[-210,'打捞沉船 · 夜鸦']]);
      await assert.rejects(raise.onclick(),locale==='en'?/salvage record has changed/u:/打捞记录刚变过/u);
      assert.equal(Ledger.state.finance.entries.length,1);
    }
    document.documentElement.dataset.gameLanguage='en';
    e.setLanguage('en');
    {
      // The skipper deliberately picked the Chinese name of this same hull.
      const {account,record,flush}=fixture(200,'夜鸦');
      const card=readCard(account);
      assert.equal(card.title,'夜鸦 · Awaiting salvage');
      assert.equal(card.raise.disabled,true);
      assert.equal(card.actions[1].dataset.salvageAction,'loan');
      const quote=e.Treasury.quote(account,10);
      assert.equal(card.actions[1].textContent,'Salvage loan · Borrow 10 silver ('+quote.fee+' fee)');
      const receipt=await copy.complete(()=>Shipyard.raiseSalvage(port.id,ship.id,true,record.fee,record.id));
      await flush();
      assert.match(receipt,/^夜鸦 is back in port.*Paid 210 silver \(including a 10-silver salvage loan/u);
      assert.equal(Ledger.state.coins,0);
      assert.equal(Ledger.state.finance.debt,quote.total);
      assert.equal(Ledger.state.shipyard[ship.id].name,'夜鸦');
    }
    {
      const {record,flush}=fixture(200,'手写船名');
      const receipt=await copy.complete(()=>Shipyard.forfeitSalvage(port.id,ship.id,record.id),'drop');
      await flush();
      assert.equal(receipt,'Gave up 手写船名 and collected 70 silver. The wreck is marked on the chart.');
      assert.equal(Ledger.state.coins,270);
      assert.deepEqual(Ledger.state.navigation.wrecks,[{id:record.id,ship:ship.id,name:record.name,reason:record.reason,
        x:record.x,z:record.z,turn:0,totalValue:700}]);
      assert.deepEqual(Ledger.state.finance.entries.map(({amount,label})=>[amount,label]),[[70,'沉船残值折现 · 手写船名']]);
      assert.equal(contractEntry(Ledger.state.finance.entries[0].label,'en'),'Wreck value paid out · 手写船名');
      assert.equal(contractEntry(Ledger.state.finance.entries[0].label,'zh'),'沉船残值折现 · 手写船名');
      assert.equal(contractEntry('优待购入夜鸦','en'),'Bought with a voucher · Yeya');
      assert.equal(contractEntry('纸上写着优待购入夜鸦','en'),'纸上写着优待购入夜鸦');
    }
  } finally {
    for (const [key,descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  }
});

test('fish hold quotes use catalogue names without changing lots, prices or sale guards', async () => {
  const {sourceHost,memoryAccount}=require('./first-hour-economy.cjs');
  const previous=Object.fromEntries(['document','dispatchEvent','localStorage'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const node=tag=>{
    const row=()=>node('tr'), cell=()=>node('td'), section=()=>({insertRow:row});
    return {tag,children:[],dataset:{},classList:{add(){}},setAttribute(){},
      append(...children){this.children.push(...children);},
      querySelector(selector){return this.children.find(item=>item?.className==='port-copy' && selector==='.port-copy');},
      createTHead:section,createTBody:section,insertCell:cell};
  };
  const nodes=el=>[el,...el.children.filter(item=>item?.children).flatMap(nodes)];
  try {
    globalThis.document={documentElement:{dataset:{gameLanguage:'en'}},createElement:node};
    const e=await sourceHost();
    const {Ledger,AccountSchema,FishMarket,Boat,FLEET_SPECS,HARBOURS}=e;
    const place=id=>{const {x,z}=HARBOURS.find(port=>port.id===id);Object.assign(Boat,{x,z});};
    Object.assign(Boat,{ship:FLEET_SPECS[0],u:0,v:0});
    place('home');
    const initial=AccountSchema.fresh();
    initial.fishMarket.hold={sardine:{count:2,value:12,kg:.4},scad:{count:2,value:16,kg:.8},'old-specimen':{count:1,value:5,kg:.13}};
    const flush=memoryAccount(e,initial), offered=FishMarket.bid(initial,'home','coast',initial.fishMarket.hold.sardine);
    assert.equal(offered,12);
    const observedNames=[];
    let sell;
    for(const locale of ['zh','en']) {
      document.documentElement.dataset.gameLanguage=locale;e.setLanguage(locale);
      const root=node('root');FishMarket.render(root,'fishhold');
      const rendered=nodes(root);
      observedNames.push(rendered.filter(el=>el.tag==='strong').slice(0,3).map(el=>el.textContent));
      sell=rendered.find(el=>el.id==='market-sell-sardine');
      assert.equal(sell.disabled,false);
      assert.equal(sell.textContent,locale==='zh'?'卖出 · 12 银币':'Sell · 12 silver');
      assert.deepEqual(Ledger.state.fishMarket.hold,initial.fishMarket.hold);
    }
    assert.deepEqual(observedNames,[
      ['沙丁鱼 ×2 · 近岸鱼','竹荚鱼 ×2 · 近岸鱼','未登记的鱼 ×1 · 外海鱼'],
      ['Sardine ×2 · inshore fish','Japanese jack mackerel ×2 · inshore fish','Unlisted fish ×1 · offshore fish']
    ]);
    place('cape');
    await assert.rejects(sell.onclick(),/港|port/iu);
    assert.equal(Ledger.state.finance.entries.length,0);
    place('home');
    assert.match(await sell.onclick(),/^The fishmonger paid 12 silver\./u);
    await flush();
    assert.equal(Ledger.state.coins,initial.coins+12);
    assert.deepEqual(Ledger.state.finance.entries.map(({amount,label})=>[amount,label]),[[12,'鱼市卖鱼']]);
    assert.deepEqual(Ledger.state.fishMarket.hold,{'scad':initial.fishMarket.hold.scad,'old-specimen':initial.fishMarket.hold['old-specimen']});
    await assert.rejects(sell.onclick(),/catch or its price has changed/u);
    assert.equal(Ledger.state.finance.entries.length,1);
  } finally {
    for (const [key,descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  }
});

test('the masthead translates known ports and default hulls without changing a saved name',async()=>{
  const {sourceHost,memoryAccount}=require('./first-hour-economy.cjs');
  const {setLanguage,t}=await import('../src/i18n/language.js');
  const {showMastheadLocation,showMastheadVessel}=await import('../src/ui/masthead.js');
  const {SeaRegions}=await import('../src/world/geography.js');
  const prior=Object.fromEntries(['document','dispatchEvent','localStorage','navigator','window'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const {readFileSync}=require('node:fs');
  const fleet=readFileSync('src/views/fleet.html','utf8');
  const attributes={'aria-label':fleet.match(/id="fleet-seamanship"[^>]*aria-label="([^"]+)"/u)[1]};
  const seamanship={setAttribute:(key,value)=>{attributes[key]=value;}};
  const location={},vessel={},nodes={'deck-location':location,'deck-vessel':vessel,'fleet-seamanship':seamanship};
  const element=()=>({dataset:{},children:[],options:[],firstChild:{},labels:[{querySelector:()=>({})}],
    querySelector:element,querySelectorAll:()=>[],getAttribute:()=>null,setAttribute(){}});
  const shown=()=>[location.textContent,vessel.textContent];
  try {
    // A real settings change with no animation or simulation callback. The test only supplies browser I/O.
    globalThis.document={documentElement:{dataset:{}},querySelectorAll:()=>[],getElementById:id=>(nodes[id]??=element())};
    globalThis.window={LoneSailCover:{bootQuery:new URLSearchParams('voyage=free'),
      applyStartupLanguage:locale=>{document.documentElement.dataset.gameLanguage=locale;}}};
    Object.defineProperty(globalThis,'navigator',{value:{language:'en-US'},configurable:true});
    const {initializeLanguageSettings}=await import('../src/i18n/player-settings.js');
    const {modalPaused}=await import('../src/ui/voyage-pause.js');
    const e=await sourceHost(),{Ledger,AccountSchema,Shipyard,Boat,FLEET_SPECS,HARBOURS,harbourAt}=e;
    const home=HARBOURS.find(port=>port.id==='home'),egret=FLEET_SPECS.find(ship=>ship.id==='sloop');
    const evernight=FLEET_SPECS.find(ship=>ship.id==='black-pearl'),yeya=FLEET_SPECS.find(ship=>ship.id==='corsair');
    Object.assign(Boat,{ship:egret,x:home.x,z:home.z});
    const flush=memoryAccount(e,AccountSchema.fresh());
    const accountStorage=globalThis.localStorage, preference='lone-sail.language';
    let savedLanguage=null;
    globalThis.localStorage={getItem:key=>key===preference?savedLanguage:accountStorage.getItem(key),
      setItem(key,value){if(key===preference) savedLanguage=value; else accountStorage.setItem(key,value);}};
    initializeLanguageSettings();
    const choose=language=>{
      document.getElementById('help').open=true;
      assert.equal(modalPaused(null),true);
      const selector=nodes['game-language'];selector.value=language;selector.onchange();
      document.getElementById('help').open=false;
    };
    const read=()=>{
      showMastheadLocation(harbourAt());
      showMastheadVessel(Boat.ship,Shipyard.fit(Boat.ship.id).name);
      return shown();
    };
    assert.deepEqual(read(),['Setsail Harbor','Egret']);
    assert.equal(attributes['aria-label'],'Voyage progress');
    assert.equal(seamanship.lang,'en');
    choose('zh');
    assert.deepEqual(shown(),['起航港','白鹭'],'relabels the same place and boat before any voyage frame');
    assert.equal(attributes['aria-label'],'三线海历');
    assert.equal(seamanship.lang,'zh-Hans');
    choose('en'); assert.deepEqual(shown(),['Setsail Harbor','Egret']);
    assert.equal(attributes['aria-label'],'Voyage progress');
    assert.equal(Shipyard.displayName(egret),'白鹭','untranslated name still used by saved records');
    showMastheadVessel(evernight); assert.equal(vessel.textContent,'Evernight');
    showMastheadVessel(yeya); assert.equal(vessel.textContent,'Yeya');
    choose('zh'); assert.equal(vessel.textContent,'夜鸦');
    choose('en'); assert.equal(vessel.textContent,'Yeya');
    showMastheadVessel({...egret,name:'序章里的小船'}); assert.equal(vessel.textContent,'序章里的小船');
    showMastheadLocation(HARBOURS.find(port=>port.id==='cape')); assert.equal(location.textContent,'Beacon Cape');
    showMastheadLocation(SeaRegions.places.find(region=>region.id==='star-tide')); assert.equal(location.textContent,'Startide Sea');
    showMastheadLocation({...home,name:'我的旧泊位'}); assert.equal(location.textContent,'我的旧泊位');
    showMastheadLocation(null); assert.equal(location.textContent,'Open sea');
    // Even a custom name identical to the catalog's Chinese name belongs to the player.
    await Shipyard.personalize(egret,{name:egret.name}); await flush();
    assert.deepEqual(read(),['Setsail Harbor','白鹭']);
    await Shipyard.personalize(egret,{name:'礁外来信'}); await flush();
    const actual=JSON.stringify(Ledger.state);
    assert.deepEqual(read(),['Setsail Harbor','礁外来信']);
    choose('zh'); assert.deepEqual(shown(),['起航港','礁外来信']);
    assert.equal(savedLanguage,'zh');
    Ledger.state=AccountSchema.readAccount(JSON.parse(actual));
    initializeLanguageSettings();
    assert.deepEqual(read(),['起航港','礁外来信']);
    assert.equal(JSON.stringify(Ledger.state),actual);
    assert.equal(Ledger.state.shipyard.sloop.name,'礁外来信');
    assert.equal(Ledger.state.navigation.berth,home.id);
    assert.match(t('settings','telemetryNote'),/「Perf」/u);
    showMastheadLocation(null); assert.equal(location.textContent,'公海');
    showMastheadVessel(egret); assert.equal(vessel.textContent,'白鹭');
  } finally {
    setLanguage('en');
    for(const [key,descriptor] of Object.entries(prior)) {
      if(descriptor) Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  }
});

test('harbor receipts localize known old labels only; player names and text are not rewritten',async()=>{
  const [{contractEntry},{restaurantDishName},{portVesselName},{pilotLampWord}]=await Promise.all([
    import('../src/i18n/harbour-contracts.js'),import('../src/i18n/fish-sales.js'),
    import('../src/i18n/boatyard-card.js'),import('../src/i18n/pilot-lamps.js')
  ]);
  for (const [original,expected] of [
    ['借入船贷 · 票费 4 计入欠款','Loan received · Fee 4 added to debt'],
    ['主动归还船贷','Loan repayment'],
    ['合伙到期 · 含分红 42','Partnership settled · Dividends 42'],
    ['认购沿岸小份','Investment: Coastal share'],
    ['打捞急救贷 · 白鹭$&（票费 4）','Emergency salvage loan · 白鹭$& (fee 4)'],
    ['饭馆 · 沙丁鱼鲜汤','Restaurant · Sardine soup'],
    ['鱼市卖鱼','Fish market sale'],
    ['购买补给 · 堵漏修补包','Bought supplies · Leak repair kit'],
    ['购入海燕远投竿','Bought Petrel surf rod'],
    ['外海测候 · 风口测候区','Offshore survey · Strait Gap survey area'],
    ['出售打捞物 · 缠着蓝线的木绕筒','Sold recovered item · Wooden spool with blue twine'],
    ['港务 · 船东自己的备注','港务 · 船东自己的备注']
  ]) {
    assert.equal(contractEntry(original,'en'),expected);
    assert.equal(contractEntry(original,'zh'),original);
  }
  assert.equal(restaurantDishName('从海上带来的晚饭','en'),'从海上带来的晚饭');
  assert.equal(portVesselName({id:'sloop',name:'白鹭'},'白鹭','en'),'白鹭');
  assert.equal(portVesselName({id:'sloop',name:'白鹭'},null,'en'),'Egret');
  assert.equal(portVesselName({id:'sloop',name:'白鹭'},null,'zh'),'白鹭');
  assert.equal(pilotLampWord('letterSignature',undefined,'en'),'Ruth, Beacon Cape pier');
  assert.equal(pilotLampWord('letterSignature',undefined,'zh'),'灯岬栈桥　阿岚');
});

test('original Treasury and restaurant transactions give bilingual receipts without rewriting their accounts',async()=>{
  const {sourceHost,memoryAccount}=require('./first-hour-economy.cjs');
  const previous=Object.fromEntries(['document','dispatchEvent','localStorage'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  try {
    globalThis.document={documentElement:{dataset:{gameLanguage:'en'}}};
    const e=await sourceHost();
    const {Ledger,AccountSchema,Treasury,FishMarket,Boat,FLEET_SPECS,HARBOURS}=e;
    const {x,z}=HARBOURS.find(port=>port.id==='home');
    Object.assign(Boat,{ship:FLEET_SPECS[0],x,z,u:0,v:0});
    for (const lang of ['en','zh']) {
      document.documentElement.dataset.gameLanguage=lang; e.setLanguage(lang);
      const initial=AccountSchema.fresh();
      initial.fishMarket.hold={sardine:{count:2,value:12,kg:.4}};
      const flush=memoryAccount(e,initial);
      assert.equal(await Treasury.borrow('home',40),lang==='en'?'Received 40 silver. Total due with the fee: 44 silver.':'已收到 40 银币，含票费共需归还 44 银币。');
      assert.deepEqual([Ledger.state.coins,Ledger.state.finance.debt],[160,44]);
      const borrowed=structuredClone(Ledger.state.finance);
      await assert.rejects(Treasury.borrow('home',40),{message:lang==='en'?
        'Pay off this loan before taking another.':'先还清这笔船贷，再开新借据。'});
      assert.deepEqual(Ledger.state.finance,borrowed);
      assert.equal(Ledger.state.coins,160);
      assert.equal(await Treasury.repay('home',44),lang==='en'?'Loan paid off.':'船贷已结清。');
      assert.deepEqual([Ledger.state.coins,Ledger.state.finance.debt],[116,0]);
      const soup=FishMarket.menu[0], quote=FishMarket.terms(Ledger.state,'home',soup);
      await FishMarket.accept(soup,'home',quote);
      const order=Ledger.state.fishMarket.order;
      const fish=FishMarket.ingredients(soup,Ledger.state.fishMarket.hold);
      assert.equal(order.place,'起航港');
      const paid=await FishMarket.finish(order.ticket,true,fish);
      assert.match(paid,lang==='en'?/^The cook serves Sardine soup.+19 silver\.$/u:/^沙丁鱼鲜汤端上桌了。掌勺付了 19 银币。$/u);
      assert.deepEqual([Ledger.state.coins,Ledger.state.finance.turn,Ledger.state.fishMarket.hold.sardine.count],[135,0,1]);
      assert.deepEqual(Ledger.state.finance.entries.map(({amount,label})=>[amount,label]),[
        [19,'饭馆 · 沙丁鱼鲜汤'],[-44,'主动归还船贷'],[40,'借入船贷 · 票费 4 计入欠款']
      ]);
      assert.equal(Ledger.state.fishMarket.lastDish.home,'沙丁鱼鲜汤');
      await assert.rejects(FishMarket.finish(order.ticket,true,fish));
      await flush();
    }
  } finally {
    for (const [key,descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor); else delete globalThis[key];
    }
  }
});

test('harbor language audit sees Canvas text, accessibility fields and exposed temporary names',()=>{
  const {installCanvasAudit,languageFindings}=require('./harbour-language.cjs');
  const vm=require('node:vm');
  const context={
    window:{}, CanvasRenderingContext2D:class{
      constructor(inScope){
        this.canvas={id:'mail-plot',closest:()=>inScope,getClientRects:()=>[1]};
      }
      fillText(text){return text.length;}
      strokeText(text){return text.length;}
    }
  };
  vm.runInNewContext('('+installCanvasAudit.toString()+')()',context);
  const {window:{harborReadout},CanvasRenderingContext2D:Canvas}=context;
  harborReadout.watch('#port-office');
  const inside=new Canvas(true), outside=new Canvas(false);
  assert.equal(inside.fillText('风口'),2);
  inside.strokeText('North'); inside.strokeText('North'); outside.fillText('岸上');
  const record={dom:[{text:'Fish Market'}],attr:[{text:'缆绳'},{text:'A buoy (working name)'}],canvas:harborReadout.read()};
  assert.deepEqual(languageFindings(record,'en').map(row=>row.kind+':'+row.text).sort(),['attribute:A buoy (working name)','attribute:缆绳','canvas:风口']);
  assert.deepEqual(languageFindings(record,'zh').map(row=>row.text),['A buoy (working name)']);
  harborReadout.watch('#galley');
  assert.equal(harborReadout.read().length,0);
});

test('postcard audit only reports native text on the same detached canvas passed to toBlob',()=>{
  const {installCanvasAudit}=require('./harbour-language.cjs');
  const vm=require('node:vm');
  class Canvas {
    constructor(isConnected=false){Object.assign(this,{isConnected,width:960,height:610});}
    toBlob(callback,type='image/png'){callback(type);}
  }
  class Context {
    constructor(canvas){this.canvas=canvas;}
    fillText(text){return text.length;}
    strokeText(text){return text.length;}
  }
  const window={HTMLCanvasElement:Canvas};
  vm.runInNewContext('('+installCanvasAudit.toString()+')()', {window,CanvasRenderingContext2D:Context});
  const audit=window.harborReadout;
  audit.watchExport();
  const card=new Canvas(), unrelated=new Canvas(), visible=new Canvas(true);
  new Context(visible).fillText('DOM canvas',32,48);
  new Context(unrelated).fillText('An unsaved drawing',32,48);
  assert.equal(new Context(card).fillText('Setsail Harbor',32,48),14);
  new Context(card).fillText('LonelySail · Chart postcard',32,74);
  let type;
  card.toBlob(value=>{type=value;},'image/png');
  const result=audit.readExport();
  assert.equal(type,'image/png');
  assert.deepEqual(JSON.parse(JSON.stringify(result)),[{width:960,height:610,type:'image/png',text:[
    {method:'fillText',text:'Setsail Harbor',x:32,y:48},
    {method:'fillText',text:'LonelySail · Chart postcard',x:32,y:74}
  ]}]);
  audit.watchExport();
  unrelated.toBlob(()=>{});
  assert.equal(audit.readExport().length,0,'A previous draw does not satisfy a new PNG');
});

test('the harbor audit rejects a nav-only desk and the wrong localized body',async()=>{
  const {checkContent}=require('./harbour-language.cjs');
  const witnesses=[['.offshore-post h3','Sea post · The overdue mailboat','外海邮报 · 迟迟未归的邮艇']];
  const getContent=(innerText,body)=>({
    waitFor:async()=>{},
    innerText:async()=>innerText,
    locator:selector=>({
      waitFor:async({state})=>{
        if (!body[selector] || state!=='visible') throw Error('missing visible '+selector);
      },
      innerText:async()=>body[selector]
    })
  });
  const check=(language,content)=>checkContent(content,witnesses,language,'mail');
  await assert.rejects(check('en',getContent('',{})),/empty content/u);
  await assert.rejects(check('en',getContent('Sea Post · tabs only',{})),/missing visible/u);
  await assert.rejects(check('en',getContent('外海邮报', {'.offshore-post h3':witnesses[0][2]})),/mail \.offshore-post/u);
  for (const [i,language] of ['en','zh'].entries()) {
    const text=witnesses[0][i+1];
    assert.deepEqual(await check(language,getContent(text,{'.offshore-post h3':text})),
      [{selector:'.offshore-post h3',text}]);
  }
});

test('the harbor audit finds cropped native select text and nested pane overflow independently',async()=>{
  const {captureHarbour}=require('./harbour-language.cjs');
  const vm=require('node:vm');
  const select={tagName:'SELECT',id:'trade-size',dataset:{},clientWidth:96,scrollWidth:96,
    options:[{textContent:'A small lot'}],selectedOptions:[{text:'A small lot'}],
    getClientRects:()=>[1],getAttribute:()=>null,matches:selector=>selector.includes('select'),closest:()=>null};
  const root={...select,tagName:'DIALOG',id:'port-office',clientWidth:200,scrollWidth:200,
    querySelectorAll:()=>[select],matches:()=>false};
  const measure={measureText:text=>({width:text.length*6})};
  const record=await vm.runInNewContext('('+captureHarbour.toString()+')("#port-office")',{
    window:{},innerWidth:390,NodeFilter:{SHOW_TEXT:4},
    getComputedStyle:()=>({visibility:'visible',fontWeight:'600',fontSize:'13px',fontFamily:'sans',
      paddingLeft:'8px',paddingRight:'8px',appearance:'auto'}),
    document:{fonts:{ready:Promise.resolve()},querySelector:()=>root,getElementById:()=>({clientWidth:120,scrollWidth:130}),
      createTreeWalker:()=>({nextNode:()=>null}),documentElement:{scrollWidth:390},createElement:()=>({getContext:()=>measure})}
  });
  assert.equal(record.overflow.panel,0);
  assert.equal(record.overflow.office,10);
  assert.equal(record.clipped.join(','),'select#trade-size');
  assert.equal(record.selects[0].room,54);
  assert.equal(record.selects[0].size,66);
  assert.equal(record.canvas.length,0);
});

test('the narrow chart hit audit rejects another row and a clipped label, but accepts the real target',()=>{
  const {compileFunction}=require('node:vm');
  const {directoryPointer}=require('./world-chart-language.cjs');
  const bounds=(left,top,right,bottom)=>({getBoundingClientRect:()=>({toJSON:()=>({left,top,right,bottom})})});
  const aside={...bounds(18,444,374,741),scrollTop:6}, list={...bounds(25,484,365,570),scrollTop:312,scrollHeight:740,clientHeight:86};
  const target={...bounds(198,501,365,559),dataset:{place:'south-polar-drift'},clientWidth:167,scrollWidth:171};
  const label={...bounds(238,514,352,552),closest:()=>target,tagName:'SPAN'};
  const pineRow={...bounds(202,535,365,581),dataset:{place:'pine-camp'},clientWidth:163,scrollWidth:163};
  const pine={...bounds(236,524,356,570),closest:()=>pineRow,tagName:'SPAN'};
  Object.assign(target,{closest:selector=>selector==='#places'?list:aside,querySelector:()=>label,contains:node=>node===label});
  Object.assign(list,{contains:node=>node===label || node===pine || node===list});
  let hovered=pine;
  const document={elementFromPoint:(x,y)=>x===194&&y===527?list : hovered};
  const observe=compileFunction('return ('+directoryPointer.toString()+')(row);',['document','innerWidth','innerHeight','row']);
  const blocked=observe(document,390,844,target);
  assert.equal(blocked.clear,false);
  assert.equal(blocked.blocker.id,'pine-camp');
  assert.deepEqual(blocked.blocker.rect,{left:236,top:524,right:356,bottom:570});
  assert.equal(blocked.scrollTop,312);
  assert.equal(blocked.overflow,4);
  assert.deepEqual(blocked.wheel,{x:194,y:527});
  hovered=label;
  assert.equal(observe(document,390,844,target).clear,true);
  Object.assign(label,bounds(238,560,352,605));
  const clipped=observe(document,390,844,target);
  assert.equal(clipped.inside,false);
  assert.equal(clipped.clear,false);
});

test('static page translations retain child controls and keep the English language picker free of Han',async()=>{
  const {applyPageText}=await import('../src/i18n/page.js');
  const {languageName,setLanguage}=await import('../src/i18n/language.js');
  const text={nodeType:3,nodeValue:' Fish guide '}, shortcut={nodeType:1,value:'P'};
  const label={dataset:{pageCopy:'fishGuideShort',pageAria:'openFishGuide'},childNodes:[shortcut,text],
    setAttribute(key,value){this[key]=value;}};
  const root={querySelectorAll:()=>[label]};
  try {
    setLanguage('en');
    applyPageText(root,'en');
    assert.deepEqual([label.lang,text.nodeValue,label['aria-label'],languageName('zh')],['en',' Fish guide ','Open fish guide','Simplified Chinese']);
    setLanguage('zh');
    applyPageText(root,'zh-Hans');
    assert.deepEqual([label.lang,text.nodeValue,label['aria-label'],languageName('zh')],['zh-Hans',' 图鉴 ','翻开鱼类图鉴','简体中文']);
    assert.deepEqual(label.childNodes,[shortcut,text]);
  } finally {setLanguage('en');}
});

test('the coastal audit waits for a larger paper after closing the index with the selected home berth',async()=>{
  const {readFileSync}=require('node:fs'), {compileFunction}=require('node:vm');
  const {openFullCoastalSheet}=require('./world-chart-language.cjs');
  const source=readFileSync('src/navigation/chart.js','utf8');
  const method=source.slice(source.indexOf('  showIndex(visible) {'),source.indexOf('  setDirectory(waters) {'));
  for(const compact of [true,false]){
    const trace=[], preset=compact?{width:374,height:492}:{width:962,height:688};
    const grown=compact?{width:374,height:713}:{width:1246,height:688};
    const attrs={'aria-expanded':'true'}, aside={hidden:false};
    const idx={setAttribute:(key,val)=>{attrs[key]=val;}};
    const lookup=id=>id==='chart-aside'?aside:idx;
    const live=compileFunction('return ({'+method+'});',['byId'])(lookup);
    const berth={getAttribute:async key=>key==='aria-pressed'?'true':null};
    const items={
      '#chart-index':{getAttribute:async key=>attrs[key],click:async()=>{trace.push('close');live.showIndex(aside.hidden);}},
      '#chart-aside':{waitFor:async ({state})=>assert.ok(state==='hidden' && aside.hidden)},
      '#plot-wrap':{getAttribute:async ()=>'local'},
      '#chart-local':{getAttribute:async ()=>'true'},
      '#chart-plot':{boundingBox:async ()=>aside.hidden?grown:preset}
    };
    const chart={locator:selector=>items[selector]};
    const page={waitForFunction:async (predicate,oldSize)=>{
      assert.deepEqual(oldSize,preset);
      const run=val=>compileFunction('return ('+predicate.toString()+')(before);',['document','before'])({
        getElementById:id=>{assert.equal(id,'chart-plot');return {getBoundingClientRect:()=>val};}
      },oldSize);
      assert.equal(run(preset),false,'Do not count the original small paper');
      assert.equal(run(grown),true);
      trace.push('resize');
    }};
    const watch=async scope=>{
      assert.equal(aside.hidden,true,'Do not observe the restricted paper with the index open');
      assert.match(scope,/button\[data-place=home\]\[aria-pressed=true\].*\[data-view=local\]/u);
      trace.push('watch');
    };
    await assert.rejects(watch('old early watch'),/index open/);
    await openFullCoastalSheet(page,chart,berth,watch);
    assert.deepEqual(trace,['close','resize','watch']);
    assert.equal(await berth.getAttribute('aria-pressed'),'true');
  }
});

test('the strict boatyard smoke uses the existing heading, five catalogued names and length in both locales',async()=>{
  const {readFileSync}=require('node:fs'),{main,boatyardWitnesses}=require('./world-chart-language.cjs');
  const {FLEET_SPECS}=await import('../src/vessels/fleet-catalog.js');
  const {portVesselName,boatyardText}=await import('../src/i18n/boatyard-card.js');
  const [en,zh]=await Promise.all(['en','zh'].map(language=>import('../src/i18n/settings.'+language+'.js')));
  assert.match(readFileSync('src/i18n/player-settings.js','utf8'),/\['fleet-title','boatyardTitle'\]/u);
  const [title,...values]=boatyardWitnesses,[length]=values.splice(-1);
  assert.deepEqual(title,['#fleet-title',en.default.boatyardTitle,zh.default.boatyardTitle]);
  assert.deepEqual(values.map(([selector])=>selector.match(/data-ship="([^"]+)"/u)[1]).sort(),FLEET_SPECS.map(ship=>ship.id).sort());
  for(const [selector,english,chinese] of values) {
    const id=selector.match(/data-ship="([^"]+)"/u)[1],ship=FLEET_SPECS.find(candidate=>candidate.id===id);
    assert.deepEqual([portVesselName(ship,undefined,'en'),portVesselName(ship,undefined,'zh')],[english,chinese]);
  }
  assert.equal(length[0],'.fleet-ship[data-ship=sloop] [data-fleet-stat=length]');
  const value=FLEET_SPECS.find(ship=>ship.id==='sloop').length;
  assert.match(boatyardText('length',{value},'en'),length[1]);
  assert.match(boatyardText('length',{value},'zh'),length[2]);
  // Reject two narrowing modes together rather than silently giving one priority.
  await assert.rejects(main(undefined,{remaining:true,zhBoatyard:true}),/Choose either --remaining or --zh-boatyard/u);
});

test('the real galley paint keeps drawing and updates both heat readouts in either language',async()=>{
  const {readFileSync}=require('node:fs'), path=require('node:path');
  const src=readFileSync(path.join(__dirname,'../src/harbour/galley.js'),'utf8');
  const methods=src.slice(src.indexOf('  skin(value) {'),src.indexOf('  outcome(r) {'));
  const [{serviceWord},{clamp}]=await Promise.all([import('../src/i18n/harbour-services.js'),import('../src/core/math.js')]);
  const sizes=[];
  const noop=()=>{};
  const ctx=new Proxy({clearRect:(_,__,width,height)=>sizes.push([width,height]),createLinearGradient:()=>({addColorStop:noop})},{
    get:(target,key)=>target[key]??noop
  });
  for (const [language,hot,embers,skin] of [
    ['en','Move to embers','Move over hot coals',/^Underside: golden\. Top: dark brown\./u],
    ['zh','移到余烬','移回炭心',/^贴网一面金黄，朝上一面深褐。/u]
  ]) {
    const stove={dataset:{}}, zone={}, readout={};
    const canvas={width:320,height:120,getContext:()=>ctx};
    const nodes={'grilling-fish':canvas,hearth:stove,'galley-zone':zone,'galley-sign':readout};
    // Execute both actual production methods and keep the drawing-size and
    // language paths active, with a canvas stand-in rather than a GPU.
    const galley=Function('byId','w','clamp','return ({'+methods+'});')(
      id=>nodes[id],(key,values)=>serviceWord(key,values,language),clamp);
    galley.round={phase:'cooking',faces:[1,1.2],side:0,core:1,hot:true};
    galley.paint();
    assert.equal(stove.dataset.zone,'hot');
    assert.equal(zone.textContent,hot);
    assert.match(readout.textContent,skin);
    galley.round.hot=false;
    galley.paint();
    assert.equal(stove.dataset.zone,'embers');
    assert.equal(zone.textContent,embers);
  }
  assert.deepEqual(sizes,Array.from({length:4},()=>[320,120]));
});

test('a changed berth keeps one technical rejection and gives the player the current language',async()=>{
  const {readFileSync}=require('node:fs'), path=require('node:path');
  const {t,setLanguage}=await import('../src/i18n/language.js');
  const source=readFileSync(path.join(__dirname,'../src/harbour/port-office.js'),'utf8');
  // Exercise the real display bridge without booting the voyage (the
  // transaction that produces its code is tested by playtest-sailor).
  const display=source.match(/^const actionError=(.+);$/m)[1];
  const actionError=Function('officeWord','return '+display)((key,values)=>t('port-office',key,values));
  const rejected=Object.assign(Error('Return to the original port.'),{code:'wrong-harbor'});
  try {
    for (const [locale,text] of [['en','Return to the port where you started this.'],['zh','回原来那座港再办。']]) {
      setLanguage(locale);
      assert.equal(actionError(rejected),text);
      assert.equal(actionError(Error('A different refusal')),'A different refusal');
      assert.equal(rejected.message,'Return to the original port.');
    }
  } finally {setLanguage('en');}
});

test('wreck marks translate only confirmed default hulls; old and matching custom hull names stay',async()=>{
  const {chartWreckName,boatyardErrorText}=await import('../src/i18n/boatyard-card.js');
  const old={id:'first',ship:'junk',name:'丹霞',x:4,z:17};
  assert.equal(chartWreckName(old,'en'),'丹霞');
  assert.equal(chartWreckName({...old,defaultShipName:false},'en'),'丹霞');
  assert.equal(chartWreckName({...old,defaultShipName:true},'en'),'Danxia');
  assert.equal(chartWreckName({...old,defaultShipName:true},'zh'),'丹霞');
  assert.equal(boatyardErrorText({message:'unknown'},'en'),'unknown');
  assert.equal(boatyardErrorText({yardKey:'insuranceTooEarly',yardValues:{left:4},message:'这份保单还有 4 期保障，余 1 期时可续保。'},'en'),
    'This policy still covers 4 deliveries. You can renew after all but one are used.');
});

test('an actual recorded sailing day keeps ports, weather, fish, salvage and learned facts in the English edition',async()=>{
  const {recordDay}=await import('../src/journal/daily-log.js');
  const {setLanguage}=await import('../src/i18n/language.js');
  const {dailySailingText,dailyStayedText,dailyEncounterText,journalText}=await import('../src/journal/text.js');
  const book={watch:null,days:[]};
  const s={voyage:'abcd',held:false,known:[],course:'东北',weather:'微风'};
  recordDay(book,{...s,time:44,hour:23.4,meter:1,place:'起航港',port:true});
  recordDay(book,{...s,time:56,hour:23.6,meter:97,place:'云镜海',event:{field:'fish',id:'sardine'}});
  recordDay(book,{...s,time:63,hour:23.9,meter:222,place:'灯岬港',weather:'有雾',port:true,
    known:['fishing_first_swallow'],event:{field:'salvage',id:'float'}});
  recordDay(book,{...s,time:92,hour:.4,meter:222,place:'灯岬港',weather:'有雾',port:true,known:['fishing_first_swallow']});
  const day=book.days[0], before=JSON.stringify(book);
  setLanguage('en');
  assert.equal(dailySailingText(day,'221 m'),
    'Sailed from Setsail Harbor to Beacon Cape, calling at Cloudmirror Sea. Steered NE and covered 221 m. Weather: Light breeze and Fog.');
  assert.equal(dailyStayedText('起航港'), 'Didn’t go to sea. Stayed at Setsail Harbor.');
  assert.equal(dailyStayedText('公海'), 'Didn’t go to sea.');
  assert.equal(dailyEncounterText(day,{fish:()=> 'sardine',salvage:()=> 'a net float',people:()=>null,facts:id=>journalText('dailyFact.'+id)}),
    'Caught sardine. Recovered a net float. Noted what it feels like when a fish swallows the bait.');
  assert.equal(JSON.stringify(book),before);
});

test('the ordinary review requires every one of the 23 actual views before reporting a pass',()=>{
  const {reviewMatrix,screens}=require('./final-language.cjs');
  const {harborDeskIds}=require('./harbour-language.cjs');
  assert.equal(new Set(screens).size,23);
  assert.equal(harborDeskIds.length,9);
  assert.deepEqual(screens.filter(place=>place.startsWith('harbor-')),harborDeskIds.map(id=>'harbor-'+id));
  assert.deepEqual(reviewMatrix(screens.filter(name=>name!=='harbor-weather-survey').map(place=>({place}))),['harbor-weather-survey']);
  assert.deepEqual(reviewMatrix(screens.filter(name=>name!=='wreck').map(place=>({place}))),['wreck']);
  assert.deepEqual(reviewMatrix(screens.map(place=>({place}))),[]);
});

test('ordinary review observes the new-game button and the actual float-depth field in both languages',async()=>{
  const {launchWitness,floatDepthWitness}=require('./final-language.cjs');
  const start=await Promise.all(['en','zh'].map(locale=>import('../src/i18n/startup.'+locale+'.js')));
  const settings=await Promise.all(['en','zh'].map(locale=>import('../src/i18n/settings.'+locale+'.js')));
  assert.equal(launchWitness[0],'#launch[data-startup-label=newGame]');
  assert.equal(floatDepthWitness[0],'#fish-float-depth-label');
  for (let index=0;index<2;index++) {
    assert.match(start[index].default.newGame+'\n→',launchWitness[index+1]);
    assert.doesNotMatch(start[index].default.castOff+' →',launchWitness[index+1]);
    assert.equal(settings[index].default.tackleFloatDepth,floatDepthWitness[index+1]);
  }
});

test('a focused ordinary review lists unselected views and never applies them to the full matrix',()=>{
  const {reviewMatrix,screens,matrixScope}=require('./final-language.cjs');
  const english=matrixScope('en',390,true);
  assert.equal(english.expected.length,9);
  assert.equal(english.unselected.length,13);
  assert.ok(english.unselected.includes('harbor-weather-survey'));
  assert.deepEqual(english.unexercised,['wreck (no qualifying project archive supplied)']);
  const rows=english.expected.map(place=>({place}));
  assert.deepEqual(reviewMatrix(rows,english.expected),[]);
  assert.equal(reviewMatrix(rows).length,14);
  assert.deepEqual(matrixScope('zh',1280,true).unselected,screens.filter(place=>place.startsWith('harbor-')));
  assert.deepEqual(matrixScope('zh',390,true).unselected,[]);
  assert.equal(matrixScope('zh',390,true,true).expected.length,23);
  assert.deepEqual(matrixScope('en',390,false).expected,screens);
});

test('the narrow handbook gives the route option a full row and confines range corrections to the handbook',()=>{
  const css=require('node:fs').readFileSync(require('node:path').join(__dirname,'../src/styles/chart.css'),'utf8');
  const wide=css.slice(css.indexOf('.manual-station{'),css.indexOf('@media(max-width:680px), (max-height:500px)'));
  const mobile=css.split('@media(max-width:680px){').find(block=>block.includes('.manual-course{')).split('@media(pointer:coarse)')[0];
  const baseRoute=/^\.manual-course,\.manual-station label\{display:flex/mu;
  const rangeReset=/#help \.setting-row>input\[type=range\]\{margin-inline:0;min-width:0\}/u;
  const fullRoute=/#scene-course\{width:100%;min-height:44px\}/u;
  assert.match(wide,baseRoute);
  assert.doesNotMatch(wide,rangeReset);
  assert.doesNotMatch(wide,fullRoute);
  assert.match(mobile,/\.manual-course\{flex-direction:column;align-items:stretch\}/u);
  assert.match(mobile,fullRoute);
  assert.match(mobile,/#help #scene-sail\{align-self:flex-start;min-height:44px\}/u);
  assert.match(mobile,rangeReset);
});

test('a visible album image is not proof of a loaded whale photograph',async()=>{
  const {runInNewContext}=require('node:vm');
  const {readAlbumPhoto}=require('./final-language.cjs');
  const fixture=({broken=false,missing=false}={})=>{
    let source='',disposed=false,attempts=0;
    const img={currentSrc:'',getAttribute:()=>source,getClientRects:()=>[{}],isConnected:true,
      complete:true,naturalWidth:0,naturalHeight:0,alt:'Whale spout',
      async decode(){
        attempts++;
        if(!source || broken) throw Object.assign(new Error('Cannot decode'),{name:'EncodingError'});
        this.currentSrc=source; this.naturalWidth=720; this.naturalHeight=450;
      }};
    const evaluate=async fn=>fn(img);
    const page={locator:()=>({first:()=>({waitFor:async()=>{},evaluate})}),
      async waitForFunction(fn,selector) {
        const poll=runInNewContext('('+fn.toString()+')',{document:{querySelector:()=>img}});
        assert.equal(poll(selector),null,'An already visible image has no source on the first read');
        await Promise.resolve(); // The app's actual reader resolves after rendering the album.
        if(missing) throw new Error('No album source');
        source='data:image/jpeg;base64,fixture-image-bytes';
        assert.equal(poll(selector),img);
        return {evaluate,dispose:async()=>{disposed=true;}};
      }};
    return {img,page,observed:()=>({disposed,attempts})};
  };
  const delayed=fixture();
  await assert.rejects(()=>delayed.img.decode(),{name:'EncodingError'}); // Old visible-only check.
  assert.deepEqual(await readAlbumPhoto(delayed.page),{assignedScheme:'data',currentScheme:'data',
    complete:true,width:720,height:450,connected:true,title:'Whale spout'});
  assert.deepEqual(delayed.observed(),{disposed:true,attempts:2});
  const broken=fixture({broken:true});
  await assert.rejects(()=>readAlbumPhoto(broken.page),error=>{
    assert.match(error.message,/did not decode: .*"assignedScheme":"data".*"width":0.*EncodingError/u);
    assert.doesNotMatch(error.message,/fixture-image-bytes/u);
    return true;
  });
  assert.deepEqual(broken.observed(),{disposed:true,attempts:1});
  const missing=fixture({missing:true});
  await assert.rejects(()=>readAlbumPhoto(missing.page),/did not assign a live source: .*"assignedScheme":null/u);
  assert.equal(missing.observed().attempts,0);
});

test('Sea Post recovery waits for the real at-sea listening paper rather than racing a disappearing close button',async()=>{
  const {openRestoredMailPaper}=require('./final-language.cjs');
  const fixture=({paperAvailable=true}={})=>{
    const events=[];
    let dispatched=false,resumed=false,watching=false,paperOpen=false;
    const locators={
      '#port-office':{locator:key=>{assert.equal(key,'[data-mail-office=resume]');return {click:async()=>{dispatched=true;events.push('resume');}};},
        waitFor:async options=>{assert.equal(options.state,'hidden');assert.ok(dispatched);resumed=true;events.push('office closed itself');}},
      '#port-office .panel-close':{isVisible:async()=>dispatched&&!resumed,click:async()=>{resumed=true;throw Error('Close control disappeared');}},
      'html[data-underway]':{waitFor:async options=>{assert.equal(options.state,'attached');assert.ok(resumed);events.push('restored sea');}},
      '#mail-watch:not([hidden]) [data-mail-action=paper]:enabled':{
        waitFor:async options=>{assert.equal(options.state,'visible');assert.ok(resumed);if(!paperAvailable) throw Error('No live listening paper');events.push('paper ready');},
        click:async()=>{assert.ok(watching);paperOpen=true;events.push('real click');}},
      '#course-read':{innerText:async()=>{assert.ok(resumed);return '080° E';}},
      '#mail-paper[open] #mail-plot':{waitFor:async options=>{assert.equal(options.state,'visible');assert.ok(paperOpen);events.push('paper shown');}}
    };
    return {events,page:{locator:selector=>{assert.ok(locators[selector],selector);return locators[selector];},
      evaluate:async()=>{watching=true;events.push('watch native text');}}};
  };
  const old=fixture();
  await old.page.locator('#port-office').locator('[data-mail-office=resume]').click();
  const close=old.page.locator('#port-office .panel-close');
  assert.equal(await close.isVisible(),true);
  await assert.rejects(()=>close.click(),/Close control disappeared/u);
  const fixed=fixture();
  assert.equal(await openRestoredMailPaper(fixed.page),'080° E');
  assert.deepEqual(fixed.events,['resume','office closed itself','restored sea','paper ready','watch native text','real click','paper shown']);
  const blocked=fixture({paperAvailable:false});
  await assert.rejects(()=>openRestoredMailPaper(blocked.page),/No live listening paper/u);
  assert.ok(!blocked.events.includes('real click'));
});
