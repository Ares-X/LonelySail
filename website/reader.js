(() => {
  const index = document.querySelector('.reader-index');
  if (!index) return;
  const details = index.querySelector('details');
  const compact = matchMedia('(max-width: 650px)');
  const fitIndex = () => { details.open = !compact.matches; };
  fitIndex();
  compact.addEventListener('change', fitIndex);
  const links = [...index.querySelectorAll('a[href^="#"]')];
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));
  let scheduled = false;
  function showPosition() {
    scheduled = false;
    const threshold = Math.min(190, innerHeight / 3);
    let active = 0;
    for (let i = 1; i < sections.length; i++) {
      if (sections[i].getBoundingClientRect().top > threshold) break;
      active = i;
    }
    if (scrollY > 0 && Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight) active = links.length - 1;
    links.forEach((link, i) => {
      if (i === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  function onScroll() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(showPosition);
  }
  addEventListener('scroll', onScroll, {passive:true});
  addEventListener('resize', onScroll);
  showPosition();
})();
