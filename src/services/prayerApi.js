import { PRAYERS_META } from '../data/constants.js';
import { state } from '../state/store.js';
import { calculateOfflinePrayerTimes } from '../utils/offlinePrayer.js';
import { getTodayKey } from '../utils/time.js';

/** Fetch daily prayer timings from Aladhan API with offline astronomical fallback. */
export async function fetchPrayerTimes() {
  const now = new Date();
  state.lastDateKey = getTodayKey(now);
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const { lat, lng } = state.location;

  const url = `https://api.aladhan.com/v1/timings/${dd}-${mm}-${yyyy}?latitude=${lat}&longitude=${lng}&method=${state.method}&school=${state.school}`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('API error');
    const json = await res.json();
    if (json.code !== 200 || !json.data) throw new Error('Invalid data');

    const t = json.data.timings;
    state.timings = PRAYERS_META.reduce((acc, p) => {
      acc[p.key] = t[p.key].split(' ')[0];
      return acc;
    }, {});
    const h = json.data.date.hijri;
    state.hijriDate = `${h.day} ${h.month.en} ${h.year} AH`;
    state.dataSource = 'Aladhan API';
  } catch {
    state.timings = calculateOfflinePrayerTimes(lat, lng, state.method, state.school);
    try {
      state.hijriDate = new Intl.DateTimeFormat('en-TN-u-ca-islamic', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now);
    } catch {
      state.hijriDate = 'Offline Hijri Calendar';
    }
    state.dataSource = 'Offline Calculation';
  }
}
