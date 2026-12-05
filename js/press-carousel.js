const pressCarousel = document.querySelector('[data-press-carousel]');

if (pressCarousel) {
  const viewport = pressCarousel.querySelector('[data-press-viewport]');
  const track = pressCarousel.querySelector('[data-press-track]');
  const previousButton = pressCarousel.querySelector('[data-press-previous]');
  const nextButton = pressCarousel.querySelector('[data-press-next]');
  const status = pressCarousel.querySelector('[data-press-status]');
  const originalCards = [...track.querySelectorAll('[data-press-card]')];
  const total = originalCards.length;

  if (viewport && track && total > 0) {
    const cloneCard = (card, setName) => {
      const clone = card.cloneNode(true);
      clone.dataset.pressClone = setName;
      return clone;
    };

    const beforeClones = originalCards.map((card) => cloneCard(card, 'before'));
    const afterClones = originalCards.map((card) => cloneCard(card, 'after'));
    track.prepend(...beforeClones);
    track.append(...afterClones);

    const allCards = [...track.querySelectorAll('[data-press-card]')];
    let position = total;
    let animating = false;
    let transitionTimer = 0;
    let resizeFrame = 0;
    let pointerActive = false;
    let pointerCaptured = false;
    let dragging = false;
    let suppressClick = false;
    let pointerStartX = 0;
    let dragStartTranslate = 0;
    let currentTranslate = 0;
    let autoScrollTimer = 0;
    const autoScrollDelay = 4000;

    const visibleCount = () => {
      if (window.matchMedia('(max-width: 600px)').matches) return 1;
      if (window.matchMedia('(max-width: 1024px)').matches) return 3;
      return 5;
    };

    const logicalIndex = () => ((position - total) % total + total) % total;

    const cardStep = () => {
      const firstCard = allCards[0];
      if (!firstCard) return 0;
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      return firstCard.offsetWidth + gap;
    };

    const updateAccessibility = () => {
      const visible = visibleCount();
      allCards.forEach((card, index) => {
        const isVisible = index >= position && index < position + visible;
        const link = card.querySelector('a');
        card.setAttribute('aria-hidden', String(!isVisible));
        if (link) link.tabIndex = isVisible ? 0 : -1;
      });
      pressCarousel.dataset.pressPosition = String(position);
      pressCarousel.dataset.pressLogicalIndex = String(logicalIndex());
      pressCarousel.dataset.pressVisible = String(visible);
    };

    const setTransform = (animate = true, translate = -position * cardStep()) => {
      if (!animate) track.classList.add('is-normalizing');
      currentTranslate = translate;
      track.style.transform = `translate3d(${translate}px, 0, 0)`;
      updateAccessibility();
      if (!animate) {
        void track.offsetWidth;
        track.classList.remove('is-normalizing');
      }
    };

    const normalizePosition = () => {
      if (position >= total * 2) {
        position -= total;
        setTransform(false);
      } else if (position < total) {
        position += total;
        setTransform(false);
      }
    };

    const finishTransition = () => {
      if (!animating) return;
      animating = false;
      window.clearTimeout(transitionTimer);
      normalizePosition();
    };

    const announcePosition = () => {
      if (status) status.textContent = `Showing publication ${logicalIndex() + 1} of ${total}.`;
    };

    const moveBy = (direction, announce = true) => {
      if (animating || dragging || total < 2) return;
      position += direction;
      animating = true;
      setTransform(true);
      if (announce) announcePosition();
      window.clearTimeout(transitionTimer);
      transitionTimer = window.setTimeout(finishTransition, 560);
    };

    const stopAutoScroll = () => {
      window.clearTimeout(autoScrollTimer);
      autoScrollTimer = 0;
    };

    const scheduleAutoScroll = () => {
      stopAutoScroll();
      if (total < 2 || document.hidden || pointerActive) return;
      autoScrollTimer = window.setTimeout(() => {
        moveBy(1, false);
        scheduleAutoScroll();
      }, autoScrollDelay);
    };

    previousButton?.addEventListener('click', () => {
      moveBy(-1);
      scheduleAutoScroll();
    });
    nextButton?.addEventListener('click', () => {
      moveBy(1);
      scheduleAutoScroll();
    });

    viewport.addEventListener('keydown', (event) => {
      if (event.target !== viewport) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      moveBy(event.key === 'ArrowLeft' ? -1 : 1);
      scheduleAutoScroll();
    });

    viewport.addEventListener('dragstart', (event) => event.preventDefault());

    viewport.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      stopAutoScroll();
      if (animating) finishTransition();
      pointerActive = true;
      dragging = false;
      pointerStartX = event.clientX;
      dragStartTranslate = -position * cardStep();
      currentTranslate = dragStartTranslate;
      track.classList.add('is-normalizing');
    });

    viewport.addEventListener('pointermove', (event) => {
      if (!pointerActive) return;
      const distance = event.clientX - pointerStartX;
      if (!dragging && Math.abs(distance) > 5) {
        dragging = true;
        viewport.setPointerCapture?.(event.pointerId);
        pointerCaptured = true;
        viewport.classList.add('is-dragging');
      }
      if (!dragging) return;
      if (event.cancelable) event.preventDefault();
      currentTranslate = dragStartTranslate + distance;
      track.style.transform = `translate3d(${currentTranslate}px, 0, 0)`;
    });

    const endPointer = (event, cancelled = false) => {
      if (!pointerActive) return;
      pointerActive = false;
      if (pointerCaptured && viewport.hasPointerCapture?.(event.pointerId)) {
        viewport.releasePointerCapture(event.pointerId);
      }
      pointerCaptured = false;
      viewport.classList.remove('is-dragging');
      track.classList.remove('is-normalizing');
      const distance = event.clientX - pointerStartX;
      const didDrag = dragging;
      dragging = false;

      if (didDrag) {
        suppressClick = true;
        window.setTimeout(() => {
          suppressClick = false;
        }, 0);
      }

      if (!cancelled && Math.abs(distance) >= Math.min(60, viewport.clientWidth * .12)) {
        position += distance < 0 ? 1 : -1;
        announcePosition();
      }

      animating = true;
      void track.offsetWidth;
      setTransform(true);
      window.clearTimeout(transitionTimer);
      transitionTimer = window.setTimeout(finishTransition, 560);
      scheduleAutoScroll();
    };

    viewport.addEventListener('pointerup', (event) => endPointer(event));
    viewport.addEventListener('pointercancel', (event) => endPointer(event, true));

    viewport.addEventListener('click', (event) => {
      if (!suppressClick) return;
      event.preventDefault();
      event.stopPropagation();
    }, true);

    track.addEventListener('transitionend', (event) => {
      if (event.propertyName === 'transform') finishTransition();
    });

    document.addEventListener('visibilitychange', scheduleAutoScroll);

    window.addEventListener('resize', () => {
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        const currentLogicalIndex = logicalIndex();
        position = total + currentLogicalIndex;
        animating = false;
        setTransform(false);
        resizeFrame = 0;
      });
    }, {passive: true});

    setTransform(false);
    pressCarousel.dataset.pressReady = 'true';
    scheduleAutoScroll();
  }
}
