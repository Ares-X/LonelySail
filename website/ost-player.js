(() => {
  const player = document.getElementById('album-player');
  if (!player) return;

  const audio = player.querySelector('audio');
  const title = document.getElementById('album-current-title');
  const status = player.querySelector('[role="status"]');
  const buttons = [...document.querySelectorAll('button[data-track-audio]')];
  let active = null;
  let attempt = 0;
  let failed = false;
  let download = null;
  let completeUrl = '';
  let restoreTime = null;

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
    refresh();
  }

  function dropDownload() {
    download?.abort();
    download = null;
    if (completeUrl) URL.revokeObjectURL(completeUrl);
    completeUrl = '';
    restoreTime = null;
  }

  function startPlayback() {
    const current = attempt, source = audio.src;
    // Swapping to the complete copy can reject the old native play() while the new one succeeds.
    audio.play().catch(() => { if (current === attempt && audio.src === source) showError(); });
  }

  function useCompleteTrack(resume) {
    if (!completeUrl || audio.src === completeUrl) return false;
    restoreTime = audio.currentTime;
    audio.src = completeUrl;
    if (resume) startPlayback();
    return true;
  }

  function downloadTrack(button) {
    if (download || completeUrl) return;
    const controller = download = new AbortController();
    // Native MP3 playback can start immediately but may stop buffering, even with preload=auto.
    // Consume this separate response to EOF. Keep the live source unless it needs more bytes.
    fetch(button.dataset.trackAudio, {signal:controller.signal, cache:'force-cache', priority:'low'})
      .then(response => {
        if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('audio/mpeg')) {
          throw Error('Expected a complete OST MP3 response');
        }
        return response.blob();
      })
      .then(blob => {
        if (download !== controller) return;
        completeUrl = URL.createObjectURL(blob);
        if (!audio.paused && !audio.ended && audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
          useCompleteTrack(true);
        }
      })
      .catch(() => {
        // A background CORS/network failure must not stop a working native stream.
        if (download === controller) download = null;
      });
  }

  for (const button of buttons) {
    button.hidden = false;
    button.addEventListener('click', () => {
      if (active === button && !audio.paused && !failed) {
        attempt++;
        audio.pause();
        refresh();
        return;
      }
      attempt++;
      const replace = active !== button || failed || !!audio.error;
      if (active !== button) {
        audio.pause();
        refresh();
        dropDownload();
        active = button;
        title.textContent = button.dataset.trackName;
        player.hidden = false;
        document.body.classList.add('album-has-player');
      }
      failed = false;
      status.textContent = '';
      if (!useCompleteTrack(false) && replace) {
        audio.src = completeUrl || button.dataset.trackAudio;
      }
      // Call inside the click handler, before awaiting anything, for Safari's user gesture.
      startPlayback();
      downloadTrack(button);
    });
  }

  for (const event of ['play', 'playing', 'pause', 'ended']) audio.addEventListener(event, refresh);
  audio.addEventListener('waiting', () => {
    if (!audio.paused) useCompleteTrack(true);
  });
  audio.addEventListener('seeking', () => {
    useCompleteTrack(!audio.paused);
  });
  audio.addEventListener('loadedmetadata', () => {
    if (restoreTime === null || audio.src !== completeUrl) return;
    audio.currentTime = restoreTime;
    restoreTime = null;
  });
  audio.addEventListener('error', () => { if (audio.error) showError(); });
  player.querySelector('button').addEventListener('click', () => {
    if (!active) return;
    const previous = active;
    attempt++;
    audio.pause();
    refresh();
    active = null;
    audio.removeAttribute('src');
    audio.load();
    dropDownload();
    player.hidden = true;
    document.body.classList.remove('album-has-player');
    previous.focus();
  });
})();
