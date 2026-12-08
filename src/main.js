import './styles/main.css';
import { CITY_PRESETS, METHOD_NAMES, PRAYERS_META } from './data/constants.js';
import { reverseGeocode, searchCity } from './services/locationApi.js';
import { fetchPrayerTimes } from './services/prayerApi.js';
import { state } from './state/store.js';
import { els, cacheElements } from './ui/elements.js';
import {
  closeLocationModal,
  initLocationSheetGestures,
  isLocationModalOpen,
  openLocationModal,
} from './ui/locationModal.js';
import { renderPrayerList, togglePrayerBell, toggleTrackerPrayer } from './ui/prayersView.js';
import { enableLiveCompass, updateQibla } from './ui/qiblaView.js';
import {
  applyMuteIcon,
  applyTheme,
  switchMobileTab,
  syncResponsiveVisibility,
  updateNotifStatusBadge,
} from './ui/theme.js';
import { hideToast, initToastGestures, showToast, triggerPrayerAlert } from './ui/toast.js';
import { storage } from './utils/storage.js';
import { format12Hour, formatCountdown, getNextPrayerInfo, getTodayKey, parseTimeToDate } from './utils/time.js';

function checkReminders(now) {
  if (!state.timings) return;
  const todayKey = getTodayKey(now);
  const offsetMs = state.reminderOffset * 60 * 1000;

  PRAYERS_META.forEach(p => {
    if (!state.remindersEnabled[p.key]) return;
    const alertId = `${todayKey}_${p.key}_${state.reminderOffset}`;
    if (state.triggeredToday[alertId]) return;

    const prayerDate = parseTimeToDate(state.timings[p.key], 0);
    const diff = now.getTime() - (prayerDate.getTime() - offsetMs);

    if (diff >= 0 && diff < 10000) {
      state.triggeredToday[alertId] = true;
      const timeLabel = format12Hour(state.timings[p.key]);
      const msg =
        state.reminderOffset === 0
          ? `It is now time for ${p.label} (${timeLabel}).`
          : `${p.label} is in ${state.reminderOffset} minutes (${timeLabel}).`;
      triggerPrayerAlert(`UltraMuslim — ${p.label}`, msg);
    }
  });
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
    els.countdownProgress.style.width = `${info.progress.toFixed(1)}%`;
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

  els.reminderOffsetSelect.value = state.reminderOffset;
  els.calcMethodSelect.value = state.method;
  els.asrSchoolSelect.value = state.school;

  // Prayer list event delegation
  els.prayerListContainer.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const { action, key } = btn.dataset;
    if (action === 'toggle-prayer') toggleTrackerPrayer(key);
    else if (action === 'toggle-bell') togglePrayerBell(key);
  });

  // Mobile bottom nav
  els.mobileNavBtns.forEach(btn => {
    btn.addEventListener('click', () => switchMobileTab(btn.dataset.tab));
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
    storage.set('um_muted', state.muted);
    applyMuteIcon();
  });

  // Reminders & Settings
  els.reminderOffsetSelect.addEventListener('change', (e) => {
    state.reminderOffset = Number(e.target.value);
    storage.set('um_offset', state.reminderOffset);
  });

  els.enableNotifBtn.addEventListener('click', async () => {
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
    triggerPrayerAlert(
      'UltraMuslim — Test Reminder',
      'This is how your gentle chime and prayer alert will appear.'
    );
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

  // Live Qibla Compass Button
  els.enableCompassBtn.addEventListener('click', enableLiveCompass);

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

window.addEventListener('DOMContentLoaded', init);
