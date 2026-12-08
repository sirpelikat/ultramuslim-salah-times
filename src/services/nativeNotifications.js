import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PRAYERS_META } from '../data/constants.js';
import { state } from '../state/store.js';
import { calculateOfflinePrayerTimes } from '../utils/offlinePrayer.js';
import { format12Hour, parseTimeToDate } from '../utils/time.js';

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
  return 'chime';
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
 * Schedule native OS prayer alarms (wakes screen on lock & stops Adhan on notification swipe).
 */
export async function scheduleNativePrayerNotifications() {
  if (!isNativePlatform() || !state.timings) return;

  try {
    const perm = await getNativeNotificationPermission();
    if (perm !== 'granted') return;

    const now = Date.now();
    const tomorrowTimings = calculateOfflinePrayerTimes(
      state.location.lat,
      state.location.lng,
      state.method,
      state.school,
      new Date(now + 86400000)
    );

    const days = [
      { offsetDays: 0, timings: state.timings },
      { offsetDays: 1, timings: tomorrowTimings },
    ];

    const alarms = [];
    let nextId = 1001;

    days.forEach(({ offsetDays, timings }) => {
      if (!timings) return;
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
    await SalahAlarm.cancelAll();
    await scheduleNativePrayerNotifications();
  } catch {}
}
