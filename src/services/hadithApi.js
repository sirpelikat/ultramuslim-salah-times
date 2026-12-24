import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { CURATED_DAILY_CONTENT, REFLECTION_TOPICS } from '../data/dailyContent.js';
import { storage } from '../utils/storage.js';
import { getTodayKey } from '../utils/time.js';

const API_BASE = 'https://service.hadis.my/api/v1';
const CACHE_KEY = 'um_hadis_api_cache_v1';

export const HADIS_COLLECTIONS = [
  { slug: 'all', name: 'All 9 Collections / Semua 9 Kitab' },
  { slug: 'bukhari', name: 'Sahih Bukhari' },
  { slug: 'muslim', name: 'Sahih Muslim' },
  { slug: 'tirmidzi', name: 'Sunan Tirmidzi' },
  { slug: 'abu-daud', name: 'Sunan Abu Dawud' },
  { slug: 'nasai', name: 'Sunan An-Nasai' },
  { slug: 'ibnu-majah', name: 'Sunan Ibnu Majah' },
  { slug: 'malik', name: 'Muwatta Malik' },
  { slug: 'darimi', name: 'Sunan Ad-Darimi' },
  { slug: 'ahmad', name: 'Musnad Ahmad' },
];

const COLLECTION_LABELS = {
  bukhari: 'Sahih al-Bukhari',
  muslim: 'Sahih Muslim',
  'abu-daud': 'Sunan Abu Dawud',
  tirmidzi: 'Sunan at-Tirmidzi',
  nasai: 'Sunan an-Nasai',
  'ibnu-majah': 'Sunan Ibnu Majah',
  ahmad: 'Musnad Ahmad',
  darimi: 'Sunan ad-Darimi',
  malik: 'Muwatta Malik',
};

function getApiKey() {
  const custom = storage.get('um_hadis_api_key', '');
  if (custom && custom.trim()) return custom.trim();
  return (import.meta.env.VITE_HADIS_API_KEY || '').trim();
}

/**
 * Perform GET request against service.hadis.my.
 * Uses CapacitorHttp on Android/iOS native (bypasses WebView CORS cleanly) and fetch() on web.
 */
async function hadisGet(path) {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error('No Hadis API key configured');

  const url = `${API_BASE}${path}`;
  const headers = { 'X-API-Key': apiKey };

  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({ url, headers });
    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
    return typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  }

  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function normalizeHadisItem(raw, topics = ['salah']) {
  const colSlug = raw.collection || 'bukhari';
  const colName = COLLECTION_LABELS[colSlug] || colSlug;
  const num = raw.id || raw.number || '';
  const bmText = (raw.melayu || raw.indonesia || '').trim();
  return {
    id: `hadismy-${colSlug}-${num}`,
    type: 'hadith',
    topics,
    timeOfDay: 'any',
    arabic: (raw.arab || '').trim(),
    bm: bmText,
    en: bmText, // service.hadis.my provides Arab, Melayu & Indonesia
    narrator: colName,
    source: num ? `${colName} #${num}` : colName,
    grade: colSlug === 'bukhari' || colSlug === 'muslim' ? 'Sahih' : 'Hadis',
    origin: 'api',
  };
}

/**
 * Fetch a daily batch of Hadiths from service.hadis.my (cached 24h in localStorage),
 * falling back cleanly to the curated offline library when offline or CORS-restricted.
 */
export async function fetchLiveHadithPool({ collection = 'all', topics = [], forceRefresh = false } = {}) {
  const today = getTodayKey();
  const cacheBucket = `${today}_${collection}_${topics.slice().sort().join(',') || 'all'}`;
  const cache = storage.getJSON(CACHE_KEY, {});

  if (!forceRefresh && cache[cacheBucket]?.length > 0) {
    return { items: cache[cacheBucket], source: 'hadis.my API (Cached)' };
  }

  try {
    let items = [];
    // If specific topics are selected, search by a matching BM keyword for personalised results
    if (topics.length > 0 && topics.length < REFLECTION_TOPICS.length) {
      const pickedTopicId = topics[Math.floor(Math.random() * topics.length)];
      const topicMeta = REFLECTION_TOPICS.find((t) => t.id === pickedTopicId);
      const keyword = topicMeta ? topicMeta.searchBm : 'solat';
      const colParam = collection && collection !== 'all' ? `&collection=${encodeURIComponent(collection)}` : '';
      const json = await hadisGet(`/hadis/search?q=${encodeURIComponent(keyword)}&limit=10${colParam}`);
      const results = json?.data?.results || json?.data?.hadis || [];
      items = results
        .filter((r) => !collection || collection === 'all' || r.collection === collection)
        .map((r) => normalizeHadisItem(r, [pickedTopicId]));
    }

    // Fallback or general random Hadith from selected collection
    if (items.length === 0) {
      const colParam = collection && collection !== 'all' ? `?collection=${encodeURIComponent(collection)}` : '';
      const json = await hadisGet(`/hadis/random${colParam}`);
      const list = json?.data?.hadis || [];
      items = list.map((r) => normalizeHadisItem(r, ['salah']));
    }

    if (items.length > 0) {
      // Keep only today's cache entries to avoid bloating localStorage
      const pruned = { [cacheBucket]: items };
      storage.setJSON(CACHE_KEY, pruned);
      return { items, source: 'hadis.my API' };
    }
  } catch (err) {
    console.warn('Hadis API unavailable, using offline collection:', err?.message || err);
  }

  return { items: [], source: 'Offline Collection' };
}

/** Live keyword search across all 9 collections in Arabic, Malay, or Indonesian. */
export async function searchHadithLive(query, collection = 'all') {
  const q = (query || '').trim();
  if (!q) return { items: [], source: 'Offline Collection' };

  try {
    const colParam = collection && collection !== 'all' ? `&collection=${encodeURIComponent(collection)}` : '';
    const json = await hadisGet(`/hadis/search?q=${encodeURIComponent(q)}&limit=12${colParam}`);
    const results = json?.data?.results || json?.data?.hadis || [];
    const filtered = results.filter((r) => !collection || collection === 'all' || r.collection === collection);
    if (filtered.length > 0) {
      return {
        items: filtered.map((r) => normalizeHadisItem(r, [])),
        source: 'hadis.my API',
      };
    }
  } catch (err) {
    console.warn('Hadis live search failed, searching offline:', err?.message || err);
  }

  const lower = q.toLowerCase();
  const localMatches = CURATED_DAILY_CONTENT.filter(
    (item) =>
      item.en.toLowerCase().includes(lower) ||
      item.bm.toLowerCase().includes(lower) ||
      item.arabic.includes(q) ||
      item.source.toLowerCase().includes(lower)
  );
  return { items: localMatches, source: 'Offline Collection' };
}
