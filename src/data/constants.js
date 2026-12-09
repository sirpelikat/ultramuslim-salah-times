export const CITY_PRESETS = [
  { name: 'Gelugor, Penang', lat: 5.3667, lng: 100.3089, method: 17 },
  { name: 'Kuala Lumpur, MY', lat: 3.1390, lng: 101.6869, method: 17 },
  { name: 'Mecca, Saudi Arabia', lat: 21.4225, lng: 39.8262, method: 4 },
  { name: 'Medina, Saudi Arabia', lat: 24.4672, lng: 39.6111, method: 4 },
  { name: 'London, UK', lat: 51.5074, lng: -0.1278, method: 3 },
  { name: 'New York, USA', lat: 40.7128, lng: -74.0060, method: 2 },
  { name: 'Jakarta, Indonesia', lat: -6.2088, lng: 106.8456, method: 17 },
  { name: 'Istanbul, Turkey', lat: 41.0082, lng: 28.9784, method: 3 },
  { name: 'Dubai, UAE', lat: 25.2048, lng: 55.2708, method: 4 },
  { name: 'Cairo, Egypt', lat: 30.0444, lng: 31.2357, method: 5 },
];

export const METHOD_NAMES = {
  17: 'JAKIM Malaysia',
  3: 'Muslim World League',
  2: 'ISNA',
  4: 'Umm Al-Qura',
  5: 'Egyptian',
  1: 'Karachi',
};

export const PRAYERS_META = [
  { key: 'Fajr', label: 'Fajr', arabic: 'الفجر', obligatory: true },
  { key: 'Sunrise', label: 'Sunrise', arabic: 'الشروق', obligatory: false },
  { key: 'Dhuhr', label: 'Dhuhr', arabic: 'الظهر', obligatory: true },
  { key: 'Asr', label: 'Asr', arabic: 'العصر', obligatory: true },
  { key: 'Maghrib', label: 'Maghrib', arabic: 'المغرب', obligatory: true },
  { key: 'Isha', label: 'Isha', arabic: 'العشاء', obligatory: true },
];

export const DEFAULT_REMINDERS = {
  Fajr: true,
  Sunrise: false,
  Dhuhr: true,
  Asr: true,
  Maghrib: true,
  Isha: true,
};

/** Each obligatory prayer and the boundary (next prayer time) before which it must be completed. */
export const SALAH_END_BOUNDARIES = [
  { prayerKey: 'Fajr', nextKey: 'Sunrise', nextDayOffset: 0 },
  { prayerKey: 'Dhuhr', nextKey: 'Asr', nextDayOffset: 0 },
  { prayerKey: 'Asr', nextKey: 'Maghrib', nextDayOffset: 0 },
  { prayerKey: 'Maghrib', nextKey: 'Isha', nextDayOffset: 0 },
  { prayerKey: 'Isha', nextKey: 'Fajr', nextDayOffset: 1 },
];

export const UNCOMPLETED_REMINDER_MINUTES = [30, 20, 10];
