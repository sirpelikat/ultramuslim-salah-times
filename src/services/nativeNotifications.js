import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PRAYERS_META, SALAH_END_BOUNDARIES, UNCOMPLETED_REMINDER_MINUTES } from '../data/constants.js';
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

function getLabel(key) {
  const meta = PRAYERS_META.find((p) => p.key === key);
  return meta ? meta.label : key;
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

/**
 * Schedule native OS prayer alarms:
 * - Before-prayer reminder (if enabled)
 * - At-prayer-time Adhan or Normal notification (if enabled)
 * - Uncompleted Salah reminders at 30, 20, and 10 min before the next prayer time
 */
export async function scheduleNativePrayerNotifications() {
  if (!isNativePlatform() || !state.timings) return;

  try {
    const perm = await getNativeNotificationPermission();
    if (perm !== 'granted') return;

    const now = Date.now();
    const todayTracker = storage.getJSON('um_tracker', {})[getTodayKey()] || {};
    const tomorrowTimings = calculateOfflinePrayerTimes(
      state.location.lat,
      state.location.lng,
      state.method,
      state.school,
      new Date(now + 86400000)
    );
    const dayAfterTimings = calculateOfflinePrayerTimes(
      state.location.lat,
      state.location.lng,
      state.method,
      state.school,
      new Date(now + 2 * 86400000)
    );

    const days = [
      { offsetDays: 0, timings: state.timings, nextDayTimings: tomorrowTimings, tracker: todayTracker },
      { offsetDays: 1, timings: tomorrowTimings, nextDayTimings: dayAfterTimings, tracker: {} },
    ];

    const alarms = [];
    let nextId = 1001;

    days.forEach(({ offsetDays, timings, nextDayTimings, tracker }) => {
      if (!timings) return;

      // 1. Standard Before & During alerts
      PRAYERS_META.forEach((p) => {
        if (!state.remindersEnabled[p.key] || !timings[p.key]) return;
        const prayerDate = parseTimeToDate(timings[p.key], offsetDays);
        const timeLabel = format12Hour(timings[p.key]);

        if (state.alertBeforeMinutes > 0) {
          const beforeDate = new Date(prayerDate.getTime() - state.alertBeforeMinutes * 60000);
          if (beforeDate.getTime() > now + 2000) {
            const unit = state.alertBeforeMinutes === 1 ? 'minute' : 'minutes';
            alarms.push({
              id: nextId++,
              title: `UltraMuslim — ${p.label}`,
              body: `${p.label} is in ${state.alertBeforeMinutes} ${unit} (${timeLabel}).`,
              atMs: beforeDate.getTime(),
              soundType: getSoundType(p.key, 'before'),
            });
          }
        }

        if (state.alertDuring && prayerDate.getTime() > now + 2000) {
          alarms.push({
            id: nextId++,
            title: `UltraMuslim — ${p.label}`,
            body: `It is now time for ${p.label} (${timeLabel}).`,
            atMs: prayerDate.getTime(),
            soundType: getSoundType(p.key, 'during'),
          });
        }
      });

      // 2. Uncompleted Salah reminders (30, 20, 10 min before the next prayer time)
      if (state.uncompletedReminders) {
        SALAH_END_BOUNDARIES.forEach(({ prayerKey, nextKey, nextDayOffset }) => {
          if (!state.remindersEnabled[prayerKey] || tracker[prayerKey]) return;
          const startStr = timings[prayerKey];
          const endSource = nextDayOffset === 1 ? nextDayTimings : timings;
          const endStr = endSource?.[nextKey];
          if (!startStr || !endStr) return;

          const startDate = parseTimeToDate(startStr, offsetDays);
          const endDate = parseTimeToDate(endStr, offsetDays + nextDayOffset);
          const prayerLabel = getLabel(prayerKey);
          const nextLabel = getLabel(nextKey);
          const endLabel = format12Hour(endStr);

          UNCOMPLETED_REMINDER_MINUTES.forEach((minsLeft) => {
            const alertMs = endDate.getTime() - minsLeft * 60000;
            if (alertMs > now + 2000 && alertMs > startDate.getTime()) {
              alarms.push({
                id: nextId++,
                title: `Complete ${prayerLabel}`,
                body: `${prayerLabel} is not yet completed — ${minsLeft} min left before ${nextLabel} (${endLabel}).`,
                atMs: alertMs,
                soundType: 'normal',
              });
            }
          });
        });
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
