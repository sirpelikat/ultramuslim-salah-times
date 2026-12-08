import { PRAYERS_META } from '../data/constants.js';

export function getTodayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function parseTimeToDate(timeStr, dayOffset = 0) {
  const [h, m] = timeStr.split(' ')[0].split(':').map(Number);
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m, 0, 0);
  return d;
}

export function format12Hour(timeStr) {
  if (!timeStr) return '--:--';
  let [h, m] = timeStr.split(' ')[0].split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')} ${ampm}`;
}

export function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getNextPrayerInfo(timings, now = new Date()) {
  if (!timings) return null;
  const timesToday = PRAYERS_META.map(p => ({
    key: p.key,
    date: parseTimeToDate(timings[p.key], 0),
  }));
  const nextIdx = timesToday.findIndex(item => item.date > now);
  let nextPrayer;
  let prevPrayer;

  if (nextIdx === -1) {
    nextPrayer = { key: 'Fajr', date: parseTimeToDate(timings.Fajr, 1) };
    prevPrayer = timesToday[timesToday.length - 1];
  } else if (nextIdx === 0) {
    nextPrayer = timesToday[0];
    prevPrayer = { key: 'Isha', date: parseTimeToDate(timings.Isha, -1) };
  } else {
    nextPrayer = timesToday[nextIdx];
    prevPrayer = timesToday[nextIdx - 1];
  }

  const totalInterval = nextPrayer.date - prevPrayer.date;
  const elapsed = now - prevPrayer.date;
  const progress = totalInterval > 0 ? Math.min(100, Math.max(0, (elapsed / totalInterval) * 100)) : 0;
  return { nextPrayer, prevPrayer, remainingMs: nextPrayer.date - now, progress };
}
