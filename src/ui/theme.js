import { getNativeNotificationPermission, isNativePlatform } from '../services/nativeNotifications.js';
import { state } from '../state/store.js';
import { els } from './elements.js';

const TAB_ORDER = ['today', 'qibla', 'settings'];

export function applyTheme() {
  document.documentElement.classList.toggle('dark', state.darkMode);
  if (els.themeMeta) {
    els.themeMeta.setAttribute('content', state.darkMode ? '#0B132B' : '#064E3B');
  }
}

export function applyMuteIcon() {
  els.soundOnIcon.classList.toggle('hidden', state.muted);
  els.soundOffIcon.classList.toggle('hidden', !state.muted);
}

export async function updateNotifStatusBadge() {
  const badge = els.notifStatusBadge;
  let perm = 'default';
  if (isNativePlatform()) {
    perm = await getNativeNotificationPermission();
  } else {
    if (!('Notification' in window)) {
      badge.textContent = 'Unsupported';
      return;
    }
    perm = Notification.permission;
  }
  const styles = {
    granted: ['Active', 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300'],
    denied: ['Blocked', 'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300'],
    default: ['Off', 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'],
    prompt: ['Off', 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'],
  };
  const [label, cls] = styles[perm] || styles.default;
  badge.textContent = label;
  badge.className = `text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${cls}`;
}

export function switchMobileTab(tabName) {
  state.activeMobileTab = tabName;
  if (window.innerWidth >= 1024) return;

  els['tab-today'].classList.toggle('hidden', tabName !== 'today');
  els['section-prayers'].classList.toggle('hidden', tabName !== 'today');
  els['tab-qibla'].classList.toggle('hidden', tabName !== 'qibla');
  els['tab-settings'].classList.toggle('hidden', tabName !== 'settings');

  const idx = Math.max(0, TAB_ORDER.indexOf(tabName));
  if (els.mobileNavIndicator) {
    els.mobileNavIndicator.style.transform = `translateX(${idx * 100}%)`;
  }

  els.mobileNavBtns.forEach(btn => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('text-emerald-700', active);
    btn.classList.toggle('dark:text-goldWarm', active);
    btn.classList.toggle('font-semibold', active);
    btn.classList.toggle('text-slate-500', !active);
    btn.classList.toggle('dark:text-slate-400', !active);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function syncResponsiveVisibility() {
  if (window.innerWidth >= 1024) {
    els['tab-today'].classList.remove('hidden');
    els['section-prayers'].classList.remove('hidden');
    els['tab-qibla'].classList.remove('hidden');
    els['tab-settings'].classList.remove('hidden');
  } else {
    switchMobileTab(state.activeMobileTab);
  }
}
