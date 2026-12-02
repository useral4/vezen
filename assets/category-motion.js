(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const fadeDuration = 150;
  let active = null;

  function prepare(entry) {
    const { card, video } = entry;
    if (active !== entry || entry.startTimer || entry.resetTimer ||
        card.hasAttribute('data-motion') || video.seeking || video.readyState < 2) return;

    card.dataset.motion = 'ready';
    // Let the first decoded frame replace the poster before time starts advancing.
    entry.startTimer = setTimeout(() => {
      entry.startTimer = undefined;
      if (active !== entry) return;
      const request = {};
      entry.playRequest = request;
      video.play().catch(() => {
        if (entry.playRequest === request) stop(entry);
      });
    }, fadeDuration);
  }

  function stop(entry) {
    if (!entry) return;
    clearTimeout(entry.intentTimer);
    clearTimeout(entry.startTimer);
    entry.intentTimer = undefined;
    entry.startTimer = undefined;
    entry.playRequest = undefined;
    if (active !== entry) return;

    active = null;
    const { card, video } = entry;
    video.pause();
    delete card.dataset.motion;
    if (!video.currentTime || entry.resetTimer) return;

    // Rewind only after the video is hidden, including when the pointer returns quickly.
    entry.resetTimer = setTimeout(() => {
      entry.resetTimer = undefined;
      if (video.currentTime) video.currentTime = 0;
      else prepare(entry);
    }, fadeDuration + 25);
  }

  function play(entry) {
    if (active === entry || reducedMotion.matches || !finePointer.matches || document.hidden || entry.failed) return;
    stop(active);
    active = entry;
    const { video } = entry;
    if (!video.hasAttribute('src')) {
      video.preload = 'auto';
      video.src = video.dataset.video;
    }
    prepare(entry);
  }

  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(changes => {
      for (const change of changes) {
        if (active?.card === change.target && !change.isIntersecting) stop(active);
      }
    }, { rootMargin: '-64px 0px 0px' })
    : null;

  for (const card of document.querySelectorAll('[data-category-motion]')) {
    const link = card.querySelector('.category-tile');
    const video = card.querySelector('video');
    video.loop = true;
    const entry = { card, video };

    function onPointerInterest(event) {
      if (!finePointer.matches || reducedMotion.matches || event.pointerType !== 'mouse' ||
          active === entry || entry.intentTimer || entry.failed) return;
      entry.intentTimer = setTimeout(() => {
        entry.intentTimer = undefined;
        if (card.matches(':hover')) play(entry);
      }, 65);
    }

    card.addEventListener('pointerenter', onPointerInterest);
    card.addEventListener('pointermove', onPointerInterest);
    card.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse') stop(entry);
    });
    link.addEventListener('focus', () => {
      if (link.matches(':focus-visible')) play(entry);
    });
    link.addEventListener('blur', () => {
      if (!card.matches(':hover')) stop(entry);
    });

    for (const event of ['loadeddata', 'canplay', 'seeked']) {
      video.addEventListener(event, () => prepare(entry));
    }
    video.addEventListener('error', () => {
      entry.failed = true;
      stop(entry);
    });
    observer?.observe(card);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop(active);
  });
  reducedMotion.addEventListener('change', () => stop(active));
  finePointer.addEventListener('change', () => stop(active));
})();
