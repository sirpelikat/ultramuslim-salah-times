const PRAYER_NAMES_BM = {
  Fajr: 'Subuh',
  Sunrise: 'Syuruk',
  Dhuhr: 'Zohor',
  Asr: 'Asar',
  Maghrib: 'Maghrib',
  Isha: 'Isyak',
};

const PRAYER_NAMES_EN = {
  Fajr: 'Fajr',
  Sunrise: 'Sunrise',
  Dhuhr: 'Dhuhr',
  Asr: 'Asr',
  Maghrib: 'Maghrib',
  Isha: 'Isha',
};

const BEFORE_TEMPLATES = {
  en: [
    ({ prayer, mins, time }) => `${prayer} is in ${mins} min (${time}) — take a gentle breath and prepare for wudhu.`,
    ({ prayer, mins, time }) => `Heads up! ${prayer} begins in ${mins} min (${time}) — a peaceful pause is coming up.`,
    ({ prayer, mins, time }) => `Almost time for ${prayer} (${mins} min left, ${time}) — wrap up nicely and get ready.`,
  ],
  bm: [
    ({ prayer, mins, time }) => `Waktu ${prayer} dalam ${mins} minit lagi (${time}) — jom bersiap dan berwuduk dengan tenang.`,
    ({ prayer, mins, time }) => `${prayer} hampir tiba (${mins} minit lagi, ${time}) — rehatkan sebentar urusan dunia.`,
    ({ prayer, mins, time }) => `Persediaan solat: ${prayer} masuk dalam ${mins} minit (${time}). Semoga dipermudahkan.`,
  ],
};

const DURING_TEMPLATES = {
  en: {
    Fajr: [
      ({ time }) => `Good morning! Fajr is here (${time}) — prayer is better than sleep.`,
      ({ time }) => `Start your day with barakah — Fajr time has arrived (${time}).`,
      ({ time }) => `Peaceful dawn (${time}) — rise gently for Fajr prayer.`,
    ],
    Sunrise: [
      ({ time }) => `Sunrise has begun (${time}). May your morning be filled with barakah.`,
    ],
    Dhuhr: [
      ({ time }) => `Take a mindful midday pause — Dhuhr time has arrived (${time}).`,
      ({ time }) => `Step away from the rush and reconnect with Allah — time for Dhuhr (${time}).`,
      ({ time }) => `Dhuhr is here (${time}). Refresh your heart with Salah.`,
    ],
    Asr: [
      ({ time }) => `Afternoon peace — Asr prayer time is now (${time}).`,
      ({ time }) => `Take a calm breath this afternoon — it's time for Asr (${time}).`,
      ({ time }) => `Asr has entered (${time}). Pause and guard your afternoon prayer.`,
    ],
    Maghrib: [
      ({ time }) => `The sun has set — welcome the evening with Maghrib prayer (${time}).`,
      ({ time }) => `Evening gratitude — Maghrib time is here (${time}).`,
      ({ time }) => `Maghrib has arrived (${time}). Let's pause and pray.`,
    ],
    Isha: [
      ({ time }) => `End your day in peace — Isha prayer time has arrived (${time}).`,
      ({ time }) => `Before you rest tonight, take a quiet moment for Isha (${time}).`,
      ({ time }) => `Isha is here (${time}). Wrap up your day with serenity and dua.`,
    ],
  },
  bm: {
    Fajr: [
      ({ time }) => `Selamat pagi! Waktu Subuh telah masuk (${time}) — solat itu lebih baik daripada tidur.`,
      ({ time }) => `Mulakan hari dengan keberkatan — jom tunaikan solat Subuh (${time}).`,
      ({ time }) => `Assalamualaikum, fajar telah menyingsing (${time}) — mari dirikan Subuh.`,
    ],
    Sunrise: [
      ({ time }) => `Waktu Syuruk telah tiba (${time}). Semoga pagi anda diberkati.`,
    ],
    Dhuhr: [
      ({ time }) => `Rehatkan minda seketika — waktu Zohor telah masuk (${time}).`,
      ({ time }) => `Luangkan masa sebentar di tengah hari untuk solat Zohor (${time}).`,
      ({ time }) => `Waktu Zohor telah tiba (${time}) — tenangkan hati dengan solat.`,
    ],
    Asr: [
      ({ time }) => `Tenangkan petang anda — waktu Asar telah masuk (${time}).`,
      ({ time }) => `Jom berhenti seketika dan tunaikan solat Asar (${time}).`,
      ({ time }) => `Waktu Asar telah tiba (${time}) — semoga dipermudahkan urusan petang ini.`,
    ],
    Maghrib: [
      ({ time }) => `Matahari telah terbenam — waktu Maghrib telah masuk (${time}).`,
      ({ time }) => `Sambut senja dengan kesyukuran — mari solat Maghrib (${time}).`,
      ({ time }) => `Waktu Maghrib telah tiba (${time}) — jom dirikan solat bersama.`,
    ],
    Isha: [
      ({ time }) => `Akhiri hari dengan ketenangan — waktu Isyak telah masuk (${time}).`,
      ({ time }) => `Sebelum berehat malam ini, jom tunaikan solat Isyak (${time}).`,
      ({ time }) => `Waktu Isyak telah tiba (${time}) — semoga malam anda penuh ketenangan.`,
    ],
  },
};

const UNCOMPLETED_TEMPLATES = {
  en: {
    30: [
      ({ prayer, next, time }) => `Gentle reminder: you still have 30 min to complete ${prayer} before ${next} (${time}).`,
      ({ prayer, next, time }) => `Friendly nudge — ${prayer} isn't checked off yet (30 min left before ${next}, ${time}).`,
    ],
    20: [
      ({ prayer, next, time }) => `20 min left for ${prayer} — take a quick pause to pray before ${next} (${time}).`,
      ({ prayer, next, time }) => `Don't miss ${prayer} today — 20 minutes remaining before ${next} (${time}).`,
    ],
    10: [
      ({ prayer, next, time }) => `Last 10 minutes before ${next} (${time})! Let's complete ${prayer} right away.`,
      ({ prayer, next, time }) => `Almost ${next} (${time}) — only 10 min left to finish ${prayer}.`,
    ],
  },
  bm: {
    30: [
      ({ prayer, next, time }) => `Peringatan mesra: masih ada 30 minit untuk solat ${prayer} sebelum ${next} (${time}).`,
      ({ prayer, next, time }) => `Jangan lupa ${prayer} ya — berbaki 30 minit sebelum masuk waktu ${next} (${time}).`,
    ],
    20: [
      ({ prayer, next, time }) => `Tinggal 20 minit lagi untuk ${prayer} — jom luangkan sedikit masa sebelum ${next} (${time}).`,
      ({ prayer, next, time }) => `Masih sempat! 20 minit lagi untuk selesaikan ${prayer} sebelum ${next} (${time}).`,
    ],
    10: [
      ({ prayer, next, time }) => `10 minit terakhir sebelum ${next} (${time})! Jom segera tunaikan ${prayer}.`,
      ({ prayer, next, time }) => `Hampir masuk waktu ${next} (${time}) — tinggal 10 minit lagi untuk solat ${prayer}.`,
    ],
  },
};

const HADITH_TITLES = {
  en: ["Today's Hadith & Reflection", 'A Moment of Peace', 'Daily Islamic Reminder'],
  bm: ['Hadis & Renungan Hari Ini', 'Inspirasi Harian', 'Peringatan Hati Hari Ini'],
};

function pickVariant(list, seed) {
  if (!list || list.length === 0) return null;
  const idx = Math.abs(seed) % list.length;
  return list[idx];
}

function hashSeed(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function getPrayerDisplayName(key, lang = 'en') {
  return (lang === 'bm' ? PRAYER_NAMES_BM[key] : PRAYER_NAMES_EN[key]) || key;
}

export function buildPrayerNotification({
  lang = 'en',
  phase = 'during',
  prayerKey = 'Dhuhr',
  nextKey = '',
  mins = 0,
  timeLabel = '',
  dateKey = '',
}) {
  const safeLang = lang === 'bm' ? 'bm' : 'en';
  const prayer = getPrayerDisplayName(prayerKey, safeLang);
  const next = getPrayerDisplayName(nextKey, safeLang);
  const seed = hashSeed(`${dateKey}_${prayerKey}_${phase}_${mins}`);

  if (phase === 'before') {
    const fn = pickVariant(BEFORE_TEMPLATES[safeLang], seed);
    return {
      title: safeLang === 'bm' ? `Hampir Waktu ${prayer}` : `${prayer} Coming Up`,
      body: fn({ prayer, mins, time: timeLabel }),
    };
  }

  if (phase === 'uncompleted') {
    const bucket = UNCOMPLETED_TEMPLATES[safeLang][mins] || UNCOMPLETED_TEMPLATES[safeLang][30];
    const fn = pickVariant(bucket, seed);
    return {
      title: safeLang === 'bm' ? `Jom Sempurnakan ${prayer}` : `Complete ${prayer}`,
      body: fn({ prayer, next, time: timeLabel }),
    };
  }

  const pool = DURING_TEMPLATES[safeLang][prayerKey] || DURING_TEMPLATES[safeLang].Dhuhr;
  const fn = pickVariant(pool, seed);
  return {
    title: safeLang === 'bm' ? `Waktu ${prayer}` : `Time for ${prayer}`,
    body: fn({ prayer, time: timeLabel }),
  };
}

export function buildDailyHadithNotification(item, lang = 'en', dateKey = '') {
  const safeLang = lang === 'bm' ? 'bm' : 'en';
  const title = pickVariant(HADITH_TITLES[safeLang], hashSeed(`${dateKey}_hadith`));
  const text = (safeLang === 'bm' ? (item.bm || item.en) : (item.en || item.bm)) || '';
  const trimmed = text.length > 135 ? `${text.slice(0, 132).trim()}...` : text;
  return {
    title,
    body: `${trimmed} — ${item.source}`,
  };
}
