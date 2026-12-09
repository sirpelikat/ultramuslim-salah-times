import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { state } from '../state/store.js';

const SalahAlarm = registerPlugin('SalahAlarm');

/**
 * Persist current prayer timings and location to Capacitor Preferences
 * (Android SharedPreferences / iOS UserDefaults) and refresh Android home-screen widgets.
 */
export async function syncWidgetData() {
  if (!Capacitor.isNativePlatform() || !state.timings) return;
  try {
    await Preferences.set({
      key: 'um_widget_data',
      value: JSON.stringify({
        locationName: state.location?.name || '',
        hijriDate: state.hijriDate || '',
        timings: state.timings,
        updatedAt: Date.now(),
      }),
    });
    if (Capacitor.getPlatform() === 'android') {
      await SalahAlarm.refreshWidgets();
    }
  } catch (err) {
    console.warn('Widget sync failed:', err);
  }
}
