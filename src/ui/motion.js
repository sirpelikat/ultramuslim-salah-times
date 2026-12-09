import { animate } from 'motion';

const EASE_OUT = [0.23, 1, 0.32, 1];

export const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Apple's exponential-decay momentum projection (WWDC 2018). */
export function project(initialVelocityPxPerSec, decelerationRate = 0.998) {
  return ((initialVelocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
}

/** Apple's progressive rubber-band resistance past a boundary. */
export function rubberband(overshoot, dimension = 300, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

/** Compute pointer velocity (px/s) from a short timestamped position history. */
export function computeVelocity(samples) {
  if (samples.length < 2) return 0;
  const latest = samples[samples.length - 1];
  const cutoff = latest.t - 80;
  let older = samples[0];
  for (let i = samples.length - 2; i >= 0; i--) {
    older = samples[i];
    if (samples[i].t <= cutoff) break;
  }
  const dt = (latest.t - older.t) / 1000;
  return dt > 0.004 ? (latest.v - older.v) / dt : 0;
}

/**
 * Spring-animate an element with reduced-motion fallback.
 * Uses critically damped (bounce: 0) by default; pass bounce > 0 only for momentum.
 */
export function springTo(el, keyframes, options = {}) {
  if (prefersReducedMotion()) {
    const finalState = {};
    if ('opacity' in keyframes) finalState.opacity = keyframes.opacity;
    return animate(el, finalState, { duration: 0.15, ease: 'easeOut' });
  }
  return animate(el, keyframes, {
    type: 'spring',
    bounce: 0,
    duration: 0.38,
    ...options,
  });
}

/** Staggered entrance for first-load list items (35ms stagger, opacity-only under reduced-motion). */
export function staggerIn(elements) {
  if (!elements.length) return;
  if (prefersReducedMotion()) {
    elements.forEach(el => {
      animate(el, { opacity: [0, 1] }, { duration: 0.15, ease: 'easeOut' });
    });
    return;
  }
  elements.forEach((el, i) => {
    animate(
      el,
      { opacity: [0, 1], transform: ['translateY(8px) scale(0.985)', 'translateY(0px) scale(1)'] },
      { duration: 0.24, delay: i * 0.035, ease: EASE_OUT }
    );
  });
}

/** Staggered first-load entrance for top-level dashboard widgets (45ms stagger, <= 240ms). */
export function animateWidgetsIn(elements) {
  const visible = Array.from(elements).filter((el) => el && el.offsetParent !== null);
  if (!visible.length) return;
  if (prefersReducedMotion()) {
    visible.forEach((el) => animate(el, { opacity: [0, 1] }, { duration: 0.15, ease: 'easeOut' }));
    return;
  }
  visible.forEach((el, i) => {
    animate(
      el,
      { opacity: [0, 1], transform: ['translateY(10px) scale(0.985)', 'translateY(0px) scale(1)'] },
      { duration: 0.24, delay: i * 0.045, ease: EASE_OUT }
    );
  });
}

/** Directional slide + fade when switching mobile tab widgets (200ms, ease-out). */
export function animateTabPanelIn(el, direction = 1) {
  if (!el) return;
  if (prefersReducedMotion()) {
    animate(el, { opacity: [0, 1] }, { duration: 0.14, ease: 'easeOut' });
    return;
  }
  const offset = direction >= 0 ? 12 : -12;
  animate(
    el,
    { opacity: [0, 1], transform: [`translateX(${offset}px)`, 'translateX(0px)'] },
    { duration: 0.2, ease: EASE_OUT }
  );
}

/** Crisp spring confirmation pop when a prayer checkbox is checked off. */
export function animateCheckboxPop(el) {
  if (!el || prefersReducedMotion()) return;
  animate(
    el,
    { transform: ['scale(0.88)', 'scale(1.1)', 'scale(1)'] },
    { duration: 0.24, ease: EASE_OUT }
  );
}

/** Subtle damped bell swing when toggling a prayer reminder ON. */
export function animateBellSwing(el) {
  if (!el || prefersReducedMotion()) return;
  animate(
    el,
    { transform: ['rotate(0deg)', 'rotate(-14deg)', 'rotate(11deg)', 'rotate(-5deg)', 'rotate(0deg)'] },
    { duration: 0.28, ease: EASE_OUT }
  );
}

/** Rare-tier delight pulse when all 5 obligatory prayers are completed. */
export function animateCompletionCelebration(el) {
  if (!el || prefersReducedMotion()) return;
  animate(
    el,
    { transform: ['scale(1)', 'scale(1.08)', 'scale(1)'] },
    { type: 'spring', duration: 0.36, bounce: 0.24 }
  );
}

/** Smooth state-change reveal for badges and conditional inputs (no scale(0)). */
export function animateReveal(el, fromY = 4) {
  if (!el) return;
  if (prefersReducedMotion()) {
    animate(el, { opacity: [0, 1] }, { duration: 0.14, ease: 'easeOut' });
    return;
  }
  animate(
    el,
    { opacity: [0, 1], transform: [`translateY(${fromY}px) scale(0.95)`, 'translateY(0px) scale(1)'] },
    { duration: 0.18, ease: EASE_OUT }
  );
}
