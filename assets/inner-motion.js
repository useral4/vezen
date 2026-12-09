(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  const entries = new Map();
  const timelines = [];
  let scheduled = false;

  function load(entry) {
    if (entry.video.hasAttribute('src')) return;
    entry.video.preload = 'auto';
    entry.video.src = entry.video.dataset.src;
  }

  function sync(entry) {
    if (entry.mode === 'scrub') {
      if (reduced.matches) delete entry.tile.dataset.framesActive;
      if (!entry.visible || reduced.matches || document.hidden) return;
      if (entry.sheet?.naturalWidth) {
        entry.tile.dataset.framesActive = '';
      } else if (!entry.sheet) {
        const sheet = new Image();
        entry.sheet = sheet;
        sheet.onload = () => {
          entry.tile.style.setProperty('--motion-sheet', `url("${sheet.src}")`);
          sync(entry);
          scheduleTimelines();
        };
        sheet.src = entry.tile.dataset.frames;
      }
      return;
    }

    const triggered = entry.mode === 'loop' || entry.mode === 'once' || entry.engaged;
    const active = triggered && entry.visible && !reduced.matches && !document.hidden &&
      !entry.finished && !entry.suppressed;
    if (!active) {
      entry.request = undefined;
      entry.video.pause();
      if (entry.mode === 'hover' && !entry.engaged) delete entry.tile.dataset.clipPlaying;
      return;
    }
    if (entry.request || !entry.video.paused || entry.failed) return;
    load(entry);
    if (entry.video.ended) entry.video.currentTime = 0;
    const request = {};
    entry.request = request;
    entry.video.play().catch(() => {
      if (entry.request === request) {
        entry.request = undefined;
        delete entry.tile.dataset.clipPlaying;
      }
    });
  }

  function updateTimelines() {
    scheduled = false;
    for (const { track, progress, steps, entry } of timelines) {
      const { top, bottom, height } = track.getBoundingClientRect();
      const line = window.innerHeight * .42;
      const value = Math.max(0, Math.min(1, (line - top) / Math.max(1, height)));
      if (progress) {
        progress.hidden = value === 0 || bottom < 80;
        progress.style.setProperty('--read-progress', value);
      }
      if (steps.length) {
        const index = Math.min(steps.length - 1, Math.floor(value * steps.length));
        steps.forEach((element, step) => element.toggleAttribute('data-motion-step', step === index));
      }
      if (!entry?.visible || reduced.matches || document.hidden) continue;
      const position = Math.round(value * 11) / 11 * 100;
      entry.tile.style.setProperty('--frame-position', position + '%');
    }
  }

  function scheduleTimelines() {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(updateTimelines);
    }
  }

  const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(changes => {
    for (const change of changes) {
      const entry = entries.get(change.target);
      entry.visible = change.isIntersecting;
      if (!entry.visible && entry.mode === 'loop') entry.finished = false;
      sync(entry);
    }
    scheduleTimelines();
  }, { threshold: .12 }) : null;

  for (const tile of document.querySelectorAll('[data-page-clip]')) {
    const video = tile.querySelector('video');
    const mode = tile.dataset.pageClip;
    const entry = { tile, video, mode, visible: !observer };
    entries.set(tile, entry);
    observer?.observe(tile);
    if (mode === 'scrub') {
      if (!observer) sync(entry);
      continue;
    }
    video.muted = true;
    video.addEventListener('playing', () => {
      if (!entry.request || reduced.matches || document.hidden) video.pause();
      else tile.dataset.clipPlaying = '';
    });
    video.addEventListener('ended', () => {
      entry.request = undefined;
      if (mode === 'once' || mode === 'loop') entry.finished = true;
    });
    video.addEventListener('error', () => {
      entry.failed = true;
      delete tile.dataset.clipPlaying;
    });
    if (mode === 'focus' || mode === 'hover') {
      const host = tile.closest(mode === 'focus' ? '[data-motion-scope]' : '.journal-card');
      if (!host) continue;
      const ambient = entries.get(host.querySelector('.catalog-atmosphere'));
      const update = () => {
        const focus = document.activeElement;
        entry.engaged = mode === 'focus'
          ? host.contains(focus) && focus.matches('input:not([type="checkbox"],[type="hidden"]),textarea')
          : (mouse.matches && host.matches(':hover')) || (host.contains(focus) && focus.matches(':focus-visible'));
        if (ambient) {
          ambient.suppressed = entry.engaged;
          sync(ambient);
        }
        sync(entry);
      };
      host.addEventListener('focusin', update);
      host.addEventListener('focusout', () => queueMicrotask(update));
      if (mode === 'hover') {
        host.addEventListener('pointerenter', update);
        host.addEventListener('pointerleave', update);
      }
    }
    if (!observer) sync(entry);
  }

  for (const host of document.querySelectorAll('[data-motion-timeline]')) {
    const track = host.querySelector('[data-motion-track]');
    if (!track) continue;
    timelines.push({
      track,
      progress: host.querySelector('.article-reading-progress'),
      steps: host.classList.contains('production-timeline') ? [...track.querySelectorAll('li')] : [],
      entry: entries.get(host.querySelector('[data-page-clip="scrub"]')),
    });
  }
  if (timelines.length) {
    addEventListener('scroll', scheduleTimelines, { passive: true });
    addEventListener('resize', scheduleTimelines);
    addEventListener('load', scheduleTimelines);
    scheduleTimelines();
  }
  function refresh() {
    entries.forEach(sync);
    scheduleTimelines();
  }
  document.addEventListener('visibilitychange', refresh);
  reduced.addEventListener('change', refresh);
})();
