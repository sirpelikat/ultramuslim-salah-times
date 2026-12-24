import { CITY_PRESETS, DEFAULT_REMINDERS } from '../data/constants.js';
import { storage } from '../utils/storage.js';
import { getTodayKey } from '../utils/time.js';

const legacyOffset = Number(storage.get('um_offset', 0));
const storedBefore = storage.get('um_alert_before', null);
const storedDuring = storage.get('um_alert_during', null);
const storedUncompleted = storage.get('um_uncompleted_reminders', null);
const storedDailyHadithNotif = storage.get('um_daily_hadith_notif', null);
const storedShowArabic = storage.get('um_show_arabic', null);
const rawSound = storage.get('um_alert_sound', 'adhan');

const savedTriggered = storage.getJSON('um_triggered_today', {});
const todayKey = getTodayKey();

export const state = {
  location: storage.getJSON('um_location', CITY_PRESETS[0]),
  qiblaGps: null,
  method: Number(storage.get('um_method', 17)),
  school: Number(storage.get('um_school', 0)),
  alertBeforeMinutes: storedBefore !== null ? Math.max(0, Number(storedBefore) || 0) : (legacyOffset > 0 ? legacyOffset : 0),
  alertDuring: storedDuring !== null ? storedDuring === 'true' : (storedBefore !== null ? true : legacyOffset === 0),
  uncompletedReminders: storedUncompleted !== null ? storedUncompleted === 'true' : true,
  dailyHadithNotif: storedDailyHadithNotif !== null ? storedDailyHadithNotif === 'true' : false,
  dailyHadithTime: storage.get('um_daily_hadith_time', '08:00'),
  alertSound: rawSound === 'chime' ? 'normal' : rawSound,
  contentLang: storage.get('um_content_lang', 'bm'),
  showArabic: storedShowArabic !== null ? storedShowArabic === 'true' : true,
  reflectionTopics: storage.getJSON('um_reflection_topics', ['salah', 'patience', 'character', 'peace', 'dhikr', 'family']),
  reflectionTypes: storage.getJSON('um_reflection_types', ['hadith', 'ayah', 'dua']),
  hadisCollection: storage.get('um_hadis_collection', 'all'),
  savedReflections: storage.getJSON('um_saved_reflections', []),
  muted: storage.get('um_muted') === 'true',
  darkMode: storage.get('um_theme') === 'dark',
  remindersEnabled: storage.getJSON('um_reminders', DEFAULT_REMINDERS),
  timings: null,
  hijriDate: '',
  dataSource: 'Aladhan API',
  triggeredToday: savedTriggered.date === todayKey ? (savedTriggered.map || {}) : {},
  qiblaBearing: 291.6,
  liveCompassActive: false,
  activeMobileTab: 'today',
  lastDateKey: '',
  lastNextPrayerKey: '',
  hasRenderedPrayersOnce: false,
};
