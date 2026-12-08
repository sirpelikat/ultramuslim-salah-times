import { CITY_PRESETS, DEFAULT_REMINDERS } from '../data/constants.js';
import { storage } from '../utils/storage.js';

export const state = {
  location: storage.getJSON('um_location', CITY_PRESETS[0]),
  method: Number(storage.get('um_method', 17)),
  school: Number(storage.get('um_school', 0)),
  reminderOffset: Number(storage.get('um_offset', 0)),
  muted: storage.get('um_muted') === 'true',
  darkMode: storage.get('um_theme') === 'dark',
  remindersEnabled: storage.getJSON('um_reminders', DEFAULT_REMINDERS),
  timings: null,
  hijriDate: '',
  dataSource: 'Aladhan API',
  triggeredToday: {},
  qiblaBearing: 291.6,
  liveCompassActive: false,
  activeMobileTab: 'today',
  lastDateKey: '',
  lastNextPrayerKey: '',
  hasRenderedPrayersOnce: false,
};
