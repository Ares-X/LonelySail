(() => {
  const player = document.getElementById('album-player');
  if (!player) return;

  const audio = player.querySelector('audio');
  const modeButton = player.querySelector('[data-album-playback]');
  const modeMenu = document.getElementById('album-playback-choices');
  const modeChoices = [...modeMenu.querySelectorAll('[data-mode-choice]')];
  const modeIcons = [...modeButton.querySelectorAll('[data-mode-icon]')];
  const title = document.getElementById('album-current-title');
  const status = player.querySelector('[role="status"]');
  const lyrics = player.querySelector('[data-album-lyrics]');
  const cueBody = lyrics.querySelector('[data-album-cue]');
  const cueReserve = lyrics.querySelector('[data-album-cue-reserve]');
  const timelines = JSON.parse(player.querySelector('[data-album-cues]').content.textContent);
  const translate = lyrics.hasAttribute('data-translation');
  const buttons = [...document.querySelectorAll('button[data-track-audio]')];
  let playbackMode = 'sequential';
  let active = null;
  let attempt = 0;
  let failed = false;
  const downloads = new Map();
  const parallelDownloads = 3;
  let downloading = 0;
  let restoreTime = null;
  let lines = [];
  let shown = null;

  function cueLine(cue) {
    const line = document.createElement('p');
    const original = document.createElement('span');
    original.lang = 'en';
    original.textContent = cue.en;
    line.append(original);
    if (translate) {
      const translation = document.createElement('span');
      translation.lang = 'zh-Hans';
      translation.textContent = cue.zh;
      line.append(translation);
    }
    return line;
  }

  function updateCueTabStop() {
    // An exceptional wrapped cue can be read with arrow keys. A normal cue adds no tab stop.
    if ((cueBody.firstElementChild?.offsetHeight ?? 0) > cueBody.clientHeight) cueBody.tabIndex = 0;
    else if (document.activeElement === cueBody) cueBody.tabIndex = -1;
    else cueBody.removeAttribute('tabindex');
  }
  cueBody.addEventListener('blur', updateCueTabStop);
  if (typeof ResizeObserver === 'function') {
    const layout = new ResizeObserver(() => { updateCueTabStop(); positionModeMenu(); });
    layout.observe(cueBody);
    layout.observe(player);
  }

  function positionModeMenu() {
    if (modeMenu.hidden) return;
    const anchor = modeButton.getBoundingClientRect();
    const view = window.visualViewport;
    const edge = 8;
    const left = (view?.offsetLeft ?? 0) + edge;
    const top = (view?.offsetTop ?? 0) + edge;
    const right = left + (view?.width ?? window.innerWidth) - 2 * edge;
    const bottom = top + (view?.height ?? window.innerHeight) - 2 * edge;
    const above = anchor.top - top - edge;
    const below = bottom - anchor.bottom - edge;
    modeMenu.style.maxHeight = Math.max(0, above >= below ? above : below) + 'px';
    modeMenu.style.maxWidth = Math.max(0, right - left) + 'px';
    const size = modeMenu.getBoundingClientRect();
    modeMenu.style.left = Math.max(left, Math.min(right - size.width, anchor.right - size.width)) + 'px';
    modeMenu.style.top = Math.max(top, above >= below ? anchor.top - edge - size.height : anchor.bottom + edge) + 'px';
  }

  function showModeMenu(choice = modeChoices.find(option => option.dataset.modeChoice === playbackMode)) {
    modeMenu.hidden = false;
    modeButton.setAttribute('aria-expanded', 'true');
    positionModeMenu();
    choice?.focus({preventScroll:true});
  }

  function hideModeMenu(returnFocus = false) {
    if (modeMenu.hidden) return;
    modeMenu.hidden = true;
    modeButton.setAttribute('aria-expanded', 'false');
    if (returnFocus) modeButton.focus({preventScroll:true});
  }

  modeButton.addEventListener('click', () => {
    if (modeMenu.hidden) showModeMenu();
    else hideModeMenu(true);
  });
  modeButton.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    showModeMenu(event.key === 'ArrowUp' ? modeChoices.at(-1) : undefined);
  });
  for (const choice of modeChoices) choice.addEventListener('click', () => {
    playbackMode = choice.dataset.modeChoice;
    for (const option of modeChoices) option.setAttribute('aria-checked', String(option === choice));
    for (const icon of modeIcons) icon.toggleAttribute('hidden', icon.dataset.modeIcon !== playbackMode);
    modeButton.setAttribute('aria-label', modeButton.dataset.modeLabel + ': ' + choice.textContent.trim());
    hideModeMenu(true);
  });
  modeMenu.addEventListener('keydown', event => {
    if (event.key === 'Tab') {
      hideModeMenu(true); // The browser continues the tab sequence from the toggle.
      return;
    }
    const current = modeChoices.indexOf(document.activeElement);
    const count = modeChoices.length;
    const next = {
      ArrowDown:(current + 1) % count, ArrowUp:(current + count - 1) % count, Home:0, End:count - 1
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    modeChoices[next].focus({preventScroll:true});
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || modeMenu.hidden) return;
    event.preventDefault();
    hideModeMenu(true);
  });
  document.addEventListener('pointerdown', event => {
    if (!modeMenu.contains(event.target) && !modeButton.contains(event.target)) hideModeMenu();
  });
  window.addEventListener('resize', positionModeMenu);
  window.visualViewport?.addEventListener('resize', positionModeMenu);
  window.visualViewport?.addEventListener('scroll', positionModeMenu);
  player.addEventListener('scroll', positionModeMenu);

  function showCue(cue) {
    if (shown === cue) return;
    shown = cue;
    cueBody.replaceChildren(...(cue ? [cueLine(cue)] : []));
    cueBody.scrollTop = 0;
    updateCueTabStop();
  }

  function setLyrics(nextLines) {
    lines = nextLines;
    showCue(null);
    // Stack copies invisibly so the longest wrapped cue reserves the space once,
    // without moving audio controls during playback or clipping either language.
    cueReserve.replaceChildren(...lines.map(cueLine));
    lyrics.hidden = !lines.length;
  }

  function syncLyrics() {
    // A full-copy swap briefly resets currentTime while the same song loads again.
    // Keep its current lyric until the replacement restores the saved position.
    if (!active || !lines.length || failed || restoreTime !== null ||
        audio.currentSrc !== audio.src || audio.readyState < HTMLMediaElement.HAVE_METADATA) return;
    showCue(lines.find(cue => cue.start <= audio.currentTime && audio.currentTime < cue.end) ?? null);
  }

  function refresh() {
    if (!active) return;
    const playing = !audio.paused && !audio.ended && !failed;
    active.classList.toggle('is-playing', playing);
    active.setAttribute('aria-label', playing ? active.dataset.pauseLabel : active.dataset.playLabel);
  }

  function showError() {
    if (!active) return;
    failed = true;
    status.textContent = player.dataset.error;
    showCue(null);
    refresh();
  }

  function completeTrackUrl() {
    return downloads.get(active)?.url || '';
  }

  function startPlayback() {
    const current = attempt, source = audio.src;
    // Swapping to the complete copy can reject the old native play() while the new one succeeds.
    audio.play().catch(() => { if (current === attempt && audio.src === source) showError(); });
  }

  function useCompleteTrack(resume) {
    const completeUrl = completeTrackUrl();
    if (!completeUrl || audio.src === completeUrl) return false;
    restoreTime = audio.currentTime;
    audio.src = completeUrl;
    if (resume) startPlayback();
    return true;
  }

  function pumpDownloads() {
    // Prefer the selected song when a slot opens; never wait for this queue to play.
    while (downloading < parallelDownloads) {
      const button = active && !downloads.has(active) ? active : buttons.find(item => !downloads.has(item));
      if (!button) break;
      downloadTrack(button);
    }
  }

  function downloadTrack(button) {
    const entry = {url:'', failed:false};
    downloads.set(button, entry);
    downloading++;
    // Read every immutable MP3 to EOF in the background. Native audio remains
    // a separate streaming source, so neither this song nor the album gates play().
    fetch(button.dataset.trackAudio, {cache:'force-cache', priority:'low'})
      .then(response => {
        if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('audio/mpeg')) {
          throw Error('Expected a complete OST MP3 response');
        }
        return response.blob();
      })
      .then(blob => {
        // Retain compressed copies for the lifetime of this album page.
        entry.url = URL.createObjectURL(blob);
        if (active === button && !audio.paused && !audio.ended &&
            audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
          useCompleteTrack(true);
        }
      })
      .catch(() => {
        // A failed prefetch does not interrupt native audio or block other songs.
        entry.failed = true;
      })
      .finally(() => {
        downloading--;
        pumpDownloads();
      });
  }

  function selectTrack(button) {
    attempt++;
    const replace = active !== button || failed || !!audio.error;
    if (active !== button) {
      audio.pause();
      refresh();
      restoreTime = null;
      active = button;
      setLyrics(timelines[button.dataset.trackId] ?? []);
      title.textContent = button.dataset.trackName;
      player.hidden = false;
      document.body.classList.add('album-has-player');
    }
    failed = false;
    status.textContent = '';
    if (replace) {
      restoreTime = null;
      audio.src = completeTrackUrl() || button.dataset.trackAudio;
    } else {
      useCompleteTrack(false);
    }
    // Call inside the click handler, before awaiting anything, for Safari's user gesture.
    startPlayback();
    if (downloads.get(button)?.failed) downloads.delete(button);
    pumpDownloads();
  }

  for (const button of buttons) {
    button.hidden = false;
    button.addEventListener('click', () => {
      if (active === button && !audio.paused && !audio.ended && !failed) {
        attempt++;
        audio.pause();
        refresh();
        return;
      }
      selectTrack(button);
    });
  }

  for (const event of ['play', 'playing', 'pause']) audio.addEventListener(event, refresh);
  audio.addEventListener('ended', () => {
    refresh();
    // Changing source can leave a queued event from the previous track.
    if (!active || failed || !audio.ended || audio.currentSrc !== audio.src) return;
    if (playbackMode === 'repeat-one') {
      attempt++;
      const completeUrl = completeTrackUrl();
      if (completeUrl && audio.src !== completeUrl) {
        // Start the full local copy at zero, not at the old stream's end position.
        audio.src = completeUrl;
      } else {
        audio.currentTime = 0;
      }
      showCue(null);
      startPlayback();
      syncLyrics();
      return;
    }
    const index = buttons.indexOf(active);
    const step = playbackMode === 'shuffle' ? 1 + Math.floor(Math.random() * (buttons.length - 1)) : 1;
    selectTrack(buttons[(index + step) % buttons.length]);
  });
  audio.addEventListener('waiting', () => {
    if (!audio.paused) useCompleteTrack(true);
  });
  audio.addEventListener('seeking', () => {
    syncLyrics();
    useCompleteTrack(!audio.paused);
  });
  audio.addEventListener('loadedmetadata', () => {
    // An event queued by the old stream must not consume the saved position.
    const completeUrl = completeTrackUrl();
    if (restoreTime !== null && audio.src === completeUrl && audio.currentSrc === completeUrl) {
      audio.currentTime = restoreTime;
      restoreTime = null;
    }
    syncLyrics();
  });
  for (const event of ['timeupdate', 'seeked', 'playing', 'pause']) audio.addEventListener(event, syncLyrics);
  audio.addEventListener('error', () => { if (audio.error) showError(); });
  player.querySelector('[data-album-close]').addEventListener('click', () => {
    if (!active) return;
    const previous = active;
    hideModeMenu();
    attempt++;
    audio.pause();
    refresh();
    active = null;
    setLyrics([]);
    audio.removeAttribute('src');
    audio.load();
    restoreTime = null;
    player.hidden = true;
    document.body.classList.remove('album-has-player');
    previous.focus();
  });

  // Start the entire album automatically, without assigning a media source or autoplaying.
  pumpDownloads();
})();
