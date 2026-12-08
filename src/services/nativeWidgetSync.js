import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { state } from '../state/store.js';

/**
 * Persist current prayer timings and location to Capacitor Preferences
 * (Android SharedPreferences / iOS UserDefaults) so native home-screen widgets
 * can display up-to-date Salah times even offline.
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
  } catch (err) {
    console.warn('Widget sync failed:', err);
  }
}
