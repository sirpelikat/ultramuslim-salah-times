import './styles/main.css';
import {
  CITY_PRESETS,
  METHOD_NAMES,
  PRAYERS_META,
  SALAH_END_BOUNDARIES,
  UNCOMPLETED_REMINDER_MINUTES,
} from './data/constants.js';
import { CURATED_DAILY_CONTENT } from './data/dailyContent.js';
import { buildDailyHadithNotification, buildPrayerNotification } from './data/notificationMessages.js';
import { reverseGeocode, searchCity } from './services/locationApi.js';
import { fetchPrayerTimes } from './services/prayerApi.js';
import {
  getAndroidReliabilityStatus,
  isNativeAndroid,
  isNativePlatform,
  openAndroidAutoStartSettings,
  openAndroidBatterySettings,
  openAndroidExactAlarmSettings,
  openAndroidFullScreenSettings,
  requestNativeNotificationPermission,
  resetAndRescheduleAlarms,
  scheduleNativePrayerNotifications,
  stopNativeAlarmSound,
} from './services/nativeNotifications.js';
import { syncWidgetData } from './services/nativeWidgetSync.js';
import { state } from './state/store.js';
import { els, cacheElements } from './ui/elements.js';
import {
  closeLocationModal,
  initLocationSheetGestures,
  isLocationModalOpen,
  openLocationModal,
} from './ui/locationModal.js';
import { animateReveal, animateWidgetsIn } from './ui/motion.js';
import { getTrackerData, renderPrayerList, togglePrayerBell, toggleTrackerPrayer } from './ui/prayersView.js';
import { enableLiveCompass, refreshCompass, requestQiblaGpsLocation, updateQibla } from './ui/qiblaView.js';
import { initReflectionView } from './ui/reflectionView.js';
import {
  applyMuteIcon,
  applyTheme,
  switchMobileTab,
  syncResponsiveVisibility,
  updateNotifStatusBadge,
} from './ui/theme.js';
import { hideToast, initToastGestures, showToast, triggerPrayerAlert } from './ui/toast.js';
import { stopAudio, unlockAudio } from './utils/audio.js';
import { storage } from './utils/storage.js';
import { format12Hour, formatCountdown, getNextPrayerInfo, getTodayKey, parseTimeToDate } from './utils/time.js';

const BEFORE_PRESETS = [0, 5, 10, 15, 20, 30];

function persistTriggeredToday(todayKey) {
  storage.setJSON('um_triggered_today', { date: todayKey, map: state.triggeredToday });
}

function setReliabilityPill(el, ok) {
  if (!el) return;
  el.textContent = ok ? 'OK' : 'Enable';
  el.className = ok
    ? 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300'
    : 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300';
}

async function refreshAndroidReliabilityUI() {
  if (!isNativeAndroid() || !els.androidReliabilityCard) return;
  els.androidReliabilityCard.classList.remove('hidden');
  const status = await getAndroidReliabilityStatus();
  if (!status) return;
  setReliabilityPill(els.relExactAlarmBadge, !!status.exactAlarmAllowed);
  setReliabilityPill(els.relFullScreenBadge, !!status.fullScreenAllowed);
  setReliabilityPill(els.relBatteryBadge, !!status.batteryUnrestricted);
  if (els.relOemLabel && status.manufacturer) {
    els.relOemLabel.textContent = `${status.manufacturer}: Enable Auto-Start & Show on Lock Screen`;
  }
}

function syncReminderControlsUI() {
  const before = state.alertBeforeMinutes;
  const isPreset = BEFORE_PRESETS.includes(before);
  els.alertBeforeSelect.value = isPreset ? String(before) : 'custom';
  els.customBeforeContainer.classList.toggle('hidden', isPreset);
  if (!isPreset || els.alertBeforeCustomInput.value === '') {
    els.alertBeforeCustomInput.value = before > 0 ? String(before) : '';
  }
  els.alertDuringCheckbox.checked = state.alertDuring;
  if (els.uncompletedReminderCheckbox) {
    els.uncompletedReminderCheckbox.checked = state.uncompletedReminders;
  }
  if (els.dailyHadithNotifCheckbox) {
    els.dailyHadithNotifCheckbox.checked = state.dailyHadithNotif;
  }
  if (els.dailyHadithTimeRow) {
    els.dailyHadithTimeRow.classList.toggle('hidden', !state.dailyHadithNotif);
  }
  if (els.dailyHadithTimeInput) {
    els.dailyHadithTimeInput.value = state.dailyHadithTime || '08:00';
  }

  const parts = [];
  if (before > 0) parts.push(`${before} min before`);
  if (state.alertDuring) parts.push('at prayer time');
  if (state.uncompletedReminders) parts.push('30/20/10m if uncompleted');
  if (state.dailyHadithNotif) parts.push(`Hadith @ ${state.dailyHadithTime}`);
  els.reminderSummaryText.textContent = parts.length
    ? `Active schedule: ${parts.join(' • ')}.`
    : 'No alert timing selected — turn on an option above.';
}

function checkReminders(now) {
  // Single source of truth on Android APK: AlarmManager + SalahAudioService owns all
  // scheduled alerts so turning off an Adhan early can NEVER trigger a second Adhan.
  if (isNativeAndroid()) return;
  if (!state.timings) return;

  const todayKey = getTodayKey(now);
  const lang = state.contentLang || 'bm';

  PRAYERS_META.forEach(p => {
    if (!state.remindersEnabled[p.key]) return;
    const prayerDate = parseTimeToDate(state.timings[p.key], 0);
    const timeLabel = format12Hour(state.timings[p.key]);

    if (state.alertBeforeMinutes > 0) {
      const beforeMins = state.alertBeforeMinutes;
      const beforeId = `${todayKey}_${p.key}_before_${beforeMins}`;
      if (!state.triggeredToday[beforeId]) {
        const diff = now.getTime() - (prayerDate.getTime() - beforeMins * 60 * 1000);
        if (diff >= 0 && diff < 10000) {
          state.triggeredToday[beforeId] = true;
          persistTriggeredToday(todayKey);
          const copy = buildPrayerNotification({ lang, phase: 'before', prayerKey: p.key, mins: beforeMins, timeLabel, dateKey: todayKey });
          triggerPrayerAlert(copy.title, copy.body, { prayerKey: p.key, phase: 'before' });
        }
      }
    }

    if (state.alertDuring) {
      const duringId = `${todayKey}_${p.key}_during`;
      if (!state.triggeredToday[duringId]) {
        const diff = now.getTime() - prayerDate.getTime();
        if (diff >= 0 && diff < 10000) {
          state.triggeredToday[duringId] = true;
          persistTriggeredToday(todayKey);
          const copy = buildPrayerNotification({ lang, phase: 'during', prayerKey: p.key, timeLabel, dateKey: todayKey });
          triggerPrayerAlert(copy.title, copy.body, { prayerKey: p.key, phase: 'during' });
        }
      }
    }
  });

  // Uncompleted Salah reminders: 30, 20, and 10 minutes before the next prayer boundary
  if (state.uncompletedReminders) {
    const tracker = getTrackerData();
    SALAH_END_BOUNDARIES.forEach(({ prayerKey, nextKey, nextDayOffset }) => {
      if (!state.remindersEnabled[prayerKey] || tracker[prayerKey]) return;
      const startStr = state.timings[prayerKey];
      const endStr = state.timings[nextKey];
      if (!startStr || !endStr) return;

      const startDate = parseTimeToDate(startStr, 0);
      const endDate = parseTimeToDate(endStr, nextDayOffset);
      if (now < startDate || now >= endDate) return;

      const nextTimeLabel = format12Hour(endStr);

      UNCOMPLETED_REMINDER_MINUTES.forEach((minsLeft) => {
        const alertId = `${todayKey}_${prayerKey}_uncompleted_${minsLeft}`;
        if (state.triggeredToday[alertId]) return;
        const diff = now.getTime() - (endDate.getTime() - minsLeft * 60 * 1000);
        if (diff >= 0 && diff < 10000) {
          state.triggeredToday[alertId] = true;
          persistTriggeredToday(todayKey);
          const copy = buildPrayerNotification({ lang, phase: 'uncompleted', prayerKey, nextKey, mins: minsLeft, timeLabel: nextTimeLabel, dateKey: todayKey });
          triggerPrayerAlert(copy.title, copy.body, { prayerKey, phase: 'uncompleted' });
        }
      });
    });
  }

  // Optional Daily Hadith reminder (Web/PWA)
  if (state.dailyHadithNotif && state.dailyHadithTime) {
    const hadithId = `${todayKey}_daily_hadith_${state.dailyHadithTime}`;
    if (!state.triggeredToday[hadithId]) {
      const hadithDate = parseTimeToDate(state.dailyHadithTime, 0);
      const diff = now.getTime() - hadithDate.getTime();
      if (diff >= 0 && diff < 10000) {
        state.triggeredToday[hadithId] = true;
        persistTriggeredToday(todayKey);
        const seed = now.getFullYear() * 1000 + (now.getMonth() + 1) * 40 + now.getDate();
        const item = CURATED_DAILY_CONTENT[seed % CURATED_DAILY_CONTENT.length];
        const copy = buildDailyHadithNotification(item, lang, todayKey);
        triggerPrayerAlert(copy.title, copy.body, { prayerKey: '', phase: 'before' });
      }
    }
  }
}

function tickClock() {
  const now = new Date();
  const currentDateKey = getTodayKey(now);
  if (state.lastDateKey && currentDateKey !== state.lastDateKey) {
    state.triggeredToday = {};
    loadPrayerTimes();
  }

  els.liveClock.textContent = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  els.gregorianDate.textContent = now.toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const info = getNextPrayerInfo(state.timings, now);
  if (info) {
    if (state.lastNextPrayerKey && state.lastNextPrayerKey !== info.nextPrayer.key) {
      renderPrayerList();
    }
    state.lastNextPrayerKey = info.nextPrayer.key;

    els.nextPrayerName.textContent = info.nextPrayer.key;
    els.nextPrayerTimeLabel.textContent = format12Hour(state.timings[info.nextPrayer.key]);
    els.countdownTimer.textContent = formatCountdown(info.remainingMs);
    els.countdownProgress.style.transform = `scaleX(${(info.progress / 100).toFixed(4)})`;
    els.prevPrayerLabel.textContent = `Previous: ${info.prevPrayer.key}`;
    els.progressPercentLabel.textContent = `${Math.round(info.progress)}%`;
    checkReminders(now);
  }
}

function updateUI() {
  els.headerLocationName.textContent = state.location.name;
  els.hijriDate.textContent = state.hijriDate;
  els.methodBadge.textContent = METHOD_NAMES[state.method] || 'Custom';
  els.dataSourceBadge.innerHTML = `
    <span class="w-1.5 h-1.5 rounded-full ${state.dataSource === 'Aladhan API' ? 'bg-emerald-400' : 'bg-amber-400'}"></span>
    ${state.dataSource}
  `;
  updateQibla();
  renderPrayerList();
  tickClock();
}

async function loadPrayerTimes() {
  await fetchPrayerTimes();
  syncWidgetData();
  scheduleNativePrayerNotifications();
  updateUI();
}

function init() {
  cacheElements();
  applyTheme();
  applyMuteIcon();
  updateNotifStatusBadge();
  syncResponsiveVisibility();
  initLocationSheetGestures();
  initToastGestures();

  syncReminderControlsUI();
  els.alertSoundSelect.value = state.alertSound;
  els.calcMethodSelect.value = state.method;
  els.asrSchoolSelect.value = state.school;

  // Daily Hadith & Reflection personalisation card (service.hadis.my + verified offline)
  initReflectionView();

  // Android permissions & reliability panel (APK only)
  refreshAndroidReliabilityUI();
  window.addEventListener('focus', refreshAndroidReliabilityUI);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      updateNotifStatusBadge();
      refreshAndroidReliabilityUI();
    }
  });

  // Staggered entrance for dashboard widgets
  animateWidgetsIn(document.querySelectorAll('.widget-card'));

  // Automatically acquire device GPS for Qibla when visible or already permitted
  requestQiblaGpsLocation({ onlyIfGranted: window.innerWidth < 1024 });

  // Unlock Web Audio API on first user interaction for mobile playback
  const handleFirstGesture = () => {
    unlockAudio();
    document.removeEventListener('pointerdown', handleFirstGesture);
    document.removeEventListener('keydown', handleFirstGesture);
  };
  document.addEventListener('pointerdown', handleFirstGesture, { passive: true });
  document.addEventListener('keydown', handleFirstGesture, { passive: true });

  // Prayer list event delegation
  els.prayerListContainer.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const { action, key } = btn.dataset;
    if (action === 'toggle-prayer') toggleTrackerPrayer(key);
    else if (action === 'toggle-bell') togglePrayerBell(key);
  });

  // Mobile bottom nav & Desktop page switcher
  els.mobileNavBtns.forEach(btn => {
    btn.addEventListener('click', () => switchMobileTab(btn.dataset.tab));
  });
  els.desktopPageBtns?.forEach(btn => {
    btn.addEventListener('click', () => switchMobileTab(btn.dataset.desktopPage));
  });
  window.addEventListener('resize', syncResponsiveVisibility);

  // City Presets
  els.cityPresetsGrid.innerHTML = CITY_PRESETS.map(
    (c, idx) => `
      <button data-idx="${idx}" class="preset-city-btn pressable hover-lift min-h-[44px] text-left px-3 py-2 rounded-xl bg-ivory dark:bg-midnight border border-emerald-900/10 dark:border-midnightBorder hover:border-emerald-600 dark:hover:border-goldWarm text-xs font-medium truncate">
        ${c.name}
      </button>
    `
  ).join('');

  els.cityPresetsGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.preset-city-btn');
    if (!btn) return;
    const city = CITY_PRESETS[Number(btn.dataset.idx)];
    state.location = { name: city.name, lat: city.lat, lng: city.lng };
    state.method = city.method;
    storage.setJSON('um_location', state.location);
    storage.set('um_method', state.method);
    els.calcMethodSelect.value = state.method;
    closeLocationModal();
    loadPrayerTimes();
  });

  // Theme & Mute
  els.themeToggleBtn.addEventListener('click', () => {
    state.darkMode = !state.darkMode;
    storage.set('um_theme', state.darkMode ? 'dark' : 'light');
    applyTheme();
  });

  els.muteToggleBtn.addEventListener('click', () => {
    state.muted = !state.muted;
    if (state.muted) {
      stopAudio();
      stopNativeAlarmSound();
    }
    storage.set('um_muted', state.muted);
    applyMuteIcon();
  });

  // Reminders & Settings
  els.alertBeforeSelect.addEventListener('change', (e) => {
    if (e.target.value === 'custom') {
      const wasHidden = els.customBeforeContainer.classList.contains('hidden');
      els.customBeforeContainer.classList.remove('hidden');
      if (wasHidden) animateReveal(els.customBeforeContainer, -4);
      const current = state.alertBeforeMinutes > 0 ? state.alertBeforeMinutes : 10;
      state.alertBeforeMinutes = current;
      els.alertBeforeCustomInput.value = String(current);
      els.alertBeforeCustomInput.focus();
    } else {
      state.alertBeforeMinutes = Number(e.target.value);
    }
    storage.set('um_alert_before', state.alertBeforeMinutes);
    syncReminderControlsUI();
    scheduleNativePrayerNotifications();
  });

  els.alertBeforeCustomInput.addEventListener('input', (e) => {
    const raw = parseInt(e.target.value, 10);
    if (Number.isNaN(raw)) return;
    const clamped = Math.min(120, Math.max(1, raw));
    state.alertBeforeMinutes = clamped;
    storage.set('um_alert_before', state.alertBeforeMinutes);
    const parts = [`${clamped} min before`];
    if (state.alertDuring) parts.push('at prayer time');
    if (state.uncompletedReminders) parts.push('30/20/10m if uncompleted');
    els.reminderSummaryText.textContent = `Active schedule: ${parts.join(' • ')}.`;
    scheduleNativePrayerNotifications();
  });

  els.alertBeforeCustomInput.addEventListener('blur', () => {
    if (!els.alertBeforeCustomInput.value || Number(els.alertBeforeCustomInput.value) < 1) {
      state.alertBeforeMinutes = 10;
      els.alertBeforeCustomInput.value = '10';
      storage.set('um_alert_before', state.alertBeforeMinutes);
      syncReminderControlsUI();
      scheduleNativePrayerNotifications();
    }
  });

  els.alertDuringCheckbox.addEventListener('change', (e) => {
    state.alertDuring = e.target.checked;
    storage.set('um_alert_during', state.alertDuring);
    syncReminderControlsUI();
    scheduleNativePrayerNotifications();
  });

  els.uncompletedReminderCheckbox.addEventListener('change', (e) => {
    state.uncompletedReminders = e.target.checked;
    storage.set('um_uncompleted_reminders', state.uncompletedReminders);
    syncReminderControlsUI();
    scheduleNativePrayerNotifications();
  });

  els.dailyHadithNotifCheckbox?.addEventListener('change', (e) => {
    state.dailyHadithNotif = e.target.checked;
    storage.set('um_daily_hadith_notif', state.dailyHadithNotif);
    syncReminderControlsUI();
    scheduleNativePrayerNotifications();
  });

  els.dailyHadithTimeInput?.addEventListener('change', (e) => {
    state.dailyHadithTime = e.target.value || '08:00';
    storage.set('um_daily_hadith_time', state.dailyHadithTime);
    syncReminderControlsUI();
    scheduleNativePrayerNotifications();
  });

  // Android Device Permissions & Reliability Buttons
  els.relExactAlarmBtn?.addEventListener('click', openAndroidExactAlarmSettings);
  els.relFullScreenBtn?.addEventListener('click', openAndroidFullScreenSettings);
  els.relBatteryBtn?.addEventListener('click', openAndroidBatterySettings);
  els.relAutoStartBtn?.addEventListener('click', openAndroidAutoStartSettings);
  els.resetAlarmsBtn?.addEventListener('click', async () => {
    await resetAndRescheduleAlarms();
    await refreshAndroidReliabilityUI();
    showToast('Alerts Reset', 'All prayer alarms have been refreshed and rescheduled.');
  });

  els.alertSoundSelect.addEventListener('change', (e) => {
    state.alertSound = e.target.value;
    storage.set('um_alert_sound', state.alertSound);
    stopAudio();
    stopNativeAlarmSound();
    scheduleNativePrayerNotifications();
  });

  els.enableNotifBtn.addEventListener('click', async () => {
    if (isNativePlatform()) {
      const perm = await requestNativeNotificationPermission();
      await updateNotifStatusBadge();
      if (perm === 'granted') {
        await scheduleNativePrayerNotifications();
      }
      showToast(
        perm === 'granted' ? 'Phone Alerts Enabled' : 'Permission Needed',
        perm === 'granted'
          ? 'Salah notifications are scheduled on your phone even when the app is closed.'
          : 'Please allow notifications in your phone app settings.'
      );
      return;
    }

    if (!('Notification' in window)) {
      showToast('UltraMuslim Alerts', 'Browser notifications are not supported on this device.');
      return;
    }
    const perm = await Notification.requestPermission();
    updateNotifStatusBadge();
    showToast(
      perm === 'granted' ? 'Alerts Enabled' : 'Permission Needed',
      perm === 'granted'
        ? 'You will receive UltraMuslim Salah reminders.'
        : 'Please allow notifications in your browser settings.'
    );
  });

  els.testReminderBtn.addEventListener('click', () => {
    const lang = state.contentLang || 'bm';
    const copy = buildPrayerNotification({
      lang,
      phase: 'during',
      prayerKey: 'Dhuhr',
      timeLabel: format12Hour(state.timings?.Dhuhr || '13:15'),
      dateKey: getTodayKey(),
    });
    triggerPrayerAlert(copy.title, copy.body, { prayerKey: 'Dhuhr', phase: 'during' });
  });

  els.testSubuhBtn.addEventListener('click', () => {
    const lang = state.contentLang || 'bm';
    const copy = buildPrayerNotification({
      lang,
      phase: 'during',
      prayerKey: 'Fajr',
      timeLabel: format12Hour(state.timings?.Fajr || '05:55'),
      dateKey: getTodayKey(),
    });
    triggerPrayerAlert(copy.title, copy.body, { prayerKey: 'Fajr', phase: 'during' });
  });

  els.dismissToastBtn.addEventListener('click', () => hideToast());

  els.saveSettingsBtn.addEventListener('click', () => {
    state.method = Number(els.calcMethodSelect.value);
    state.school = Number(els.asrSchoolSelect.value);
    storage.set('um_method', state.method);
    storage.set('um_school', state.school);
    loadPrayerTimes();
    showToast('Settings Saved', 'Prayer times have been recalculated.');
  });

  // Live Qibla Compass & Device GPS Buttons
  els.enableCompassBtn.addEventListener('click', enableLiveCompass);
  els.refreshCompassBtn.addEventListener('click', refreshCompass);
  els.qiblaGpsBadge.addEventListener('click', () => requestQiblaGpsLocation());

  // Location Modal
  els.openLocationBtn.addEventListener('click', openLocationModal);
  els.closeLocationBtn.addEventListener('click', () => closeLocationModal());
  els.locationBackdrop.addEventListener('click', () => closeLocationModal());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isLocationModalOpen()) closeLocationModal();
  });

  // GPS Auto-Detect
  els.autoDetectBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
      els.searchStatusMsg.textContent = 'Geolocation is not supported by your browser.';
      els.searchStatusMsg.classList.remove('hidden');
      return;
    }
    els.searchStatusMsg.textContent = 'Detecting your location...';
    els.searchStatusMsg.classList.remove('hidden');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        const name = await reverseGeocode(lat, lng);
        state.location = { name, lat, lng };
        storage.setJSON('um_location', state.location);
        els.searchStatusMsg.classList.add('hidden');
        closeLocationModal();
        loadPrayerTimes();
      },
      () => {
        els.searchStatusMsg.textContent = 'Unable to retrieve GPS location. Please search or pick a city.';
      }
    );
  });

  // City Search
  els.citySearchForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const query = els.citySearchInput.value.trim();
    if (!query) return;

    els.searchStatusMsg.textContent = `Searching for "${query}"...`;
    els.searchStatusMsg.classList.remove('hidden');
    try {
      const place = await searchCity(query);
      if (!place) {
        els.searchStatusMsg.textContent = 'City not found. Try a different spelling.';
        return;
      }
      state.location = place;
      storage.setJSON('um_location', state.location);
      els.citySearchInput.value = '';
      els.searchStatusMsg.classList.add('hidden');
      closeLocationModal();
      loadPrayerTimes();
    } catch {
      els.searchStatusMsg.textContent = 'Search failed. Check your connection or pick a preset.';
    }
  });

  loadPrayerTimes();
  setInterval(tickClock, 1000);
}

let deferredInstallPrompt = null;

function initInstallPrompt() {
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  if (isStandalone) return;

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  if (isIOS) {
    els.installAppHint.textContent = 'On iPhone/iPad: open in Safari, tap Share, then "Add to Home Screen".';
    els.installAppCard.classList.remove('hidden');
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    els.installAppCard.classList.remove('hidden');
    els.installAppBtn.classList.remove('hidden');
  });

  els.installAppBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    if (outcome === 'accepted') {
      els.installAppCard.classList.add('hidden');
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    els.installAppCard.classList.add('hidden');
    showToast('App Installed', 'UltraMuslim has been added to your home screen.');
  });
}

window.addEventListener('DOMContentLoaded', () => {
  init();
  initInstallPrompt();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
