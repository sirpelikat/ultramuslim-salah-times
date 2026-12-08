import { animate } from 'motion';
import {
  isNativeAndroid,
  isNativePlatform,
  sendNativeTestNotification,
  stopNativeAlarmSound,
} from '../services/nativeNotifications.js';
import { playPrayerSound, setOnAudioEnd, stopAudio } from '../utils/audio.js';
import { state } from '../state/store.js';
import { els } from './elements.js';
import { computeVelocity, prefersReducedMotion, project, springTo } from './motion.js';

let toastTimeout = null;
let currentAnim = null;
let isToastOpen = false;
let currentY = 0;

export function showToast(title, message, durationMs = 7000) {
  els.toastTitle.textContent = title;
  els.toastMessage.textContent = message;
  els.prayerAlertToast.classList.remove('hidden');

  if (currentAnim) currentAnim.stop();
  isToastOpen = true;
  currentY = 0;

  if (prefersReducedMotion()) {
    els.toastCard.style.transform = 'none';
    currentAnim = animate(els.toastCard, { opacity: [0, 1] }, { duration: 0.16, ease: 'easeOut' });
  } else {
    els.toastCard.style.opacity = '0';
    els.toastCard.style.transform = 'translateY(24px) scale(0.96)';
    currentAnim = springTo(
      els.toastCard,
      { opacity: 1, y: 0, scale: 1 },
      { bounce: 0.12, duration: 0.42 }
    );
  }

  clearTimeout(toastTimeout);
  if (durationMs > 0) {
    toastTimeout = setTimeout(() => hideToast(0, { stopSound: false }), durationMs);
  }
}

export function hideToast(velocityY = 0, { stopSound = true } = {}) {
  if (stopSound) {
    stopAudio();
    stopNativeAlarmSound();
  }
  if (!isToastOpen) return;
  isToastOpen = false;
  clearTimeout(toastTimeout);
  if (currentAnim) currentAnim.stop();

  if (prefersReducedMotion()) {
    currentAnim = animate(els.toastCard, { opacity: 0 }, { duration: 0.14, ease: 'easeOut' });
    currentAnim.finished.then(() => {
      if (!isToastOpen) els.prayerAlertToast.classList.add('hidden');
    });
    return;
  }

  // Symmetric exit through the bottom, inheriting any drag release velocity
  currentAnim = animate(
    els.toastCard,
    { opacity: 0, y: 80, scale: 0.96 },
    { type: 'spring', bounce: 0, duration: 0.3, velocity: velocityY }
  );
  currentAnim.finished.then(() => {
    if (!isToastOpen) {
      els.prayerAlertToast.classList.add('hidden');
      els.toastCard.style.transform = '';
      els.toastCard.style.opacity = '';
    }
  });
}

export function triggerPrayerAlert(title, message, { prayerKey = '', phase = 'during' } = {}) {
  const isAdhan = !state.muted && state.alertSound === 'adhan' && phase === 'during' && prayerKey !== 'Sunrise';
  if (isNativeAndroid()) {
    if (!state.muted) {
      sendNativeTestNotification(title, message, { prayerKey, phase });
    }
    showToast(title, message, isAdhan ? 0 : 7000);
    return;
  }

  playPrayerSound({
    muted: state.muted,
    soundMode: state.alertSound,
    prayerKey,
    phase,
  });
  if (isAdhan) {
    setOnAudioEnd(() => hideToast(0, { stopSound: false }));
  }
  showToast(title, message, isAdhan ? 0 : 7000);
  if (isNativePlatform()) {
    sendNativeTestNotification(title, message, { prayerKey, phase });
  } else if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body: message });
    } catch {}
  }
}

/** Attach 1:1 pointer drag-to-dismiss on the toast card. */
export function initToastGestures() {
  const card = els.toastCard;
  let dragging = false;
  let startY = 0;
  let samples = [];

  card.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    dragging = true;
    if (currentAnim) currentAnim.stop();
    clearTimeout(toastTimeout);
    card.setPointerCapture(e.pointerId);
    startY = e.clientY - currentY;
    samples = [{ v: currentY, t: performance.now() }];
  });

  card.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const rawY = e.clientY - startY;
    // Resist upward drag, track 1:1 downward
    currentY = rawY < 0 ? rawY * 0.25 : rawY;
    card.style.transform = `translateY(${currentY}px)`;
    samples.push({ v: currentY, t: performance.now() });
    if (samples.length > 6) samples.shift();
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    const velocityY = computeVelocity(samples);
    const projectedY = currentY + project(velocityY, 0.99);
    if (projectedY > 42 || currentY > 36) {
      hideToast(velocityY);
    } else {
      currentY = 0;
      currentAnim = springTo(card, { y: 0 }, { bounce: 0.15, duration: 0.34, velocity: velocityY });
      toastTimeout = setTimeout(() => hideToast(0, { stopSound: false }), 5000);
    }
  };

  card.addEventListener('pointerup', endDrag);
  card.addEventListener('pointercancel', endDrag);
}
