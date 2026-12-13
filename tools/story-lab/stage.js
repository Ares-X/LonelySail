import { createArt, clamp, W, H } from './stage-art.js';
import { createStageAudio } from './stage-audio.js';

export function createStage(container) {
    const surface = document.createElement('canvas');
    surface.width = W;
    surface.height = H;
    surface.setAttribute('aria-hidden', 'true');
    Object.assign(surface.style, {
        position: 'absolute',
        inset: '0',
        width: '100%',
        height: '100%',
        objectFit: 'contain',
        imageRendering: 'pixelated',
        pointerEvents: 'none',
    });
    const title = document.createElement('div');
    title.hidden = true;
    Object.assign(title.style, {
        position: 'absolute',
        inset: '0',
        display: 'grid',
        placeItems: 'center',
        padding: '0 7vw 35vh',
        textAlign: 'center',
        pointerEvents: 'none',
        color: '#fff1d0',
        font: '400 clamp(29px, 5.2vw, 92px)/1.05 Georgia, "Songti SC", "Noto Serif CJK SC", serif',
        letterSpacing: '.045em',
        textWrap: 'balance',
        textShadow: '0 4px 22px #101e27, 0 2px 4px #101e27',
        background: 'radial-gradient(ellipse at center, #142d3666, transparent 68%)',
        opacity: '0',
    });
    container.append(surface, title);
    const paint = createArt(surface.getContext('2d', { alpha: true }));
    const audio = createStageAudio();
    let cue, origin, lastPaint = 0, animation;

    function frame(now) {
        const elapsed = Math.max(0, now - origin);
        const progress = cue.duration ? clamp(elapsed / cue.duration) : 0;
        if (now >= lastPaint + 33) {
            paint(cue, elapsed / 1000, progress);
            lastPaint = now;
        }
        if (cue.line === 'title') title.style.opacity = Math.min(1, progress * 4.5, (1 - progress) * 4.3);
        audio.tick(elapsed / 1000, progress);
        animation = requestAnimationFrame(frame);
    }

    return {
        show(next) {
            cue = next;
            origin = performance.now() - cue.elapsed;
            const { scene, line, text, lang } = cue;
            const opaque = scene === 1 || scene === 4 || scene === 5 || scene === 6 || line === 'lantern';
            surface.style.background = opaque ? '#030508' : 'transparent';
            title.hidden = line !== 'title';
            title.textContent = line === 'title' ? text : '';
            title.lang = lang;
            lastPaint = -Infinity;
            if (!animation) animation = requestAnimationFrame(frame);
            audio.show(cue);
        },
        dispose() {
            cancelAnimationFrame(animation);
            audio.dispose();
            surface.remove();
            title.remove();
        },
    };
}
