import { Snd } from '../../src/audio/soundscape.js';
import { activateVoyageAudio } from '../../src/audio/voyage-audio.js';

const THEME = 'https://assets.lonelysail.app/ost/audio/v1/1b9de323a237630ac5fe5b1e92d58db3d1603c1ad57fd293b5b6c2fb85a98559.mp3';
const DREAM_LINES = new Set(['captain', 'three', 'six', 'eight']);
const HUM_LINES = new Set(['call', 'approach', 'line', 'tie']);
const MOTIF = [117, 131, 140, 131, 110, 104, 110];
const HUM_LENGTH = MOTIF.length * .54;

function audioMode(scene, line) {
    if (scene === 1) return 'storm';
    if (scene === 3 && line === 'lantern') return 'storm';
    if (scene === 4 || scene === 5) return 'cabin';
    if (scene === 6) return line === 'page' || line === 'wrong' ? 'morning' : 'dream';
    return 'world';
}

function localLoop(buffer, frequency, destination, rate = 1) {
    const filter = Snd.flt('lowpass', frequency, .7);
    const level = Snd.g(0);
    const source = Snd.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = rate;
    source.connect(filter).connect(level).connect(destination);
    source.start();
    return { source, filter, level };
}

export function createStageAudio() {
    let cue, mode, source, rain, swell, close, nextDetail = 0, humAnchor, humNote = -1;
    let theme, themePending = false, waitingVoice = false, speechActive = false;
    const speech = window.speechSynthesis;
    const input = new AbortController();

    function setLevels() {
        if (!source) return;
        const cabin = mode === 'cabin';
        Snd.P(Snd.amb.gain, mode === 'world' ? Snd.ambientLevel : 0, .22);
        Snd.P(rain.level.gain, mode === 'storm' ? .69 : cabin ? .26 : 0, .35);
        Snd.P(rain.filter.frequency, cabin ? 1700 : 5000, .35);
        Snd.P(swell.level.gain, mode === 'storm' ? .38 : mode === 'dream' ? .56 : 0, .55);
        Snd.P(close.gain, cue.scene === 3 && HUM_LINES.has(cue.line) ? 1 : 0, .08);
    }

    function speak() {
        if (!waitingVoice || !speech || !cue?.text) return;
        waitingVoice = false;
        const voice = new SpeechSynthesisUtterance(cue.text);
        voice.lang = cue.lang === 'zh' ? 'zh-CN' : 'en-US';
        const available = speech.getVoices().filter(item => item.lang.slice(0, 2).toLowerCase() === cue.lang);
        voice.voice = available.find(item => /Daniel|Alex|Rocko|Tingting|Yunxi|Kangkang/i.test(item.name)) || null;
        voice.rate = .76;
        voice.pitch = .63;
        voice.volume = Math.min(1, (Snd.ambientLevel ?? .8) * 1.1);
        voice.onend = voice.onerror = () => { speechActive = false; };
        speechActive = true;
        speech.speak(voice);
    }

    function startTheme(elapsed) {
        if (themePending || (theme && !theme.paused)) return;
        if (!theme) {
            theme = new Audio(THEME);
            theme.preload = 'none';
            theme.volume = 0;
        }
        if (elapsed > .35) theme.currentTime = elapsed;
        themePending = true;
        theme.play().catch(error => {
            if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') console.warn('Story title audio', error);
        }).finally(() => { themePending = false; });
    }

    function unlock() {
        if (!cue) return;
        if (Snd.ctx?.state !== 'running') activateVoyageAudio();
        if (!source && Snd.ready) {
            source = Snd.g(.66 * (Snd.ambientLevel ?? 1));
            source.connect(Snd.master);
            close = Snd.g(0);
            close.connect(source);
            rain = localLoop(Snd.seaRainHeavy.buffer, 5000, source);
            swell = localLoop(Snd.brown, 760, source, .86);
        }
        setLevels();
        speak();
        if (cue.line === 'title') startTheme(cue.elapsed / 1000);
    }

    window.addEventListener('pointerdown', unlock, { capture: true, signal: input.signal });
    window.addEventListener('keydown', unlock, { capture: true, signal: input.signal });
    window.addEventListener('pointerup', unlock, { capture: true, signal: input.signal });

    function show(next) {
        const change = next.line !== cue?.line;
        const languageChange = next.lang !== cue?.lang;
        const previousMode = mode;
        cue = next;
        mode = audioMode(cue.scene, cue.line);
        if (mode !== previousMode) nextDetail = 0;
        if (change && cue.line !== 'title') theme?.pause();
        if ((change || languageChange) && (speechActive || waitingVoice)) {
            speech?.cancel();
            speechActive = waitingVoice = false;
        }
        if ((change || languageChange) && DREAM_LINES.has(cue.line)) waitingVoice = true;
        if (Snd.ctx?.state === 'running') unlock();
        else if (cue.line === 'title') startTheme(cue.elapsed / 1000);
        setLevels();
    }

    function details(now, t) {
        const wave = .5 + .5 * Math.sin(now * (mode === 'dream' ? 1.06 : 2.1));
        if (mode === 'storm' || mode === 'dream') {
            const base = mode === 'dream' ? .22 + .15 * wave : t > .45 || cue.line !== 'black' ? .17 + .19 * wave : 0;
            Snd.P(swell.level.gain, base, .17);
        }
        if (now < nextDetail) return;
        if (mode === 'storm' && (cue.line !== 'black' || t > .69)) {
            Snd.burst(Snd.pink, now, .42, 725, .7, .13, 'lowpass', source, .025, 270);
            if (cue.scene === 1) {
                Snd.tone(now + .13, .21, 186, 84, .052, source, 'triangle');
                Snd.tone(now + .33, .10, 430, 200, .045, source, 'triangle');
            }
            nextDetail = now + .67 + Math.random() * .7;
        } else if (mode === 'cabin') {
            Snd.burst(Snd.pink, now, .065, 2200, 1.7, .055, 'bandpass', source, .002);
            if (cue.line === 'fire') Snd.burst(Snd.brown, now + .12, .2, 720, 1.4, .16, 'bandpass', source);
            if (cue.line === 'log' && (t < 4.68 || t > 7.02 && t < 8.35)) {
                Snd.burst(Snd.white, now + .13, .18, 2900, 1.2, .023, 'bandpass', source, .002);
            }
            nextDetail = now + .26 + Math.random() * .64;
        } else if (mode === 'dream') {
            Snd.tone(now, .62, 81, 56, .055, source, 'triangle', .086);
            Snd.burst(Snd.brown, now + .13, .76, 840, .8, .18, 'lowpass', source, .05, 230);
            nextDetail = now + 1.9 + Math.random() * 1.3;
        }
    }

    function tick(time, progress) {
        if (!cue) return;
        if (!source && Snd.ctx?.state === 'running') unlock();
        if (cue.line === 'title' && theme) {
            theme.volume = Math.min(.73, 2.5 * progress, 4 * (1 - progress));
        }
        if (!source || Snd.ctx.state !== 'running') return;
        const now = Snd.ctx.currentTime;
        Snd.P(source.gain, .66 * Snd.ambientLevel, .08);
        details(now, time);
        if (cue.scene === 3 && HUM_LINES.has(cue.line)) {
            if (humAnchor === undefined) humAnchor = now;
            const phase = (now - humAnchor) % HUM_LENGTH;
            const note = Math.floor(phase / .54);
            if (note !== humNote) {
                humNote = note;
                const pitch = MOTIF[note];
                Snd.tone(now, .49, pitch * .97, pitch, .107, close, 'sine', .11);
                Snd.tone(now, .47, pitch * 2.01, pitch * 2, .042, close, 'sine', .12);
                Snd.tone(now, .44, pitch * 3, pitch * 3, .017, close, 'sine', .14);
            }
        }
    }

    function dispose() {
        input.abort();
        theme?.pause();
        theme?.removeAttribute('src');
        theme?.load();
        if (speechActive) speech?.cancel();
        if (source) {
            for (const bed of [rain, swell]) {
                bed.source.stop();
                bed.source.disconnect();
                bed.filter.disconnect();
                bed.level.disconnect();
            }
            close.disconnect();
            source.disconnect();
            Snd.P(Snd.amb.gain, Snd.ambientLevel, .15);
        }
    }
    return { show, tick, dispose };
}
