import { CURATED_DAILY_CONTENT, REFLECTION_TOPICS } from '../data/dailyContent.js';
import { fetchLiveHadithPool, HADIS_COLLECTIONS, searchHadithLive } from '../services/hadithApi.js';
import { scheduleNativePrayerNotifications } from '../services/nativeNotifications.js';
import { state } from '../state/store.js';
import { storage } from '../utils/storage.js';
import { els } from './elements.js';
import { animateReveal } from './motion.js';
import { showToast } from './toast.js';

let livePool = [];
let searchResults = null;
let currentPool = [];
let currentIndex = 0;
let viewingSaved = false;
let currentSourceLabel = 'Offline Collection';

function getTimeOfDayBucket() {
  const h = new Date().getHours();
  if (h >= 4 && h < 11) return 'morning';
  if (h >= 11 && h < 18) return 'day';
  return 'evening';
}

function buildEffectivePool() {
  if (viewingSaved) {
    return state.savedReflections || [];
  }
  if (searchResults !== null) {
    return searchResults;
  }

  const types = state.reflectionTypes?.length ? state.reflectionTypes : ['hadith', 'ayah', 'dua'];
  const topics = state.reflectionTopics?.length ? state.reflectionTopics : REFLECTION_TOPICS.map((t) => t.id);
  const bucket = getTimeOfDayBucket();

  const localFiltered = CURATED_DAILY_CONTENT.filter(
    (item) =>
      types.includes(item.type) &&
      item.topics.some((t) => topics.includes(t))
  );

  // Prioritize time-of-day matching local entries (e.g., Morning Adhkar after Subuh)
  const prioritizedLocal = [
    ...localFiltered.filter((i) => i.timeOfDay === bucket),
    ...localFiltered.filter((i) => i.timeOfDay !== bucket),
  ];

  const apiItems = types.includes('hadith') ? livePool : [];
  const combined = [...apiItems, ...prioritizedLocal];
  return combined.length > 0 ? combined : CURATED_DAILY_CONTENT;
}

function isSaved(id) {
  return (state.savedReflections || []).some((item) => item.id === id);
}

function getCurrentItem() {
  currentPool = buildEffectivePool();
  if (!currentPool.length) return null;
  if (currentIndex >= currentPool.length || currentIndex < 0) currentIndex = 0;
  return currentPool[currentIndex];
}

function formatTypeBadge(type, lang) {
  const map = {
    hadith: lang === 'bm' ? 'Hadis' : 'Hadith',
    ayah: lang === 'bm' ? 'Ayat Al-Quran' : 'Quran Ayah',
    dua: lang === 'bm' ? 'Doa & Zikir' : 'Daily Dua',
  };
  return map[type] || 'Reflection';
}

export function renderReflectionCard({ animate = false } = {}) {
  if (!els.reflectionBody) return;
  const lang = state.contentLang === 'en' ? 'en' : 'bm';
  const item = getCurrentItem();

  if (els.reflectionHeading) {
    els.reflectionHeading.textContent = lang === 'bm' ? 'Hadis & Renungan Harian' : 'Daily Hadith & Reflection';
  }
  if (els.reflectionSourceBadge) {
    els.reflectionSourceBadge.textContent = viewingSaved
      ? (lang === 'bm' ? 'Simpanan Anda' : 'Your Saved')
      : searchResults !== null
        ? (lang === 'bm' ? `Carian (${currentPool.length})` : `Search (${currentPool.length})`)
        : currentSourceLabel;
  }
  if (els.langToggleBtn) {
    els.langToggleBtn.textContent = lang === 'bm' ? 'BM' : 'EN';
  }
  if (els.savedReflectionsCount) {
    els.savedReflectionsCount.textContent = String((state.savedReflections || []).length);
  }
  if (els.savedReflectionsBtn) {
    els.savedReflectionsBtn.classList.toggle('bg-goldWarm', viewingSaved);
    els.savedReflectionsBtn.classList.toggle('text-midnight', viewingSaved);
    els.savedReflectionsBtn.classList.toggle('border-goldWarm', viewingSaved);
    els.savedReflectionsBtn.classList.toggle('bg-white/15', !viewingSaved);
    els.savedReflectionsBtn.classList.toggle('text-white', !viewingSaved);
  }

  if (!item) {
    els.reflectionBody.innerHTML = `
      <p class="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
        ${viewingSaved
          ? (lang === 'bm' ? 'Belum ada hadis disimpan. Tekan ikon simpan untuk menyimpan kegemaran anda.' : 'No saved reflections yet. Tap Save on any Hadith or Dua to keep it here.')
          : (lang === 'bm' ? 'Tiada hasil ditemui. Cuba kata kunci lain atau pilih topik.' : 'No results found. Try another keyword or select more topics.')}
      </p>
    `;
    return;
  }

  const mainText = lang === 'bm' ? (item.bm || item.en) : (item.en || item.bm);
  const saved = isSaved(item.id);
  const typeLabel = formatTypeBadge(item.type, lang);
  const apiLangNote = item.origin === 'api' && lang === 'en'
    ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">BM (hadis.my)</span>'
    : '';

  els.reflectionBody.innerHTML = `
    <div class="flex flex-wrap items-center gap-1.5 mb-3">
      <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-goldWarm/20 text-emerald-800 dark:text-goldSoft">${typeLabel}</span>
      ${item.grade ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${item.grade}</span>` : ''}
      ${apiLangNote}
      <span class="ml-auto text-[11px] text-slate-400 tabular-nums">${currentIndex + 1} / ${currentPool.length}</span>
    </div>

    ${state.showArabic && item.arabic ? `
      <p dir="rtl" lang="ar" class="font-serif text-lg sm:text-xl leading-loose text-right text-emerald-950 dark:text-ivory mb-3 select-text">
        ${item.arabic}
      </p>
    ` : ''}

    <p class="text-sm sm:text-[15px] leading-relaxed text-slate-700 dark:text-slate-200 select-text">
      ${mainText}
    </p>

    <div class="mt-3 pt-3 border-t border-emerald-900/10 dark:border-midnightBorder flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
      <span class="font-semibold text-emerald-800 dark:text-goldSoft">${item.source}</span>
      ${item.narrator && item.narrator !== item.source ? `<span>${item.narrator}</span>` : ''}
    </div>
  `;

  if (els.bookmarkReflectionBtn) {
    els.bookmarkReflectionBtn.setAttribute('aria-pressed', String(saved));
    els.bookmarkReflectionBtn.innerHTML = `
      <svg class="w-4 h-4" fill="${saved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-3.5L5 21V5z"/>
      </svg>
      <span>${saved ? (lang === 'bm' ? 'Disimpan' : 'Saved') : (lang === 'bm' ? 'Simpan' : 'Save')}</span>
    `;
  }

  if (animate) {
    animateReveal(els.reflectionBody, 4);
  }
}

export function renderTopicChips() {
  if (!els.reflectionTopicsGrid) return;
  const lang = state.contentLang === 'en' ? 'en' : 'bm';
  els.reflectionTopicsGrid.innerHTML = REFLECTION_TOPICS.map((t) => {
    const active = state.reflectionTopics.includes(t.id);
    return `
      <button type="button" data-topic="${t.id}" class="topic-chip pressable min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border ${
        active
          ? 'bg-emerald-700 dark:bg-goldWarm text-white dark:text-midnight border-emerald-700 dark:border-goldWarm'
          : 'bg-ivory dark:bg-midnight text-slate-600 dark:text-slate-300 border-emerald-900/15 dark:border-midnightBorder'
      }">
        ${lang === 'bm' ? t.labelBm : t.labelEn}
      </button>
    `;
  }).join('');
}

export function renderCollectionSelect() {
  if (!els.hadisCollectionSelect) return;
  els.hadisCollectionSelect.innerHTML = HADIS_COLLECTIONS.map(
    (c) => `<option value="${c.slug}">${c.name}</option>`
  ).join('');
  els.hadisCollectionSelect.value = state.hadisCollection || 'all';
}

export async function loadLiveHadiths({ forceRefresh = false } = {}) {
  const { items, source } = await fetchLiveHadithPool({
    collection: state.hadisCollection,
    topics: state.reflectionTopics,
    forceRefresh,
  });
  livePool = items;
  currentSourceLabel = items.length > 0 ? source : 'Offline Collection';
  if (!viewingSaved && searchResults === null) {
    currentIndex = 0;
    renderReflectionCard({ animate: forceRefresh });
  }
}

export function initReflectionView() {
  renderCollectionSelect();
  renderTopicChips();

  if (els.showArabicCheckbox) {
    els.showArabicCheckbox.checked = state.showArabic;
    els.showArabicCheckbox.addEventListener('change', (e) => {
      state.showArabic = e.target.checked;
      storage.set('um_show_arabic', state.showArabic);
      renderReflectionCard({ animate: true });
    });
  }

  // Content type checkboxes (Hadith / Ayah / Dua)
  document.querySelectorAll('.reflection-type-cb').forEach((cb) => {
    cb.checked = state.reflectionTypes.includes(cb.value);
    cb.addEventListener('change', () => {
      const checked = Array.from(document.querySelectorAll('.reflection-type-cb'))
        .filter((el) => el.checked)
        .map((el) => el.value);
      state.reflectionTypes = checked.length > 0 ? checked : ['hadith'];
      if (checked.length === 0) cb.checked = true;
      storage.setJSON('um_reflection_types', state.reflectionTypes);
      searchResults = null;
      viewingSaved = false;
      currentIndex = 0;
      renderReflectionCard({ animate: true });
    });
  });

  // Topic chip toggle
  els.reflectionTopicsGrid?.addEventListener('click', (e) => {
    const btn = e.target.closest('.topic-chip');
    if (!btn) return;
    const topicId = btn.dataset.topic;
    const exists = state.reflectionTopics.includes(topicId);
    if (exists && state.reflectionTopics.length === 1) return; // keep at least 1
    state.reflectionTopics = exists
      ? state.reflectionTopics.filter((id) => id !== topicId)
      : [...state.reflectionTopics, topicId];
    storage.setJSON('um_reflection_topics', state.reflectionTopics);
    searchResults = null;
    viewingSaved = false;
    currentIndex = 0;
    renderTopicChips();
    renderReflectionCard({ animate: true });
    loadLiveHadiths({ forceRefresh: false });
    scheduleNativePrayerNotifications();
  });

  // Collection filter
  els.hadisCollectionSelect?.addEventListener('change', (e) => {
    state.hadisCollection = e.target.value;
    storage.set('um_hadis_collection', state.hadisCollection);
    searchResults = null;
    viewingSaved = false;
    currentIndex = 0;
    loadLiveHadiths({ forceRefresh: true });
  });

  // EN / BM switcher
  els.langToggleBtn?.addEventListener('click', () => {
    state.contentLang = state.contentLang === 'bm' ? 'en' : 'bm';
    storage.set('um_content_lang', state.contentLang);
    renderTopicChips();
    renderReflectionCard({ animate: true });
    scheduleNativePrayerNotifications();
  });

  // Toggle Personalise / Search panel
  els.togglePersonaliseBtn?.addEventListener('click', () => {
    const wasHidden = els.reflectionPersonalisePanel.classList.contains('hidden');
    els.reflectionPersonalisePanel.classList.toggle('hidden');
    if (wasHidden) animateReveal(els.reflectionPersonalisePanel, -4);
  });

  // Toggle Saved list view
  els.savedReflectionsBtn?.addEventListener('click', () => {
    viewingSaved = !viewingSaved;
    searchResults = null;
    currentIndex = 0;
    renderReflectionCard({ animate: true });
  });

  // Next / Shuffle reflection
  els.nextReflectionBtn?.addEventListener('click', async () => {
    currentPool = buildEffectivePool();
    if (currentPool.length > 1) {
      currentIndex = (currentIndex + 1) % currentPool.length;
      renderReflectionCard({ animate: true });
    } else if (!viewingSaved) {
      await loadLiveHadiths({ forceRefresh: true });
    }
  });

  // Bookmark / Save (persists full normalized item so API Hadiths work offline)
  els.bookmarkReflectionBtn?.addEventListener('click', () => {
    const item = getCurrentItem();
    if (!item) return;
    if (isSaved(item.id)) {
      state.savedReflections = state.savedReflections.filter((x) => x.id !== item.id);
      if (viewingSaved && currentIndex >= state.savedReflections.length) {
        currentIndex = Math.max(0, state.savedReflections.length - 1);
      }
    } else {
      state.savedReflections = [item, ...state.savedReflections];
    }
    storage.setJSON('um_saved_reflections', state.savedReflections);
    renderReflectionCard();
  });

  // Share / Copy
  els.shareReflectionBtn?.addEventListener('click', async () => {
    const item = getCurrentItem();
    if (!item) return;
    const lang = state.contentLang === 'en' ? 'en' : 'bm';
    const text = `${item.arabic ? item.arabic + '\n\n' : ''}${lang === 'bm' ? (item.bm || item.en) : (item.en || item.bm)}\n— ${item.source} (UltraMuslim)`;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.source, text });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(lang === 'bm' ? 'Disalin' : 'Copied', lang === 'bm' ? 'Hadis telah disalin ke papan keratan.' : 'Reflection copied to clipboard.');
      }
    } catch {}
  });

  // Live Hadis Search (service.hadis.my/api/v1/hadis/search?q=...)
  els.hadisSearchForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = els.hadisSearchInput.value.trim();
    if (!q) {
      searchResults = null;
      viewingSaved = false;
      currentIndex = 0;
      renderReflectionCard({ animate: true });
      return;
    }
    els.hadisSearchStatus.textContent = state.contentLang === 'bm' ? 'Mencari hadis...' : 'Searching hadiths...';
    els.hadisSearchStatus.classList.remove('hidden');

    const { items, source } = await searchHadithLive(q, state.hadisCollection);
    searchResults = items;
    viewingSaved = false;
    currentIndex = 0;
    currentSourceLabel = source;
    els.hadisSearchStatus.textContent = items.length
      ? `${items.length} ${state.contentLang === 'bm' ? 'hadis ditemui' : 'matches found'} (${source})`
      : (state.contentLang === 'bm' ? 'Tiada hadis ditemui untuk carian ini.' : 'No hadiths found for this query.');
    renderReflectionCard({ animate: true });
  });

  els.clearHadisSearchBtn?.addEventListener('click', () => {
    els.hadisSearchInput.value = '';
    els.hadisSearchStatus.classList.add('hidden');
    searchResults = null;
    currentIndex = 0;
    renderReflectionCard({ animate: true });
  });

  renderReflectionCard();
  loadLiveHadiths();
}
