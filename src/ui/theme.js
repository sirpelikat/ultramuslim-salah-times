import { getNativeNotificationPermission, isNativePlatform } from '../services/nativeNotifications.js';
import { state } from '../state/store.js';
import { els } from './elements.js';
import { animateTabPanelIn } from './motion.js';
import { requestQiblaGpsLocation } from './qiblaView.js';

const TAB_ORDER = ['today', 'hadith', 'qibla', 'settings'];

export function applyTheme() {
  document.documentElement.classList.toggle('dark', state.darkMode);
  if (els.themeMeta) {
    els.themeMeta.setAttribute('content', state.darkMode ? '#0B132B' : '#064E3B');
  }
  if (els.themeModeLabel) {
    els.themeModeLabel.textContent = state.darkMode ? 'Dark Mode' : 'Light Mode';
  }
}

export function applyMuteIcon() {
  els.soundOnIcon.classList.toggle('hidden', state.muted);
  els.soundOffIcon.classList.toggle('hidden', !state.muted);
  if (els.muteStateLabel) {
    els.muteStateLabel.textContent = state.muted ? 'Muted' : 'Sound On';
  }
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

function updateDesktopPageButtons(isHadithPage) {
  if (!els.desktopPageBtns) return;
  els.desktopPageBtns.forEach((btn) => {
    const active = (btn.dataset.desktopPage === 'hadith') === isHadithPage;
    btn.classList.toggle('bg-emerald-700', active);
    btn.classList.toggle('dark:bg-goldWarm', active);
    btn.classList.toggle('text-white', active);
    btn.classList.toggle('dark:text-midnight', active);
    btn.classList.toggle('shadow-sm', active);
    btn.classList.toggle('text-slate-600', !active);
    btn.classList.toggle('dark:text-slate-300', !active);
    btn.classList.toggle('hover-surface', !active);
  });
}

export function switchMobileTab(tabName) {
  const prevIdx = Math.max(0, TAB_ORDER.indexOf(state.activeMobileTab));
  const nextIdx = Math.max(0, TAB_ORDER.indexOf(tabName));
  const changed = state.activeMobileTab !== tabName;
  state.activeMobileTab = tabName;

  if (tabName === 'qibla' && !state.qiblaGps) {
    requestQiblaGpsLocation();
  }

  const isHadith = tabName === 'hadith';

  if (window.innerWidth >= 1024) {
    els['page-dashboard']?.classList.toggle('hidden', isHadith);
    els['tab-hadith']?.classList.toggle('hidden', !isHadith);
    if (!isHadith) {
      els['tab-today'].classList.remove('hidden');
      els['section-prayers'].classList.remove('hidden');
      els['tab-qibla'].classList.remove('hidden');
      els['tab-settings'].classList.remove('hidden');
    }
    updateDesktopPageButtons(isHadith);
    if (changed) {
      animateTabPanelIn(isHadith ? els['tab-hadith'] : els['page-dashboard'], isHadith ? 1 : -1);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  els['page-dashboard']?.classList.toggle('hidden', isHadith);
  els['tab-hadith']?.classList.toggle('hidden', !isHadith);
  els['tab-today'].classList.toggle('hidden', tabName !== 'today');
  els['section-prayers'].classList.toggle('hidden', tabName !== 'today');
  els['tab-qibla'].classList.toggle('hidden', tabName !== 'qibla');
  els['tab-settings'].classList.toggle('hidden', tabName !== 'settings');

  if (changed) {
    const dir = nextIdx >= prevIdx ? 1 : -1;
    if (tabName === 'today') {
      animateTabPanelIn(els['tab-today'], dir);
      animateTabPanelIn(els['section-prayers'], dir);
    } else if (tabName === 'hadith') {
      animateTabPanelIn(els['tab-hadith'], dir);
    } else if (tabName === 'qibla') {
      animateTabPanelIn(els['tab-qibla'], dir);
    } else if (tabName === 'settings') {
      animateTabPanelIn(els['tab-settings'], dir);
    }
  }

  if (els.mobileNavIndicator) {
    els.mobileNavIndicator.style.transform = `translateX(${nextIdx * 100}%)`;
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
  const isHadith = state.activeMobileTab === 'hadith';
  if (window.innerWidth >= 1024) {
    els['page-dashboard']?.classList.toggle('hidden', isHadith);
    els['tab-hadith']?.classList.toggle('hidden', !isHadith);
    if (!isHadith) {
      els['tab-today'].classList.remove('hidden');
      els['section-prayers'].classList.remove('hidden');
      els['tab-qibla'].classList.remove('hidden');
      els['tab-settings'].classList.remove('hidden');
    }
    updateDesktopPageButtons(isHadith);
  } else {
    switchMobileTab(state.activeMobileTab);
  }
}
