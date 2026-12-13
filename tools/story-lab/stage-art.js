export const W = 384, H = 216;
export const clamp = (p) => Math.min(1, Math.max(0, p));
const mix = (a, b, p) => a + (b - a) * clamp(p);
const rand = (i) => {
    const v = Math.sin(i * 127.1 + 31.9) * 43758.5453;
    return v - Math.floor(v);
};

export function createArt(ctx) {
    function box(x, y, w, h, color) {
        ctx.fillStyle = color;
        ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
    }
    function shape(color, ...vertices) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(Math.round(vertices[0]), Math.round(vertices[1]));
        for (let i = 2; i < vertices.length; i += 2) {
            ctx.lineTo(Math.round(vertices[i]), Math.round(vertices[i + 1]));
        }
        ctx.closePath();
        ctx.fill();
    }
    function glow(x, y, radius, color, strength = 1) {
        const g = ctx.createRadialGradient(x, y, 1, x, y, radius);
        g.addColorStop(0, color);
        g.addColorStop(1, 'transparent');
        ctx.save();
        ctx.globalAlpha = strength;
        ctx.globalCompositeOperation = 'screen';
        box(x - radius, y - radius, radius * 2, radius * 2, g);
        ctx.restore();
    }
    function shade(strength = .8) {
        const g = ctx.createRadialGradient(192, 100, 48, 192, 100, 229);
        g.addColorStop(0, 'transparent');
        g.addColorStop(1, `rgba(4,7,9,${strength})`);
        box(0, 0, W, H, g);
    }
    function dark(alpha = 1) {
        box(0, 0, W, H, `rgba(3,5,8,${clamp(alpha)})`);
    }
    function rain(x, y, w, h, t, count) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        for (let i = 0; i < count; i++) {
            const speed = 48 + rand(i + 17) * 100;
            const px = x + ((rand(i) * w + t * speed * .22) % w);
            const py = y + ((rand(i + 7) * h + t * speed) % h);
            const len = Math.floor(3 + rand(i + 9) * 8);
            ctx.globalAlpha = .12 + rand(i + 5) * .36;
            for (let j = 0; j < len; j++) box(px + Math.floor(j * .25), py + j, 1, 1, '#9fb7c2');
        }
        ctx.restore();
    }
    function flecks(x, y, w, h, colors, seed, count, maxWidth = 13) {
        for (let i = 0; i < count; i++) {
            const n = i * 11 + seed;
            const length = 2 + rand(n + 4) * maxWidth;
            box(x + rand(n) * (w - length), y + rand(n + 7) * h, length, 1, colors[i % colors.length]);
        }
    }
    function lantern(x, y, scale, t, lit = 1) {
        ctx.save();
        ctx.translate(Math.round(x), Math.round(y));
        ctx.scale(scale, scale);
        shape('#131616', -5,-13, -5,-18, -2,-21, 2,-21, 5,-18, 5,-13, 3,-13, 3,-17, 1,-19, -1,-19, -3,-17, -3,-13);
        shape('#29211e', -4,-14, 4,-14, 10,-9, 10,-6, -10,-6, -10,-9);
        box(-7, -9, 12, 1, '#b48460');
        shape('#2e231f', -8,-6, 8,-6, 8,10, 5,13, -5,13, -8,10);
        box(-5, -5, 11, 15, lit ? '#925533' : '#536469');
        box(-3, -4, 6, 13, lit ? '#db844b' : '#767f7b');
        box(-6, -3, 1, 12, '#a49474');
        box(5, -3, 1, 11, '#bf865d');
        if (lit) {
            const jump = Math.floor(2 + Math.sin(t * 14) * 2);
            shape('#ffd68b', -2,7, -2,4, 0,2-jump, 2,4, 2,7);
            box(-1, 5, 2, 3, '#fff4bf');
        }
        box(-8, 11, 16, 3, '#2c2523');
        box(-7, 11, 13, 1, '#91634a');
        ctx.restore();
        if (lit) glow(x, y + scale * 2, scale * 49, '#eb722c', lit * (.32 + Math.sin(t * 9) * .04));
    }
    function water(t, horizon = 104) {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#101924');
        g.addColorStop(.53, '#293e4b');
        g.addColorStop(1, '#16262e');
        box(0, 0, W, H, g);
        for (let i = 0; i < 130; i++) {
            const y = horizon + rand(i + 547) * (H - horizon);
            const x = (rand(i + 778) * W + t * (4 + y * .055)) % W;
            box(x, y, 5 + rand(i + 61) * 42, 1, ['#304750', '#1d333c', '#263a45'][i % 3]);
        }
    }
    function hand(t, p) {
        water(t, 85);
        ctx.save();
        ctx.translate(Math.round(Math.sin(t * 1.5) * 5), Math.round(Math.cos(t * 1.9) * 3));
        shape('#10191d', -15,205, 111,145, 271,117, 400,120, 400,224, -15,224);
        shape('#3c302c', -14,207, 111,146, 271,118, 402,123, 402,164, 272,151, 120,174, 2,224);
        shape('#67554a', -5,199, 112,145, 271,118, 398,122, 396,130, 272,128, 114,157, -2,211);
        for (let i = 0; i < 89; i++) {
            const x = 16 + rand(i + 1) * 353;
            const y = x < 110 ? 207 - x * .49 : 153 - (x - 110) * .13;
            box(x, y + rand(i + 805) * 17, 2 + rand(i) * 12, 1, ['#3b312e', '#816e5e', '#53463d'][i % 3]);
        }
        shape('#1d2a2d', 86,225, 109,201, 134,165, 153,154, 185,166, 184,189, 166,227);
        shape('#293b40', 86,216, 114,195, 133,171, 143,172, 158,191, 139,218);
        shape('#554641', 124,180, 148,151, 157,134, 172,119, 182,116, 200,122, 223,128, 224,139, 215,144, 205,142, 205,149, 198,151, 197,158, 191,161, 181,160, 174,168, 168,183, 150,194);
        shape('#ab8e77', 135,176, 153,151, 164,131, 178,123, 196,127, 208,130, 218,131, 219,135, 213,137, 202,134, 199,143, 191,144, 190,151, 181,154, 174,152, 164,167, 155,183, 145,187);
        shape('#7e665e', 138,177, 150,155, 165,143, 177,139, 181,143, 172,155, 165,172, 157,183, 145,189);
        shape('#c9a488', 173,126, 180,123, 195,126, 203,131, 196,132, 188,128, 178,131, 165,140);
        for (const [x, y, w, h] of [[183,131,5,1],[187,140,8,1],[180,144,5,1],[173,139,2,4],[170,141,1,3],[167,153,4,1],[160,164,6,1],[156,170,7,1],[155,178,6,1]]) box(x, y, w, h, '#755b55');
        box(183, 130, 1, 2, '#d3b09a');
        for (let i = 0; i < 13; i++) {
            const x = 156 + rand(i + 39) * 47;
            const y = 128 + ((rand(i + 11) * 31 + t * (11 + i)) % 31);
            box(x - (y - 128) * .45, y, 1, 2 + i % 2, '#bbad9b');
        }
        ctx.restore();
        rain(0, 0, W, H, t, 145);
        shade(.9);
        dark(1 - clamp(p * 3.5));
    }
    function room(t, morning) {
        const wall = morning ? ['#393832','#494538','#282e2b'] : ['#42312a','#533d30','#312524'];
        box(0, 0, W, H, wall[0]);
        for (let y = 10; y < 155; y += 16) {
            box(0, y, W, 1, wall[2]);
            box(0, y + 1, W, 1, wall[1]);
            flecks(0, y + 3, W, 11, wall.slice(1), y * 9, 48, 22);
        }
        box(0, 0, W, 10, '#1b1a1b');
        box(0, 155, W, 2, '#614734');
        box(0, 157, W, 59, '#272322');
        for (let i = 0; i < 9; i++) shape('#39312b', -120+i*83,H, 125+i*19,157, 127+i*19,157, -116+i*83,H);
        box(33, 22, 99, 81, '#211d1d');
        box(37, 26, 91, 72, '#654a39');
        box(42, 30, 81, 63, morning ? '#9fada8' : '#2e4c5c');
        shape(morning ? '#b6c2b8' : '#3c5968', 42,44, 61,42, 81,45, 107,40, 123,31, 123,49, 42,61);
        shape(morning ? '#6b817b' : '#223d4d', 42,84, 65,56, 77,61, 98,75, 108,73, 123,81, 123,93, 42,93);
        if (!morning) rain(42, 30, 81, 63, t, 50);
        box(79, 30, 5, 63, '#594334');
        box(79, 30, 1, 63, '#785b47');
        box(42, 60, 81, 4, '#533e34');
        box(35, 96, 94, 3, '#825b47');
        box(35, 99, 94, 4, '#292121');
        box(156, 33, 75, 55, '#231f1c');
        shape('#8b7755', 159,36, 224,35, 228,41, 225,84, 160,83, 162,63);
        shape('#606655', 161,38, 183,38, 184,46, 191,46, 195,54, 186,59, 181,56, 178,64, 171,63, 168,69, 162,69);
        shape('#696553', 211,66, 219,61, 226,62, 225,82, 209,82, 204,76);
        flecks(166, 40, 58, 39, ['#615443','#a18a60'], 271, 28, 7);
        box(190, 34, 3, 3, '#342a24');
        box(243, 40, 2, 4, '#b0956b');
        box(240, 44, 8, 2, '#8e7359');
        box(241, 45, 1, 10, '#9e8463');
        box(244, 45, 1, 13, '#a68b66');
        box(247, 45, 1, 8, '#776c61');
        box(244, 57, 3, 2, '#ad956f');
        shape('#3b4545', 263,40, 283,40, 293,54, 288,75, 282,66, 284,110, 257,106, 261,67, 255,74, 249,62);
        shape('#505758', 267,41, 280,42, 289,55, 285,64, 277,57, 279,104, 269,103, 272,60);
        box(272, 41, 6, 4, '#181b1c');
        box(332, 35, 45, 123, '#604b3a');
        box(337, 40, 34, 119, '#1b1d1d');
        shape('#39352c', 340,130, 356,117, 370,118, 370,143, 340,151);
    }
    function stove(t, morning) {
        box(62, 89, 10, 24, '#292a28');
        box(64, 91, 2, 21, '#555045');
        box(19, 115, 64, 48, '#191a1a');
        shape('#454037', 17,112, 77,112, 87,117, 16,119);
        box(18, 118, 69, 3, '#726556');
        box(26, 127, 44, 25, '#59483c');
        box(29, 130, 38, 19, '#221d1d');
        box(31, 143, 33, 5, '#633620');
        for (let i = 0; i < 8; i++) {
            const x = 32 + i * 4;
            const h = morning ? 1 + rand(i) * 2 : 2 + 10 * rand(i + Math.floor(t * 9) * .23);
            box(x, 147 - h, 3, h, morning ? '#81492e' : i % 2 ? '#f09344' : '#e36a29');
            if (!morning && i % 2) box(x, 145 - h * .3, 2, 3, '#fbc674');
        }
        box(72, 138, 6, 2, '#8b765f');
        box(23, 163, 8, 9, '#151719');
        box(74, 163, 7, 9, '#171819');
        shape('#262421', 45,163, 53,163, 53,172, 61,175, 62,180, 40,180, 40,177, 45,171);
        shape('#39302a', 47,164, 52,165, 51,171, 57,175, 45,175);
        shape('#282523', 65,166, 73,165, 73,175, 78,177, 78,183, 60,183, 61,179, 65,176);
        glow(49, 145, 78, '#df632c', morning ? .10 : .34);
    }
    function chair(x, y, towel) {
        box(x, y, 5, 77, '#33251e');
        box(x + 37, y, 5, 77, '#28201c');
        box(x + 4, y + 2, 33, 9, '#664632');
        box(x + 4, y + 19, 33, 4, '#51392e');
        box(x + 3, y + 38, 37, 7, '#3c2b22');
        if (towel) {
            shape('#777563', x+5,y+3, x+30,y+2, x+34,y+31, x+25,y+32, x+23,y+30, x+8,y+32);
            box(x + 9, y + 5, 2, 25, '#8e8a76');
            box(x + 14, y + 4, 1, 26, '#837d6b');
            box(x + 29, y + 5, 2, 24, '#59594d');
        }
    }
    function keeper(x, y, pose, t, scale = 1) {
        ctx.save();
        ctx.translate(Math.round(x), Math.round(y));
        ctx.scale(scale, scale);
        const profile = ['fire','window','bed','back'].includes(pose);
        const wet = ['pier','polish'].includes(pose);
        const coat = wet ? '#5a5c4b' : '#6d574b';
        const shadow = wet ? '#383f3a' : '#4c3d38';
        const breath = pose === 'still' ? 0 : Math.floor(Math.sin(t * 2) * .8);
        const lift = pose === 'lift' || pose === 'still';
        shape('#2c2b25', -28,83, -3,79, 2,116, -1,145, -16,146, -20,106, -24,143, -41,145, -39,107);
        shape(shadow, -31,34, -20,24, 0,23, 16,34, 26,62, 23,101, -32,101, -38,87, -38,53);
        shape(coat, -31,36, -20,29, -11,36, -5,60, -9,87, -29,93, -34,85, -34,51);
        shape(coat, -5,34, 0,27, 13,34, 19,56, 16,86, -2,90, -5,64);
        shape('#82715d', -30,36, -21,30, -14,37, -23,41, -28,52, -31,50);
        box(-23, 70, 12, 2, shadow);
        box(-22, 72, 11, 7, '#514439');
        for (let i = 0; i < 6; i++) box(-5, 43 + 8 * i, 2, 2, '#aa8a60');
        ctx.save();
        ctx.translate(profile ? -3 : 0, breath + (pose === 'write' ? 6 : 0));
        box(-17, 18, 20, 13, '#6e5649');
        shape('#574946', -25,4, -23,-8, -16,-15, 0,-16, 9,-10, 13,-1, 12,14, 2,24, -13,25, -21,15);
        shape(profile ? '#81796d' : '#bd9a7b', -22,-3, -15,-12, 1,-12, 7,-6, 7,1, 14,7, 9,9, 8,16, 0,21, -12,20, -18,11, -22,9);
        shape('#958b7d', -22,-3, -21,-10, -14,-14, 0,-14, 8,-8, 6,-5, -5,-7, -11,-3, -15,6, -21,7);
        if (profile) {
            shape('#686357', -22,-4, -17,-8, -5,-6, -2,1, -8,6, -7,15, -16,16, -21,11);
        } else {
            box(1, -1, 6, 2, '#776156');
            box(3, 2, 3, 1, '#302623');
            box(-13, 4, 4, 5, '#997a65');
            shape('#b0aa9a', -15,11, -8,13, 2,11, 8,12, 7,20, 0,24, -10,23, -15,19);
            box(1, 13 + (pose === 'still' && Math.sin(t * 7) > .8 ? 1 : 0), 6, 1, '#735852');
            box(-7, 16, 2, 4, '#847b70');
            box(-3, 18, 5, 1, '#c7baa2');
        }
        if (wet) {
            shape('#424b44', -31,9, -29,-6, -22,-16, -9,-22, 3,-19, 12,-11, 13,-5, 0,-11, -13,-7, -18,18, -25,27);
            box(-26, -8, 2, 19, '#727765');
        }
        ctx.restore();
        const armX = lift ? mix(18, 37, pose === 'still' ? 1 : t * .55) : pose === 'polish' ? 27 + Math.sin(t * 7) * 4 : pose === 'write' ? 26 : 16;
        const armY = lift ? mix(73, 38, pose === 'still' ? 1 : t * .55) : pose === 'polish' ? 56 : pose === 'write' ? 57 + Math.sin(t * 7) * 2 : 75 + breath;
        shape(shadow, 1,28, 13,33, 20,49, armX+4,armY-3, armX-9,armY+7, 5,70, -1,54);
        shape(coat, 1,31, 12,34, 17,51, armX+2,armY-4, armX-4,armY+2, 7,65, 1,51);
        shape('#ad8b72', armX+1,armY-4, armX+7,armY-2, armX+9,armY+2, armX+6,armY+5, armX-2,armY+4);
        if (lift) lantern(armX + 9, armY + 15, .74, t);
        if (pose === 'polish') lantern(armX + 13, armY + 10, .84, t, 0);
        if (pose === 'soup') {
            shape('#55403a', armX-4,armY-6, armX+19,armY-7, armX+21,armY+6, armX+14,armY+11, armX+1,armY+11);
            box(armX - 3, armY - 6, 22, 2, '#b08a62');
        }
        ctx.restore();
    }
    function table() {
        shape('#291d1b', 102,148, 129,146, 123,215, 110,215);
        shape('#291d1b', 293,150, 313,148, 307,216, 294,216);
        shape('#815639', 111,127, 287,127, 329,157, 78,157);
        shape('#926542', 113,129, 285,129, 312,147, 94,147);
        box(78, 157, 251, 8, '#513626');
        box(78, 158, 251, 1, '#a56b43');
        for (let i = 0; i < 65; i++) {
            const y = 130 + rand(i + 88) * 26;
            const length = 2 + rand(i + 200) * 32;
            const x = mix(113, 80, (y - 130) / 26) + rand(i + 199) * (mix(169, 247, (y - 130) / 26) - length);
            box(x, y, length, 1, ['#9a6c48','#aa754a','#74513c'][i % 3]);
        }
        box(104, 137, 193, 1, '#5a3e2e');
        box(93, 148, 220, 1, '#604334');
    }
    function bowl(x, y, t) {
        shape('#573731', x-18,y, x+18,y, x+14,y+8, x+8,y+11, x-9,y+11, x-15,y+7);
        shape('#bd8759', x-18,y, x-13,y-3, x+13,y-3, x+18,y, x+12,y+4, x-12,y+4);
        box(x - 11, y - 1, 23, 3, '#c67842');
        box(x - 5, y - 1, 8, 1, '#e7a15b');
        for (let i = 0; i < 9; i++) {
            const p = (t * .54 + i * .13) % 1;
            ctx.globalAlpha = .3 * Math.sin(Math.PI * p);
            box(x - 12 + i * 2 + Math.sin(t * 3 + i) * p * 5, y - 3 - p * 31, 2, 2 + p * 3, '#ead9ae');
        }
        ctx.globalAlpha = 1;
    }
    function smallBook(p, t, writing) {
        if (p > .93 && writing) {
            shape('#37342c', 194,135, 233,134, 246,149, 201,152);
            box(201, 148, 43, 2, '#615749');
            return;
        }
        shape('#574233', 169,136, 200,131, 231,134, 248,150, 181,153);
        shape('#ba9d6d', 173,136, 200,134, 211,145, 224,136, 232,136, 242,148, 212,150, 186,150);
        box(210, 145, 3, 4, '#766047');
        if (writing) {
            for (let i = 0; i < 6; i++) box(180 + i * 2, 139 + i, 9, 1, '#8c7858');
            const nib = p > .52 && p < .78 ? 225 : 219 + (t * 6 % 14);
            shape('#4a3028', nib,143, nib+7,130, nib+15,127, nib+9,137);
            box(249, 139, 8, 7, '#292322');
            box(250, 137, 6, 2, '#a3825e');
        }
    }
    function cabin(line, t, p, morning = false) {
        room(t, morning);
        stove(t, morning);
        chair(108, 117, true);
        chair(266, 109, false);
        const writing = line === 'log';
        if (morning) {
            glow(80, 74, 123, '#8caab6', .36);
        } else if (line === 'fire' || line === 'window') {
            ctx.save();
            ctx.translate(line === 'fire' ? 111 : 246, line === 'fire' ? 101 : 78);
            ctx.scale(-1, 1);
            keeper(0, 0, line, t, .87);
            ctx.restore();
        } else if (line === 'bed' || line === 'fade') {
            const step = line === 'bed' ? clamp(t * .55) : 1;
            keeper(mix(258, 340, step), mix(81, 68, step), 'bed', t, mix(.94, .77, step));
        } else if (line === 'soup') {
            keeper(mix(141, 253, p * 1.8), 74, p > .71 ? 'sit' : 'soup', t);
        } else {
            const pose = writing ? 'write' : line;
            keeper(writing ? 212 : 253, writing ? 83 : 73, pose, writing && p > .52 && p < .78 ? 1.7 : t);
        }
        table();
        if (!['lift','still'].includes(line) && !morning) lantern(writing ? 150 : 205, 130, .85, t);
        if (line === 'bed' || line === 'fade') lantern(349, 85, .55, t, .8);
        if (writing || morning) {
            smallBook(p, t, writing);
            if (writing) glow(150, 127, 150, '#ea8a3c', .24);
        } else {
            bowl(171, 150, t);
            if (['cape','ribs','bed','fade'].includes(line)) bowl(258, 141, t + 1);
            if (line === 'lift' || line === 'still') glow(277, 99, 143, '#ff9c47', .38);
        }
        shade(writing ? .96 : .78);
        if (line === 'soup') dark(1 - clamp(p * 4));
        if (line === 'fade') dark(p);
    }
    function journal(line, t, p, text, lang) {
        cabin(line, t, p, true);
        const zoom = line === 'wrong' ? 1 : clamp((p - .12) * 1.17);
        if (zoom === 0) return;
        ctx.save();
        ctx.translate(198, mix(143, 97, zoom));
        ctx.scale(mix(.24, 1, zoom), mix(.2, 1, zoom));
        shape('#302922', -142,-50, -36,-61, -1,-54, 42,-62, 118,-56, 145,52, 38,65, 2,65, -43,61, -135,67);
        shape('#7e6a52', -138,-48, -37,-57, 0,-48, 42,-58, 121,-52, 138,49, 38,62, 1,61, -136,63);
        shape('#bfaa7b', -133,-49, -41,-54, -5,-46, -4,57, -44,56, -133,59);
        shape('#d4c090', -4,-46, 44,-58, 117,-51, 133,46, 40,57, 1,58);
        shape('#a9956e', -7,-46, 2,-46, 7,55, 1,59, -4,57);
        flecks(-126, -43, 248, 92, ['#beab80','#b5a376','#a59576'], 339, 190, 4);
        for (let i = 0; i < 7; i++) {
            const y = -35 + i * 12;
            for (let j = 0; j < 9; j++) {
                const x = -119 + j * 12;
                box(x, y - Math.sin(j / 4) * 4, 2 + rand(i * 9 + j) * 9, 1, '#8f7b5e');
                box(x + 2, y - 1, 1 + rand(i + j) * 4, 1, '#a18c6a');
            }
            box(14, y, 93, 1, '#c4af84');
        }
        if (line === 'wrong' && text) {
            ctx.font = lang === 'zh' ? '18px "Songti SC", "Noto Serif CJK SC", serif' : 'italic 20px Georgia, serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#292727';
            ctx.fillText(text, 66, 13, 113);
        }
        ctx.restore();
        shade(.83);
    }
    function dream(t, p, line) {
        const mist = ctx.createLinearGradient(0, 0, 0, H);
        mist.addColorStop(0, '#6d8485');
        mist.addColorStop(.53, '#53686e');
        mist.addColorStop(1, '#1d2f34');
        box(0, 0, W, H, mist);
        for (let i = 0; i < 100; i++) {
            const x = (rand(i + 6) * 500 + t * (1.8 + i % 5)) % 500 - 70;
            box(x, rand(i + 16) * 145, 25 + rand(i) * 95, 1 + i % 3, ['#66808055','#9dafa333','#3d515344'][i % 3]);
        }
        ctx.save();
        ctx.translate(Math.round(Math.sin(t * .71) * 5), Math.round(Math.sin(t * 1.21) * 2));
        shape('#243438', -12,110, 60,124, 101,109, 279,106, 322,130, 396,114, 396,224, -12,224);
        shape('#3b403d', 102,116, 280,115, 397,203, 397,225, -12,225, -12,186);
        for (let i = 0; i < 16; i++) box(0, 119 + i * i * .48, W, 1, '#2e3534');
        for (let i = 0; i < 19; i++) {
            const x = -128 + i * 35;
            shape('#55584e', x,218, 115+i*8.5,117, 116+i*8.5,117, x+2,218);
        }
        shape('#243338', 183,-4, 195,-4, 197,145, 181,149);
        shape('#445457', 185,3, 188,3, 190,145, 184,146);
        shape('#394c4e', 188,20, 307,104, 310,107, 188,23);
        shape('#394c4e', 185,11, 82,118, 78,120, 185,9);
        shape('#657374', 188,18, 213,2, 237,1, 223,76, 211,90, 199,75, 192,51);
        const topFog = ctx.createLinearGradient(0, 2, 0, 91);
        topFog.addColorStop(0, '#718687');
        topFog.addColorStop(1, '#71868700');
        box(0, 0, W, 91, topFog);
        for (let i = 0; i < 8; i++) box(108 + i * 24, 105, 3, 25, '#233436');
        box(103, 108, 180, 3, '#435151');
        box(102, 120, 182, 2, '#233238');
        shape('#172327', -12,118, 101,125, 99,135, -12,140);
        shape('#172327', 282,122, 397,110, 397,134, 283,132);
        for (let i = 0; i < 3; i++) {
            const lit = clamp((t - [.8, 2.35, 3.5][i]) * 2.3);
            const x = [116, 212, 267][i];
            const y = [94, 83, 94][i];
            box(x - 1, y + 11, 2, 17, '#222c2b');
            lantern(x, y, .67, t, lit);
        }
        ctx.restore();
        shade(.78);
        if (line === 'fog') dark(1 - clamp(p * 2));
    }
    function pierDetail(t, p) {
        water(t);
        shape('#22303a', -12,50, 43,39, 80,49, 100,86, 111,137, -12,174);
        shape('#322a26', -12,179, 261,101, 286,106, 188,220, -12,220);
        shape('#574838', -12,177, 263,100, 285,104, 185,214, -12,214);
        for (let i = 0; i < 17; i++) {
            const d = (i / 16) ** 1.7;
            shape('#362f29', mix(-12,248,d),mix(181,105,d), mix(184,281,d),mix(216,106,d), mix(187,282,d),mix(215,105,d), mix(-12,249,d),mix(179,104,d));
        }
        ctx.save();
        ctx.translate(195, 26);
        ctx.rotate(Math.sin(t * 2.7) * .06);
        box(-2, -17, 4, 83, '#15191a');
        box(-1, -17, 1, 79, '#786854');
        lantern(0, 105, 2.27, t);
        ctx.restore();
        rain(0, 0, W, H, t, 155);
        shade(.83);
        dark((p - .69) * 3.2);
    }
    function dockKeeper(t, line, morning) {
        ctx.save();
        // Brass-edged portrait rather than a world-space sprite hovering over the sea.
        box(246, 83, 76, 106, '#947044');
        box(247, 84, 74, 104, morning ? '#536a72' : '#15222b');
        ctx.beginPath();
        ctx.rect(248, 85, 72, 102);
        ctx.clip();
        for (let i = 0; i < 8; i++) box(248, 100 + i * 12, 72, 1, '#0b182435');
        if (!morning) rain(247, 84, 74, 104, t, 34);
        box(248, 166, 72, 21, '#39291f');
        if (morning) {
            ctx.translate(280, 110);
            box(-25, 46, 46, 5, '#775f49');
            box(-21, 51, 5, 13, '#453a30');
            ctx.scale(1, .75);
            keeper(0, 0, 'polish', t, .63);
        } else {
            const walking = line === 'call' || line === 'approach';
            ctx.translate(275 + (walking ? 13 - 12 * clamp(t / 3.5) : 0), 108);
            keeper(0, walking ? Math.sin(t * 7) * 2 : 0, 'pier', t, .53);
            lantern(15, 38, .72, t);
        }
        ctx.restore();
    }
    return function paint({ scene, line, lang, text }, t, p) {
        ctx.clearRect(0, 0, W, H);
        if (scene === 1 && line === 'black') dark();
        if (scene === 1 && line === 'hand') hand(t, p);
        if (scene === 3 && line === 'lantern') pierDetail(t, p);
        if (scene === 3 && line !== 'lantern') dockKeeper(t, line, false);
        if (scene === 4 || scene === 5) cabin(line, t, p);
        if (scene === 6) {
            if (line === 'dark') dark();
            else if (line === 'page' || line === 'wrong') journal(line, t, p, text, lang);
            else dream(line === 'fog' ? t : 6 + t, p, line);
        }
        if (scene === 7 && line !== 'release') dockKeeper(t, line, true);
    };
}
