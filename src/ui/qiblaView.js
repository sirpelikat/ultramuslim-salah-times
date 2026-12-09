import { animate } from 'motion';
import { state } from '../state/store.js';
import { els } from './elements.js';
import { animateReveal, prefersReducedMotion } from './motion.js';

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
let gpsWatchId = null;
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
    const wasHidden = els.qiblaAlignedBadge.classList.contains('hidden');
    els.qiblaAlignedBadge.classList.toggle('hidden', !aligned);
    if (aligned && wasHidden) {
      animateReveal(els.qiblaAlignedBadge, 4);
    }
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

function updateGpsBadge(status, detail = '') {
  if (!els.qiblaGpsBadge) return;
  const styles = {
    locked: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
    locating: 'bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50',
    fallback: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  };
  const labels = {
    locked: detail ? `Device GPS (${detail})` : 'Device GPS Active',
    locating: 'Acquiring Device GPS...',
    fallback: 'Tap to Use Device GPS',
  };
  els.qiblaGpsBadge.textContent = labels[status] || labels.fallback;
  els.qiblaGpsBadge.className = `pressable text-[11px] font-semibold px-2.5 py-1 rounded-full border ${styles[status] || styles.fallback}`;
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

function getQiblaCoords() {
  if (state.qiblaGps && typeof state.qiblaGps.lat === 'number' && typeof state.qiblaGps.lng === 'number') {
    return state.qiblaGps;
  }
  return state.location;
}

export function updateQibla() {
  const coords = getQiblaCoords();
  const kaabaLat = (KAABA_LAT * Math.PI) / 180;
  const kaabaLng = (KAABA_LNG * Math.PI) / 180;
  const userLat = (coords.lat * Math.PI) / 180;
  const userLng = (coords.lng * Math.PI) / 180;

  const dLng = kaabaLng - userLng;
  const y = Math.sin(dLng);
  const x = Math.cos(userLat) * Math.tan(kaabaLat) - Math.sin(userLat) * Math.cos(dLng);
  const bearing = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  state.qiblaBearing = bearing;

  const cardinal = DIRECTIONS[Math.round(bearing / 22.5) % 16];
  const distKm = Math.round(computeDistanceKm(coords.lat, coords.lng, KAABA_LAT, KAABA_LNG));

  els.qiblaDegrees.textContent = `${bearing.toFixed(1)}°`;
  els.qiblaCardinal.textContent = cardinal;
  if (els.qiblaDistance) {
    els.qiblaDistance.textContent = `${distKm.toLocaleString()} km to Kaaba, Mecca`;
  }

  if (!state.liveCompassActive) {
    setAlignedState(false);
    rotateDialTo(0, 0.36);
    rotateNeedleTo(bearing, 0.36);
  }
}

/** Acquire and watch the device's live GPS location specifically for Qibla accuracy. */
export async function requestQiblaGpsLocation({ onlyIfGranted = false } = {}) {
  if (!navigator.geolocation) {
    updateGpsBadge('fallback');
    return false;
  }

  if (onlyIfGranted) {
    try {
      if (navigator.permissions?.query) {
        const perm = await navigator.permissions.query({ name: 'geolocation' });
        if (perm.state !== 'granted') {
          updateGpsBadge('fallback');
          return false;
        }
      } else {
        updateGpsBadge('fallback');
        return false;
      }
    } catch {
      updateGpsBadge('fallback');
      return false;
    }
  }

  updateGpsBadge('locating');

  const onPosition = (pos) => {
    state.qiblaGps = {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: Math.round(pos.coords.accuracy || 0),
    };
    const accText = state.qiblaGps.accuracy > 0 ? `±${state.qiblaGps.accuracy}m` : '';
    updateGpsBadge('locked', accText);
    updateQibla();
  };

  const onError = () => {
    if (!state.qiblaGps) {
      updateGpsBadge('fallback');
    }
  };

  navigator.geolocation.getCurrentPosition(onPosition, onError, {
    enableHighAccuracy: true,
    timeout: 8000,
    maximumAge: 15000,
  });

  if (gpsWatchId === null) {
    gpsWatchId = navigator.geolocation.watchPosition(onPosition, onError, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 10000,
    });
  }
  return true;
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
    if (event.type === 'deviceorientation' && event.absolute !== true && 'ondeviceorientationabsolute' in window) {
      return;
    }
    rawHeading = (360 - event.alpha + getScreenAngle() + 360) % 360;
  }

  if (rawHeading === null || Number.isNaN(rawHeading)) return;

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
  requestQiblaGpsLocation();

  if (!window.DeviceOrientationEvent) {
    els.compassStatusText.textContent = 'Compass sensor not available on this device. Using GPS static bearing.';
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

/** Recalibrate the Qibla compass, reset smoothing, and refresh live device GPS. */
export function refreshCompass() {
  if (els.refreshCompassIcon && !prefersReducedMotion()) {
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

  if (gpsWatchId !== null && navigator.geolocation) {
    navigator.geolocation.clearWatch(gpsWatchId);
    gpsWatchId = null;
  }

  if (navigator.geolocation) {
    updateGpsBadge('locating');
    els.compassStatusText.textContent = 'Refreshing Qibla bearing with device GPS...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.qiblaGps = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 0),
        };
        const accText = state.qiblaGps.accuracy > 0 ? `±${state.qiblaGps.accuracy}m` : '';
        updateGpsBadge('locked', accText);
        updateQibla();
        els.compassStatusText.textContent = state.liveCompassActive
          ? 'Compass recalibrated with device GPS. Hold phone flat.'
          : 'Qibla bearing refreshed from device GPS.';
      },
      () => {
        updateGpsBadge(state.qiblaGps ? 'locked' : 'fallback');
        updateQibla();
        els.compassStatusText.textContent = state.liveCompassActive
          ? 'Compass sensor recalibrated. Hold phone flat.'
          : 'Qibla bearing refreshed.';
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }
    );
  } else {
    updateGpsBadge('fallback');
    updateQibla();
    els.compassStatusText.textContent = state.liveCompassActive
      ? 'Compass sensor recalibrated. Hold phone flat.'
      : 'Qibla bearing refreshed.';
  }
}
