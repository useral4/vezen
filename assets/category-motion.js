(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const entries = new Map();
  const visibleThreshold = .55;
  const revealDuration = 150;
  let desktopActive = null;
  let autoplayBlocked = false;

  function stop(entry) {
    if (!entry) return;
    clearTimeout(entry.hoverTimer);
    clearTimeout(entry.revealTimer);
    entry.hoverTimer = undefined;
    entry.revealTimer = undefined;
    entry.playback = null;
    if (desktopActive === entry) desktopActive = null;
    entry.video.pause();
  }

  function startPlayback(entry) {
    const playback = entry.playback;
    if (!playback || !entry.video.paused) return;
    entry.video.play().catch(error => {
      if (entry.playback !== playback) return;
      if (playback.automatic) {
        if (error.name === 'NotAllowedError') autoplayBlocked = true;
        else entry.failed = true;
      }
      stop(entry);
    });
  }

  function startWhenFirstFrameIsReady(entry) {
    if (!entry.playback || entry.playback.automatic || entry.video.readyState < 2) return;
    if (entry.card.dataset.motion === 'ready') {
      if (!entry.revealTimer) startPlayback(entry);
      return;
    }

    entry.card.dataset.motion = 'ready';
    // Reveal the decoded frame at time zero before advancing the video.
    entry.revealTimer = setTimeout(() => {
      entry.revealTimer = undefined;
      startPlayback(entry);
    }, revealDuration);
  }

  function playVisible() {
    if (finePointer.matches || reducedMotion.matches || document.hidden || autoplayBlocked) return;
    for (const entry of entries.values()) {
      if (entry.visible && !entry.finished && !entry.failed) play(entry, true);
    }
  }

  function play(entry, automatic = false) {
    if (reducedMotion.matches || document.hidden || entry.playback) return;
    if (!automatic) {
      stop(desktopActive);
      desktopActive = entry;
    }
    entry.playback = { automatic };
    const { card, video } = entry;
    const source = automatic ? video.dataset.videoMobile : video.dataset.video;
    video.muted = true;
    video.loop = !automatic;
    if (video.getAttribute('src') !== source) {
      delete card.dataset.motion;
      video.preload = 'auto';
      video.src = source;
    }
    if (automatic) startPlayback(entry);
    else startWhenFirstFrameIsReady(entry);
  }

  function refreshMode() {
    for (const entry of entries.values()) stop(entry);
    playVisible();
  }

  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(changes => {
      for (const change of changes) {
        const entry = entries.get(change.target);
        entry.visible = change.isIntersecting && change.intersectionRatio >= visibleThreshold;
        if (!change.isIntersecting && (!finePointer.matches || !entry.card.matches(':hover'))) stop(entry);
      }
      playVisible();
    }, { threshold: [0, visibleThreshold], rootMargin: '-64px 0px 0px' })
    : null;

  for (const card of document.querySelectorAll('[data-category-motion]')) {
    const link = card.querySelector('.category-tile');
    const video = card.querySelector('video');
    const entry = { card, video, visible: false, finished: false };
    entries.set(card, entry);

    function onPointerInterest(event) {
      if (!finePointer.matches || event.pointerType !== 'mouse' || entry.playback || entry.hoverTimer) return;
      if (card.dataset.motion === 'ready') {
        play(entry);
        return;
      }
      entry.hoverTimer = setTimeout(() => {
        entry.hoverTimer = undefined;
        if (card.matches(':hover')) play(entry);
      }, 75);
    }

    card.addEventListener('pointerenter', onPointerInterest);
    card.addEventListener('pointermove', onPointerInterest);
    card.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'mouse') return;
      clearTimeout(entry.hoverTimer);
      entry.hoverTimer = undefined;
      if (desktopActive === entry && !link.matches(':focus-visible')) stop(entry);
    });
    link.addEventListener('focus', () => {
      if (finePointer.matches && link.matches(':focus-visible')) play(entry);
    });
    link.addEventListener('blur', () => {
      if (desktopActive === entry && !card.matches(':hover')) stop(entry);
    });

    video.addEventListener('loadeddata', () => startWhenFirstFrameIsReady(entry));
    video.addEventListener('canplay', () => startWhenFirstFrameIsReady(entry));
    video.addEventListener('playing', () => {
      if (entry.playback) card.dataset.motion = 'ready';
      else video.pause();
    });
    video.addEventListener('error', () => {
      if (entry.playback?.automatic) entry.failed = true;
      delete card.dataset.motion;
      stop(entry);
    });
    video.addEventListener('ended', () => {
      if (!entry.playback?.automatic) return;
      entry.finished = true;
      stop(entry);
    });
    observer?.observe(card);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      for (const entry of entries.values()) stop(entry);
    } else {
      playVisible();
    }
  });
  reducedMotion.addEventListener('change', refreshMode);
  finePointer.addEventListener('change', refreshMode);
})();
