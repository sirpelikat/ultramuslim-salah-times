import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PRAYERS_META, SALAH_END_BOUNDARIES, UNCOMPLETED_REMINDER_MINUTES } from '../data/constants.js';
import { CURATED_DAILY_CONTENT } from '../data/dailyContent.js';
import { buildDailyHadithNotification, buildPrayerNotification } from '../data/notificationMessages.js';
import { state } from '../state/store.js';
import { calculateOfflinePrayerTimes } from '../utils/offlinePrayer.js';
import { storage } from '../utils/storage.js';
import { format12Hour, getTodayKey, parseTimeToDate } from '../utils/time.js';

const SalahAlarm = registerPlugin('SalahAlarm');

export function isNativePlatform() {
  return Capacitor.isNativePlatform();
}

export function isNativeAndroid() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

function getSoundType(prayerKey, phase) {
  if (state.alertSound === 'adhan' && phase === 'during' && prayerKey !== 'Sunrise') {
    return prayerKey === 'Fajr' ? 'subuh' : 'adhan';
  }
  return 'normal';
}

export async function getNativeNotificationPermission() {
  if (!isNativePlatform()) return 'denied';
  try {
    const res = await LocalNotifications.checkPermissions();
    return res.display;
  } catch {
    return 'denied';
  }
}

export async function requestNativeNotificationPermission() {
  if (!isNativePlatform()) return 'denied';
  try {
    const res = await LocalNotifications.requestPermissions();
    return res.display;
  } catch {
    return 'denied';
  }
}

export async function getAndroidReliabilityStatus() {
  if (!isNativeAndroid()) return null;
  try {
    return await SalahAlarm.getReliabilityStatus();
  } catch {
    return null;
  }
}

export async function openAndroidExactAlarmSettings() {
  if (!isNativeAndroid()) return;
  try { await SalahAlarm.openExactAlarmSettings(); } catch {}
}

export async function openAndroidBatterySettings() {
  if (!isNativeAndroid()) return;
  try { await SalahAlarm.openBatterySettings(); } catch {}
}

export async function openAndroidFullScreenSettings() {
  if (!isNativeAndroid()) return;
  try { await SalahAlarm.openFullScreenSettings(); } catch {}
}

export async function openAndroidAutoStartSettings() {
  if (!isNativeAndroid()) return;
  try { await SalahAlarm.openAutoStartSettings(); } catch {}
}

export async function resetAndRescheduleAlarms() {
  if (isNativeAndroid()) {
    try { await SalahAlarm.clearCooldowns(); } catch {}
  }
  await scheduleNativePrayerNotifications();
}

function getDailyReflectionForDayOffset(offsetDays) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  const seed = d.getFullYear() * 1000 + (d.getMonth() + 1) * 40 + d.getDate();
  const pool = CURATED_DAILY_CONTENT.filter((item) => {
    if (state.reflectionTopics?.length > 0) {
      return item.topics.some((t) => state.reflectionTopics.includes(t));
    }
    return true;
  });
  const list = pool.length > 0 ? pool : CURATED_DAILY_CONTENT;
  return list[seed % list.length];
}

/**
 * Schedule native OS prayer alarms:
 * - Before-prayer reminder (friendly copy)
 * - At-prayer-time Adhan (Doze-exempt AlarmClock) or Normal notification
 * - Uncompleted Salah reminders at 30, 20, and 10 min before next prayer
 * - Optional Daily Hadith notification at user's chosen time
 */
export async function scheduleNativePrayerNotifications() {
  if (!isNativePlatform() || !state.timings) return;

  try {
    const perm = await getNativeNotificationPermission();
    if (perm !== 'granted') return;

    const now = Date.now();
    const minLeadMs = 15000; // Prevents double-scheduling an alarm that just fired
    const lang = state.contentLang || 'bm';
    const todayTracker = storage.getJSON('um_tracker', {})[getTodayKey()] || {};
    const tomorrowDate = new Date(now + 86400000);
    const tomorrowTimings = calculateOfflinePrayerTimes(
      state.location.lat,
      state.location.lng,
      state.method,
      state.school,
      tomorrowDate
    );
    const dayAfterTimings = calculateOfflinePrayerTimes(
      state.location.lat,
      state.location.lng,
      state.method,
      state.school,
      new Date(now + 2 * 86400000)
    );

    const days = [
      { offsetDays: 0, dateKey: getTodayKey(new Date(now)), timings: state.timings, nextDayTimings: tomorrowTimings, tracker: todayTracker },
      { offsetDays: 1, dateKey: getTodayKey(tomorrowDate), timings: tomorrowTimings, nextDayTimings: dayAfterTimings, tracker: {} },
    ];

    const alarms = [];
    let nextId = 1001;

    days.forEach(({ offsetDays, dateKey, timings, nextDayTimings, tracker }) => {
      if (!timings) return;

      // 1. Standard Before & During alerts
      PRAYERS_META.forEach((p) => {
        if (!state.remindersEnabled[p.key] || !timings[p.key]) return;
        const prayerDate = parseTimeToDate(timings[p.key], offsetDays);
        const timeLabel = format12Hour(timings[p.key]);

        if (state.alertBeforeMinutes > 0) {
          const beforeDate = new Date(prayerDate.getTime() - state.alertBeforeMinutes * 60000);
          if (beforeDate.getTime() > now + minLeadMs) {
            const copy = buildPrayerNotification({
              lang,
              phase: 'before',
              prayerKey: p.key,
              mins: state.alertBeforeMinutes,
              timeLabel,
              dateKey,
            });
            alarms.push({
              id: nextId++,
              title: copy.title,
              body: copy.body,
              atMs: beforeDate.getTime(),
              soundType: getSoundType(p.key, 'before'),
              dedupKey: `${dateKey}_${p.key}_before_${state.alertBeforeMinutes}`,
            });
          }
        }

        if (state.alertDuring && prayerDate.getTime() > now + minLeadMs) {
          const copy = buildPrayerNotification({
            lang,
            phase: 'during',
            prayerKey: p.key,
            timeLabel,
            dateKey,
          });
          alarms.push({
            id: nextId++,
            title: copy.title,
            body: copy.body,
            atMs: prayerDate.getTime(),
            soundType: getSoundType(p.key, 'during'),
            dedupKey: `${dateKey}_${p.key}_during`,
          });
        }
      });

      // 2. Uncompleted Salah reminders (30, 20, 10 min before next prayer)
      if (state.uncompletedReminders) {
        SALAH_END_BOUNDARIES.forEach(({ prayerKey, nextKey, nextDayOffset }) => {
          if (!state.remindersEnabled[prayerKey] || tracker[prayerKey]) return;
          const startStr = timings[prayerKey];
          const endSource = nextDayOffset === 1 ? nextDayTimings : timings;
          const endStr = endSource?.[nextKey];
          if (!startStr || !endStr) return;

          const startDate = parseTimeToDate(startStr, offsetDays);
          const endDate = parseTimeToDate(endStr, offsetDays + nextDayOffset);
          const endLabel = format12Hour(endStr);

          UNCOMPLETED_REMINDER_MINUTES.forEach((minsLeft) => {
            const alertMs = endDate.getTime() - minsLeft * 60000;
            if (alertMs > now + minLeadMs && alertMs > startDate.getTime()) {
              const copy = buildPrayerNotification({
                lang,
                phase: 'uncompleted',
                prayerKey,
                nextKey,
                mins: minsLeft,
                timeLabel: endLabel,
                dateKey,
              });
              alarms.push({
                id: nextId++,
                title: copy.title,
                body: copy.body,
                atMs: alertMs,
                soundType: 'normal',
                dedupKey: `${dateKey}_${prayerKey}_uncompleted_${minsLeft}`,
              });
            }
          });
        });
      }

      // 3. Optional Daily Hadith Notification
      if (state.dailyHadithNotif && state.dailyHadithTime) {
        const hadithDate = parseTimeToDate(state.dailyHadithTime, offsetDays);
        if (hadithDate.getTime() > now + minLeadMs) {
          const item = getDailyReflectionForDayOffset(offsetDays);
          const copy = buildDailyHadithNotification(item, lang, dateKey);
          alarms.push({
            id: nextId++,
            title: copy.title,
            body: copy.body,
            atMs: hadithDate.getTime(),
            soundType: 'normal',
            dedupKey: `${dateKey}_daily_hadith`,
          });
        }
      }
    });

    if (isNativeAndroid()) {
      await SalahAlarm.scheduleAlarms({ alarms });
      return;
    }

    const pending = await LocalNotifications.getPending();
    if (pending.notifications && pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }
    if (alarms.length > 0) {
      await LocalNotifications.schedule({
        notifications: alarms.map((a) => ({
          id: a.id,
          title: a.title,
          body: a.body,
          schedule: { at: new Date(a.atMs), allowWhileIdle: true },
        })),
      });
    }
  } catch (err) {
    console.warn('Failed to schedule native notifications:', err);
  }
}

export async function sendNativeTestNotification(title, body, { prayerKey = 'Dhuhr', phase = 'during' } = {}) {
  if (!isNativePlatform()) return;
  try {
    const perm = await getNativeNotificationPermission();
    if (perm !== 'granted') return;

    if (isNativeAndroid()) {
      await SalahAlarm.triggerNow({
        title,
        body,
        soundType: getSoundType(prayerKey, phase),
      });
      return;
    }

    await LocalNotifications.schedule({
      notifications: [
        {
          id: 9999,
          title,
          body,
          schedule: { at: new Date(Date.now() + 1000) },
        },
      ],
    });
  } catch (err) {
    console.warn('Test native notification failed:', err);
  }
}

export async function stopNativeAlarmSound() {
  if (!isNativeAndroid()) return;
  try {
    await SalahAlarm.stopSound();
  } catch {}
}
