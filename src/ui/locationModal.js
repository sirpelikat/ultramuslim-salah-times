import { animate } from 'motion';
import { els } from './elements.js';
import { computeVelocity, prefersReducedMotion, project, rubberband, springTo } from './motion.js';

let isOpen = false;
let sheetAnim = null;
let backdropAnim = null;
let currentDragY = 0;

export function isLocationModalOpen() {
  return isOpen;
}

export function openLocationModal() {
  if (isOpen) return;
  isOpen = true;
  currentDragY = 0;

  if (sheetAnim) sheetAnim.stop();
  if (backdropAnim) backdropAnim.stop();

  els.locationModal.classList.remove('hidden');
  els.locationModal.classList.add('flex');

  const isMobile = window.innerWidth < 640;

  if (prefersReducedMotion()) {
    els.locationSheet.style.transform = 'none';
    backdropAnim = animate(els.locationBackdrop, { opacity: [0, 1] }, { duration: 0.16, ease: 'easeOut' });
    sheetAnim = animate(els.locationSheet, { opacity: [0, 1] }, { duration: 0.16, ease: 'easeOut' });
    return;
  }

  backdropAnim = animate(els.locationBackdrop, { opacity: [0, 1] }, { duration: 0.22, ease: [0.23, 1, 0.32, 1] });

  if (isMobile) {
    els.locationSheet.style.opacity = '1';
    els.locationSheet.style.transform = 'translateY(100%)';
    sheetAnim = springTo(els.locationSheet, { y: 0 }, { bounce: 0, duration: 0.36 });
  } else {
    els.locationSheet.style.opacity = '0';
    els.locationSheet.style.transform = 'scale(0.95)';
    sheetAnim = springTo(els.locationSheet, { opacity: 1, scale: 1 }, { bounce: 0, duration: 0.3 });
  }
}

export function closeLocationModal(velocityY = 0) {
  if (!isOpen) return;
  isOpen = false;

  if (sheetAnim) sheetAnim.stop();
  if (backdropAnim) backdropAnim.stop();

  const isMobile = window.innerWidth < 640;

  if (prefersReducedMotion()) {
    backdropAnim = animate(els.locationBackdrop, { opacity: 0 }, { duration: 0.14, ease: 'easeOut' });
    sheetAnim = animate(els.locationSheet, { opacity: 0 }, { duration: 0.14, ease: 'easeOut' });
    sheetAnim.finished.then(() => {
      if (!isOpen) {
        els.locationModal.classList.add('hidden');
        els.locationModal.classList.remove('flex');
      }
    });
    return;
  }

  backdropAnim = animate(els.locationBackdrop, { opacity: 0 }, { duration: 0.2, ease: [0.23, 1, 0.32, 1] });

  if (isMobile) {
    const sheetHeight = els.locationSheet.offsetHeight || 420;
    sheetAnim = animate(
      els.locationSheet,
      { y: sheetHeight },
      { type: 'spring', bounce: 0, duration: 0.32, velocity: velocityY }
    );
  } else {
    sheetAnim = animate(
      els.locationSheet,
      { opacity: 0, scale: 0.95 },
      { duration: 0.18, ease: [0.23, 1, 0.32, 1] }
    );
  }

  sheetAnim.finished.then(() => {
    if (!isOpen) {
      els.locationModal.classList.add('hidden');
      els.locationModal.classList.remove('flex');
      els.locationSheet.style.transform = '';
      els.locationSheet.style.opacity = '';
    }
  });
}

/** 1:1 Pointer Events drag-to-dismiss with rubber-banding and momentum projection. */
export function initLocationSheetGestures() {
  const sheet = els.locationSheet;
  let dragging = false;
  let startY = 0;
  let samples = [];

  sheet.addEventListener('pointerdown', (e) => {
    if (window.innerWidth >= 640) return;
    // Allow scrolling inside cityPresetsGrid without hijacking
    if (e.target.closest('#cityPresetsGrid') || e.target.closest('input, button, select')) return;

    dragging = true;
    if (sheetAnim) sheetAnim.stop();
    sheet.setPointerCapture(e.pointerId);
    startY = e.clientY - currentDragY;
    samples = [{ v: currentDragY, t: performance.now() }];
  });

  sheet.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const rawY = e.clientY - startY;
    // Rubber-band when pulling past top boundary, 1:1 when dragging down
    currentDragY = rawY < 0 ? rubberband(rawY, 260, 0.45) : rawY;
    sheet.style.transform = `translateY(${currentDragY}px)`;
    samples.push({ v: currentDragY, t: performance.now() });
    if (samples.length > 6) samples.shift();
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    const velocityY = computeVelocity(samples);
    const sheetHeight = sheet.offsetHeight || 420;
    const projectedY = currentDragY + project(velocityY, 0.992);

    if (projectedY > sheetHeight * 0.35 || currentDragY > 120) {
      closeLocationModal(velocityY);
    } else {
      currentDragY = 0;
      sheetAnim = springTo(sheet, { y: 0 }, { bounce: 0.14, duration: 0.36, velocity: velocityY });
    }
  };

  sheet.addEventListener('pointerup', endDrag);
  sheet.addEventListener('pointercancel', endDrag);
}
