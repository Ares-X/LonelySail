<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>孤帆 · 鸬鹚灯岬</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0d1820;color:#f0e8d9;font:13px system-ui,"PingFang SC",sans-serif;overflow:hidden;--edge:rgba(235,229,210,.24);--amber:#f0d5a6}
canvas{display:block;cursor:grab;touch-action:none}canvas:active{cursor:grabbing}
button,select{font:inherit;color:inherit;cursor:pointer;letter-spacing:.06em;border:0;border-radius:5px;background:none;min-height:33px;padding:0 13px}
button:hover,select:hover{background:#ffffff16;color:white}button[aria-pressed=true]{color:#292521;background:var(--amber)}
button:focus-visible,select:focus-visible{outline:2px solid #ffcb85}
option{color:#131d26;background:#efe7da}
h1{font:500 21px 'Songti SC',serif;letter-spacing:.19em;margin:0 0 6px}small{font:10px Georgia,serif;letter-spacing:.27em;color:#f9e4bb}
#brand{position:fixed;top:23px;left:27px;pointer-events:none;text-shadow:0 1px 8px #06151c}
#brand::before{position:absolute;z-index:-1;content:'';inset:-28px -95px -48px -32px;background:radial-gradient(ellipse at 23% 12%,#0d172b91,transparent 72%)}
#top,nav,aside,#show{background:rgba(15,23,29,.84);border:1px solid var(--edge);border-radius:10px;box-shadow:0 5px 22px #0511192b;backdrop-filter:blur(14px)}
nav,#top{display:flex;align-items:center;gap:3px;padding:5px;position:fixed}
#top,#show{right:21px;top:20px}
nav{left:50%;bottom:22px;transform:translateX(-50%);white-space:nowrap}
#show{position:fixed;opacity:.31;min-height:28px}#show:hover{opacity:1}
hr{width:1px;height:18px;border:none;background:var(--edge);margin:0 5px}
aside{position:fixed;right:21px;top:77px;width:270px;padding:18px;max-height:calc(100dvh - 159px);overflow:auto}
aside header{font:18px 'Songti SC',serif;margin-bottom:12px;letter-spacing:.13em}
aside label{display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-top:1px solid #ffffff18}
select{background:#ffffff0e;min-width:135px;padding:0 8px;text-align:center}
input{accent-color:var(--amber);width:18px;height:18px}
p{margin:.8em 0 0;color:#c1c4c1;font-size:12px;line-height:1.72}
output{display:block;color:var(--amber);font:12px/1.95 ui-monospace,monospace;white-space:pre-line;margin-top:12px}
#load{position:fixed;inset:0;width:100%;height:100%;background:#0d1820}
#load{display:grid;place-content:center;letter-spacing:.29em;white-space:pre-wrap;padding:23px}
[hidden]{display:none!important}body.clean #controls{display:none}body:not(.clean) #show{display:none}
@media(max-width:740px){
 #brand{top:15px;left:15px}h1{font-size:17px}small{font-size:8px}#top,#show{right:11px;top:12px}
 nav{bottom:calc(11px + env(safe-area-inset-bottom));max-width:96vw;justify-content:center}
 nav button,#top button{padding:0 8px;font-size:12px}
 aside{top:65px;right:11px;max-height:calc(100dvh - 145px)}
 hr{margin:0 2px}
}
@media(max-width:420px){nav button{padding:0 5px}nav{gap:1px}#top button{padding:0 6px}small{letter-spacing:.14em}}
@media(max-width:390px){#brand small{display:none} #brand h1{font-size:14px;letter-spacing:.04em} #top{gap:0}}
@media(max-width:355px){#brand{display:none}nav{flex-wrap:wrap;width:94vw}}
#shore a,#controls a{display:inline-flex;align-items:center;text-decoration:none;font:inherit;color:#ffdb9d;padding:0 10px;min-height:33px}
#shore header,#shore footer{position:fixed;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:8px;width:max-content;max-width:96vw;background:#101d25ee;border:1px solid #887457;padding:6px 10px;border-radius:8px;flex-wrap:wrap;justify-content:center;z-index:2}
#shore header{top:14px}#shore footer{bottom:14px;flex-direction:column;gap:0}#place{font:18px serif;letter-spacing:2px}
#pins button{position:fixed;transform:translate(-50%,-100%);white-space:nowrap;background:#15232dec;color:#ffd694;border:1px solid #c4a16c;border-radius:3px}
#pins button:before{content:'';position:absolute;left:50%;top:100%;height:1px;width:var(--stem);transform-origin:left;transform:rotate(var(--angle));background:#ffce79;pointer-events:none}
#pins button:after{content:'';position:absolute;bottom:-5px;left:50%;height:8px;width:8px;background:#ffd694;transform:rotate(45deg)}
#pins button:hover,#exits button:hover{background:#76512c}#legend{padding:4px;color:#d1dad9;text-align:center}
#shore button[hidden],#controls[hidden],#load[hidden]{display:none}
body:has(#shore:not([hidden])) canvas{height:100dvh;width:100vw}
@media(max-width:600px){#brand{display:none} #top{max-width:98vw;gap:0}#controls #top a{padding:0 5px;font-size:12px}}
@media(max-width:760px){#shore header{gap:1px}#shore button,#shore a{padding:0 5px;font-size:12px}#place{font-size:14px}}
</style></head><body>
<canvas aria-label="灯岬港 3D 预览"></canvas>
<section id="shore" hidden>
<header><strong id="place"></strong><button id="map">全图</button><button id="light"></button><button id="pixels">360 行</button><a id="other"></a><a href="?">美术样板</a></header>
<div id="pins"></div><footer><div id="exits"></div><div id="legend"></div></footer>
</section>
<div id="controls">
<div id="brand"><h1>鸬鹚灯岬</h1><small>LONELYSAIL &nbsp; / &nbsp; 01</small></div>
<div id="top"><a href="?plan=cape">两岸规划</a><button id="overview">全岛</button><button id="boards">板面</button><button id="restore">归位</button><button id="inspect">部件</button><button id="hide" title="H 隐藏界面">净屏</button></div>
<nav aria-label="场景预览">
<button data-sky="rain">雨夜</button><button data-sky="mist">晨雾</button><button data-sky="day">晴日</button><button data-sky="dusk">暮色</button><hr>
<button data-view="0">3D</button><button data-view="1">像素油画</button>
</nav>
<aside hidden>
<header>灯岬 · 模型检查</header>
<label>镜头<select id="pose"><option value="pier">栈桥</option><option value="porter">搬鱼工</option><option value="quay">工坊交谈</option><option value="joinery">鱼铺外墙</option><option value="market">鱼市巷口</option><option value="wide">港镇全景</option><option value="island">全岛鸟瞰</option><option value="cliff">背海悬崖</option><option value="boards">栈桥近看</option><option value="side">临水侧看</option><option value="alley">石阶</option><option value="high">塔下回望</option></select></label>
<label>单独查看<select id="part"><option value="all">完整场景</option><option value="shop">青木鱼铺</option><option value="shed">修船工坊</option><option value="bridge">栈桥与岸吊</option><option value="inventory">码头货物</option><option value="skiff">系泊小艇</option><option value="town">石阶与上街</option><option value="tower">灯塔</option></select></label>
<label>构件对照<select id="route"><option value="kit">A · World Kit</option><option value="code">B · 程序构件</option><option value="mix" selected>C · 混合</option></select></label>
<label>画面<select id="grade"><option value="0">实时 3D</option><option value="1">像素油画</option><option value="2">13 色对照</option></select></label>
<label>港民<input id="crew" type="checkbox" checked></label>
<label>塔灯<input id="beacon" type="checkbox" checked></label>
<label>暂停动态<input id="pause" type="checkbox"></label>
<p>拖动环绕，滚轮缩放，右键平移。按 H 净屏，按 R 恢复栈桥视角。</p>
<p id="recipe"></p>
<output id="stats"></output>
</aside></div>
<button id="show" title="H 显示界面">显示</button>
<div id="load">正在点灯 …</div>
<!--JS--></body></html>
