import { animate } from 'motion';
import { state } from '../state/store.js';
import { els } from './elements.js';
import { prefersReducedMotion } from './motion.js';

const KAABA_LAT = 21.4225;
const KAABA_LNG = 39.8262;
const DIRECTIONS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

let currentNeedleAngle = 0;
let currentDialAngle = 0;
let needleAnim = null;
let dialAnim = null;
let smoothedHeading = null;
let wasAligned = false;
let orientationBound = false;
let refreshSpinDeg = 0;

function rotateElementTo(el, currentAngle, targetAngle, animRefSetter, existingAnim, duration = 0.25) {
  const delta = ((targetAngle - currentAngle + 540) % 360) - 180;
  const nextAngle = currentAngle + delta;

  if (existingAnim) existingAnim.stop();

  if (prefersReducedMotion()) {
    el.style.transform = `rotate(${nextAngle}deg)`;
    animRefSetter(null);
    return nextAngle;
  }

  const anim = animate(
    el,
    { rotate: nextAngle },
    { type: 'spring', bounce: 0.08, duration }
  );
  animRefSetter(anim);
  return nextAngle;
}

function rotateNeedleTo(targetAngle, duration = 0.25) {
  currentNeedleAngle = rotateElementTo(
    els.qiblaNeedleGroup,
    currentNeedleAngle,
    targetAngle,
    (a) => { needleAnim = a; },
    needleAnim,
    duration
  );
}

function rotateDialTo(targetAngle, duration = 0.25) {
  if (!els.qiblaDialGroup) return;
  currentDialAngle = rotateElementTo(
    els.qiblaDialGroup,
    currentDialAngle,
    targetAngle,
    (a) => { dialAnim = a; },
    dialAnim,
    duration
  );
}

function setAlignedState(aligned) {
  if (els.qiblaAlignedBadge) {
    els.qiblaAlignedBadge.classList.toggle('hidden', !aligned);
  }
  if (els.qiblaOuterRing) {
    els.qiblaOuterRing.classList.toggle('text-emerald-600', aligned);
    els.qiblaOuterRing.classList.toggle('dark:text-goldWarm', aligned);
    els.qiblaOuterRing.classList.toggle('text-emerald-900/15', !aligned);
    els.qiblaOuterRing.classList.toggle('dark:text-goldWarm/25', !aligned);
  }
  if (aligned && !wasAligned && navigator.vibrate) {
    try { navigator.vibrate(25); } catch {}
  }
  wasAligned = aligned;
}

function computeDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function updateQibla() {
  const kaabaLat = (KAABA_LAT * Math.PI) / 180;
  const kaabaLng = (KAABA_LNG * Math.PI) / 180;
  const userLat = (state.location.lat * Math.PI) / 180;
  const userLng = (state.location.lng * Math.PI) / 180;

  const dLng = kaabaLng - userLng;
  const y = Math.sin(dLng);
  const x = Math.cos(userLat) * Math.tan(kaabaLat) - Math.sin(userLat) * Math.cos(dLng);
  const bearing = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  state.qiblaBearing = bearing;

  const cardinal = DIRECTIONS[Math.round(bearing / 22.5) % 16];
  const distKm = Math.round(computeDistanceKm(state.location.lat, state.location.lng, KAABA_LAT, KAABA_LNG));

  els.qiblaDegrees.textContent = `${bearing.toFixed(1)}°`;
  els.qiblaCardinal.textContent = cardinal;
  if (els.qiblaDistance) {
    els.qiblaDistance.textContent = `${distKm.toLocaleString()} km to Kaaba, Mecca`;
  }

  if (!state.liveCompassActive) {
    setAlignedState(false);
    rotateDialTo(0, 0.45);
    rotateNeedleTo(bearing, 0.45);
  }
}

function getScreenAngle() {
  if (window.screen?.orientation && typeof window.screen.orientation.angle === 'number') {
    return window.screen.orientation.angle;
  }
  return typeof window.orientation === 'number' ? window.orientation : 0;
}

function handleDeviceOrientation(event) {
  let rawHeading = null;
  if (typeof event.webkitCompassHeading === 'number' && !Number.isNaN(event.webkitCompassHeading)) {
    rawHeading = event.webkitCompassHeading;
  } else if (typeof event.alpha === 'number' && !Number.isNaN(event.alpha)) {
    // Prefer absolute heading on Android; adjust for screen rotation
    if (event.type === 'deviceorientation' && event.absolute !== true && 'ondeviceorientationabsolute' in window) {
      return;
    }
    rawHeading = (360 - event.alpha + getScreenAngle() + 360) % 360;
  }

  if (rawHeading === null || Number.isNaN(rawHeading)) return;

  // Circular low-pass filter to reduce magnetometer jitter
  if (smoothedHeading === null) {
    smoothedHeading = rawHeading;
  } else {
    const delta = ((rawHeading - smoothedHeading + 540) % 360) - 180;
    smoothedHeading = (smoothedHeading + delta * 0.25 + 360) % 360;
  }

  const relativeQibla = (state.qiblaBearing - smoothedHeading + 360) % 360;
  const offBy = Math.min(relativeQibla, 360 - relativeQibla);
  const aligned = offBy <= 5;

  setAlignedState(aligned);
  rotateDialTo(-smoothedHeading, 0.18);
  rotateNeedleTo(relativeQibla, 0.18);

  const headingDeg = Math.round(smoothedHeading);
  els.compassStatusText.textContent = aligned
    ? `Aligned with Qibla (${Math.round(state.qiblaBearing)}°) • Heading: ${headingDeg}°`
    : `Live compass active • Phone heading: ${headingDeg}°`;
}

function attachOrientationListeners() {
  if (orientationBound) return;
  if ('ondeviceorientationabsolute' in window) {
    window.addEventListener('deviceorientationabsolute', handleDeviceOrientation, true);
  }
  window.addEventListener('deviceorientation', handleDeviceOrientation, true);
  orientationBound = true;
}

function detachOrientationListeners() {
  if (!orientationBound) return;
  window.removeEventListener('deviceorientationabsolute', handleDeviceOrientation, true);
  window.removeEventListener('deviceorientation', handleDeviceOrientation, true);
  orientationBound = false;
}

export async function enableLiveCompass() {
  if (!window.DeviceOrientationEvent) {
    els.compassStatusText.textContent = 'Compass sensor not available on this device. Using static bearing.';
    return;
  }

  try {
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      const perm = await DeviceOrientationEvent.requestPermission();
      if (perm !== 'granted') {
        els.compassStatusText.textContent = 'Compass permission denied. Showing static bearing.';
        return;
      }
    }
    smoothedHeading = null;
    wasAligned = false;
    attachOrientationListeners();
    state.liveCompassActive = true;
    els.compassBtnLabel.textContent = 'Live Compass Active';
    els.compassStatusText.textContent = 'Hold your phone flat and rotate to align the Kaaba arrow.';
  } catch {
    els.compassStatusText.textContent = 'Unable to access compass sensor. Showing static bearing.';
  }
}

/** Recalibrate the Qibla compass, reset smoothing, and optionally refresh GPS bearing. */
export function refreshCompass() {
  if (els.refreshCompassIcon) {
    refreshSpinDeg += 360;
    els.refreshCompassIcon.style.transform = `rotate(${refreshSpinDeg}deg)`;
  }

  smoothedHeading = null;
  wasAligned = false;
  setAlignedState(false);

  if (state.liveCompassActive) {
    detachOrientationListeners();
    attachOrientationListeners();
  }

  if (navigator.geolocation) {
    els.compassStatusText.textContent = 'Refreshing Qibla bearing...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.location = {
          ...state.location,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        updateQibla();
        els.compassStatusText.textContent = state.liveCompassActive
          ? 'Compass recalibrated with current GPS. Hold phone flat.'
          : 'Qibla bearing refreshed from current GPS.';
      },
      () => {
        updateQibla();
        els.compassStatusText.textContent = state.liveCompassActive
          ? 'Compass sensor recalibrated. Hold phone flat.'
          : 'Qibla bearing refreshed.';
      },
      { enableHighAccuracy: true, timeout: 4500, maximumAge: 0 }
    );
  } else {
    updateQibla();
    els.compassStatusText.textContent = state.liveCompassActive
      ? 'Compass sensor recalibrated. Hold phone flat.'
      : 'Qibla bearing refreshed.';
  }
}
