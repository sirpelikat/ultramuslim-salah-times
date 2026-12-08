/** Offline astronomical fallback for daily Salah timings. */
export function calculateOfflinePrayerTimes(lat, lng, method, school) {
  const now = new Date();
  const tz = -now.getTimezoneOffset() / 60;
  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;

  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const a = Math.floor((14 - m) / 12);
  const y2 = y + 4800 - a;
  const m2 = m + 12 * a - 3;
  const jd =
    d +
    Math.floor((153 * m2 + 2) / 5) +
    365 * y2 +
    Math.floor(y2 / 4) -
    Math.floor(y2 / 100) +
    Math.floor(y2 / 400) -
    32045 -
    0.5;
  const D = jd - 2451545.0;

  const g = (357.529 + 0.98560028 * D) % 360;
  const q = (280.459 + 0.98564736 * D) % 360;
  const L = (q + 1.915 * Math.sin(g * rad) + 0.020 * Math.sin(2 * g * rad)) % 360;
  const e = 23.439 - 0.00000036 * D;
  const RA = (Math.atan2(Math.cos(e * rad) * Math.sin(L * rad), Math.cos(L * rad)) * deg) / 15;
  const decl = Math.asin(Math.sin(e * rad) * Math.sin(L * rad)) * deg;
  const eqT = q / 15 - ((RA + 24) % 24);
  const dhuhr = 12 + tz - lng / 15 - eqT;

  function sunAngleTime(angle, isMorning) {
    const cosH =
      (-Math.sin(angle * rad) - Math.sin(lat * rad) * Math.sin(decl * rad)) /
      (Math.cos(lat * rad) * Math.cos(decl * rad));
    if (cosH < -1 || cosH > 1) return dhuhr;
    const H = (Math.acos(cosH) * deg) / 15;
    return isMorning ? dhuhr - H : dhuhr + H;
  }

  const angles = {
    17: [20, 18],
    3: [18, 17],
    2: [15, 15],
    4: [18.5, 18],
    5: [19.5, 17.5],
    1: [18, 18],
  }[method] || [18, 17];

  const shadowFactor = school === 1 ? 2 : 1;
  const asrAngle = -Math.atan(1 / (shadowFactor + Math.tan(Math.abs(lat - decl) * rad))) * deg;

  const fmt = (hrs) => {
    const totalMin = Math.round((((hrs % 24) + 24) % 24) * 60) % 1440;
    const h = Math.floor(totalMin / 60);
    const min = totalMin % 60;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  };

  return {
    Fajr: fmt(sunAngleTime(angles[0], true)),
    Sunrise: fmt(sunAngleTime(0.833, true)),
    Dhuhr: fmt(dhuhr),
    Asr: fmt(sunAngleTime(asrAngle, false)),
    Maghrib: fmt(sunAngleTime(0.833, false)),
    Isha: fmt(sunAngleTime(angles[1], false)),
  };
}
