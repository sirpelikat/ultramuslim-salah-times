import { PRAYERS_META } from '../data/constants.js';
import { scheduleNativePrayerNotifications } from '../services/nativeNotifications.js';
import { state } from '../state/store.js';
import { storage } from '../utils/storage.js';
import { format12Hour, getNextPrayerInfo, getTodayKey } from '../utils/time.js';
import { els } from './elements.js';
import {
  animateBellSwing,
  animateCheckboxPop,
  animateCompletionCelebration,
  staggerIn,
} from './motion.js';

export function getTrackerData() {
  const all = storage.getJSON('um_tracker', {});
  return all[getTodayKey()] || {};
}

export function toggleTrackerPrayer(key) {
  const all = storage.getJSON('um_tracker', {});
  const today = getTodayKey();
  if (!all[today]) all[today] = {};
  const nowCompleted = !all[today][key];
  all[today][key] = nowCompleted;
  storage.setJSON('um_tracker', all);
  renderPrayerList();
  scheduleNativePrayerNotifications();

  if (nowCompleted) {
    const box = els.prayerListContainer.querySelector(`button[data-action="toggle-prayer"][data-key="${key}"] .check-box`);
    animateCheckboxPop(box);

    const tracker = all[today];
    const doneCount = PRAYERS_META.filter((p) => p.obligatory && tracker[p.key]).length;
    if (doneCount === 5) {
      animateCompletionCelebration(els.trackerSummary.parentElement);
    }
  }
}

export function togglePrayerBell(key) {
  state.remindersEnabled[key] = !state.remindersEnabled[key];
  storage.setJSON('um_reminders', state.remindersEnabled);
  renderPrayerList();
  scheduleNativePrayerNotifications();

  if (state.remindersEnabled[key]) {
    const bellSvg = els.prayerListContainer.querySelector(`button[data-action="toggle-bell"][data-key="${key}"] svg`);
    animateBellSwing(bellSvg);
  }
}

export function renderPrayerList() {
  if (!state.timings) return;

  const nextInfo = getNextPrayerInfo(state.timings);
  const nextKey = nextInfo ? nextInfo.nextPrayer.key : '';
  state.lastNextPrayerKey = nextKey;
  const tracker = getTrackerData();

  let completedCount = 0;
  PRAYERS_META.forEach(p => {
    if (p.obligatory && tracker[p.key]) completedCount++;
  });
  els.trackerSummary.textContent = `${completedCount} / 5`;
  els.trackerProgressBar.style.transform = `scaleX(${completedCount / 5})`;

  els.prayerListContainer.innerHTML = PRAYERS_META.map(p => {
    const isNext = p.key === nextKey;
    const isDone = !!tracker[p.key];
    const bellOn = !!state.remindersEnabled[p.key];

    return `
      <div class="prayer-row flex items-center justify-between gap-2 p-2.5 sm:p-3.5 rounded-2xl border ${
        isNext
          ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-500/50 dark:border-goldWarm/50 shadow-sm'
          : 'bg-ivory/70 dark:bg-midnight/60 border-emerald-900/10 dark:border-midnightBorder'
      }">
        <div class="flex items-center gap-2 sm:gap-3 min-w-0">
          ${p.obligatory ? `
            <button data-action="toggle-prayer" data-key="${p.key}" class="pressable min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl shrink-0" aria-label="Mark ${p.label} completed">
              <span class="check-box w-6 h-6 rounded-lg border-2 flex items-center justify-center ${
                isDone
                  ? 'bg-emerald-700 dark:bg-goldWarm border-emerald-700 dark:border-goldWarm text-white dark:text-midnight'
                  : 'border-slate-300 dark:border-slate-600'
              }">
                ${isDone ? '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>' : ''}
              </span>
            </button>
          ` : `
            <div class="min-w-[44px] min-h-[44px] flex items-center justify-center text-amber-500 shrink-0" aria-hidden="true">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path stroke-linecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"/></svg>
            </div>
          `}
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="font-bold text-base tracking-[-0.01em] ${isDone ? 'line-through text-slate-400 dark:text-slate-500' : 'text-emerald-950 dark:text-ivory'}">${p.label}</span>
              <span class="font-serif text-sm text-emerald-700/75 dark:text-goldSoft/75">${p.arabic}</span>
              ${isNext ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-[0.06em] bg-emerald-700 dark:bg-goldWarm text-white dark:text-midnight">Next</span>' : ''}
            </div>
          </div>
        </div>

        <div class="flex items-center gap-1 sm:gap-2 shrink-0">
          <span class="font-bold text-base tabular-nums ${isNext ? 'text-emerald-800 dark:text-goldSoft' : 'text-slate-700 dark:text-slate-200'}">
            ${format12Hour(state.timings[p.key])}
          </span>
          <button data-action="toggle-bell" data-key="${p.key}" class="pressable min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl ${
            bellOn
              ? 'bg-emerald-100 dark:bg-goldWarm/20 text-emerald-800 dark:text-goldSoft'
              : 'text-slate-400 hover-surface'
          }" aria-label="Toggle ${p.label} Reminder">
            <svg class="w-5 h-5" fill="${bellOn ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0 1 18 14.158V11a6.002 6.002 0 0 0-4-5.659V5a2 2 0 1 0-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9"/>
            </svg>
          </button>
        </div>
      </div>
    `;
  }).join('');

  if (!state.hasRenderedPrayersOnce) {
    state.hasRenderedPrayersOnce = true;
    staggerIn(els.prayerListContainer.querySelectorAll('.prayer-row'));
  }
}
