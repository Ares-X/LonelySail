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

  for (const button of buttons) {
    button.hidden = false;
    button.addEventListener('click', () => {
      if (active === button && !audio.paused && !failed) {
        attempt++;
        audio.pause();
        refresh();
        return;
      }
      const current = ++attempt;
      const replace = active !== button || failed || !!audio.error;
      if (active !== button) {
        audio.pause();
        refresh();
        active = button;
        title.textContent = button.dataset.trackName;
        player.hidden = false;
        document.body.classList.add('album-has-player');
      }
      failed = false;
      status.textContent = '';
      if (replace) audio.src = button.dataset.trackAudio;
      // Call inside the click handler, before awaiting anything, for Safari's user gesture.
      audio.play().catch(() => { if (current === attempt && active === button) showError(); });
    });
  }

  for (const event of ['play', 'playing', 'pause', 'ended']) audio.addEventListener(event, refresh);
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
    player.hidden = true;
    document.body.classList.remove('album-has-player');
    previous.focus();
  });
})();
