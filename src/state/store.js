import { CITY_PRESETS, DEFAULT_REMINDERS } from '../data/constants.js';
import { storage } from '../utils/storage.js';

const legacyOffset = Number(storage.get('um_offset', 0));
const storedBefore = storage.get('um_alert_before', null);
const storedDuring = storage.get('um_alert_during', null);
const storedUncompleted = storage.get('um_uncompleted_reminders', null);
const rawSound = storage.get('um_alert_sound', 'adhan');

export const state = {
  location: storage.getJSON('um_location', CITY_PRESETS[0]),
  qiblaGps: null,
  method: Number(storage.get('um_method', 17)),
  school: Number(storage.get('um_school', 0)),
  alertBeforeMinutes: storedBefore !== null ? Math.max(0, Number(storedBefore) || 0) : (legacyOffset > 0 ? legacyOffset : 0),
  alertDuring: storedDuring !== null ? storedDuring === 'true' : (storedBefore !== null ? true : legacyOffset === 0),
  uncompletedReminders: storedUncompleted !== null ? storedUncompleted === 'true' : true,
  alertSound: rawSound === 'chime' ? 'normal' : rawSound,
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
