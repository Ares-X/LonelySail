startVoyageRuntime(() => {
  const source = document.getElementById('offline-game');
  const script = document.createElement('script');
  while (source.firstChild) script.appendChild(source.firstChild);
  source.replaceWith(script);
  if (bootRoot.dataset.boot === 'loading' && !bootRoot.hasAttribute('data-controls-ready'))
    showError('航行程序未完整载入，请重新打开离线文件。');
});
