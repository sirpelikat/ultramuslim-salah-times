import { animate } from 'motion';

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

/** Staggered entrance for first-load list items (35ms stagger, skipped under reduced-motion). */
export function staggerIn(elements) {
  if (!elements.length) return;
  if (prefersReducedMotion()) {
    elements.forEach(el => {
      el.style.opacity = '1';
      el.style.transform = 'none';
    });
    return;
  }
  elements.forEach((el, i) => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    animate(
      el,
      { opacity: [0, 1], transform: ['translateY(8px)', 'translateY(0px)'] },
      { duration: 0.28, delay: i * 0.035, ease: [0.23, 1, 0.32, 1] }
    );
  });
}
