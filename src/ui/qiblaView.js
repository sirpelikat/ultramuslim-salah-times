import { animate } from 'motion';
import { state } from '../state/store.js';
import { els } from './elements.js';
import { prefersReducedMotion } from './motion.js';

let currentNeedleAngle = 0;
let needleAnim = null;

/** Rotate compass needle along the shortest angular path using a spring. */
function rotateNeedleTo(targetAngle) {
  const delta = ((targetAngle - currentNeedleAngle + 540) % 360) - 180;
  currentNeedleAngle += delta;

  if (needleAnim) needleAnim.stop();

  if (prefersReducedMotion()) {
    els.qiblaNeedleGroup.style.transform = `rotate(${currentNeedleAngle}deg)`;
    return;
  }

  needleAnim = animate(
    els.qiblaNeedleGroup,
    { rotate: currentNeedleAngle },
    { type: 'spring', bounce: 0.15, duration: 0.45 }
  );
}

export function updateQibla() {
  const kaabaLat = (21.4225 * Math.PI) / 180;
  const kaabaLng = (39.8262 * Math.PI) / 180;
  const userLat = (state.location.lat * Math.PI) / 180;
  const userLng = (state.location.lng * Math.PI) / 180;

  const dLng = kaabaLng - userLng;
  const y = Math.sin(dLng);
  const x = Math.cos(userLat) * Math.tan(kaabaLat) - Math.sin(userLat) * Math.cos(dLng);
  const bearing = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  state.qiblaBearing = bearing;

  const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const cardinal = directions[Math.round(bearing / 22.5) % 16];

  els.qiblaDegrees.textContent = `${bearing.toFixed(1)}°`;
  els.qiblaCardinal.textContent = cardinal;
  if (!state.liveCompassActive) {
    rotateNeedleTo(bearing);
  }
}

function handleDeviceOrientation(event) {
  let heading = null;
  if (typeof event.webkitCompassHeading === 'number') {
    heading = event.webkitCompassHeading;
  } else if (typeof event.alpha === 'number') {
    heading = 360 - event.alpha;
  }
  if (heading !== null && !isNaN(heading)) {
    const relativeAngle = (state.qiblaBearing - heading + 360) % 360;
    rotateNeedleTo(relativeAngle);
    els.compassStatusText.textContent = `Live compass active • Phone heading: ${Math.round(heading)}°`;
  }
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
    window.addEventListener('deviceorientation', handleDeviceOrientation, true);
    state.liveCompassActive = true;
    els.compassBtnLabel.textContent = 'Live Compass Active';
    els.compassStatusText.textContent = 'Hold your phone flat and rotate to align the arrow.';
  } catch {
    els.compassStatusText.textContent = 'Unable to access compass sensor. Showing static bearing.';
  }
}
