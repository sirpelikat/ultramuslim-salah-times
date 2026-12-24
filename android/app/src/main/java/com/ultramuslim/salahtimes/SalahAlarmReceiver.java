package com.ultramuslim.salahtimes;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.PowerManager;

import androidx.core.content.ContextCompat;

public class SalahAlarmReceiver extends BroadcastReceiver {

    public static final String ACTION_TRIGGER_SALAH = "com.ultramuslim.salahtimes.TRIGGER_SALAH";
    public static final String ACTION_STOP_ADHAN = "com.ultramuslim.salahtimes.STOP_ADHAN";
    public static final String EXTRA_STOP_ADHAN = "stopAdhan";
    public static final String EXTRA_NOTIF_ID = "notifId";

    private static final String GUARD_PREFS = "salah_alarm_guard";
    private static final long DEDUP_COOLDOWN_MS = 90_000L;

    public static boolean isPlaying() {
        return SalahAudioService.isPlaying();
    }

    public static void stopPlaybackAndClear(Context context) {
        SalahAudioService.stopService(context);
    }

    public static void clearCooldowns(Context context) {
        if (context == null) return;
        context.getSharedPreferences(GUARD_PREFS, Context.MODE_PRIVATE).edit().clear().apply();
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;

        if (ACTION_STOP_ADHAN.equals(intent.getAction())) {
            int notifId = intent.getIntExtra(EXTRA_NOTIF_ID, -1);
            if (notifId != -1 && notifId != 9999) {
                markEvent(context, "stopped_" + notifId);
            }
            SalahAudioService.stopService(context);
            return;
        }

        if (ACTION_TRIGGER_SALAH.equals(intent.getAction())) {
            int notifId = intent.getIntExtra(EXTRA_NOTIF_ID, 1001);
            String dedupKey = intent.getStringExtra("dedupKey");
            if (dedupKey == null || dedupKey.isEmpty()) {
                dedupKey = "id_" + notifId;
            }

            // Skip dedup only for manual Test button (notifId == 9999)
            if (notifId != 9999 && isRecentlyTriggeredOrStopped(context, dedupKey, notifId)) {
                return;
            }
            if (notifId != 9999) {
                markEvent(context, "fired_" + dedupKey);
            }

            // Brief CPU WakeLock to guarantee ForegroundService starts cleanly while device is asleep
            try {
                PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    PowerManager.WakeLock wl = pm.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK,
                        "UltraMuslim:AlarmBridgeWake"
                    );
                    wl.acquire(4_000L);
                }
            } catch (Exception ignored) {}

            Intent serviceIntent = new Intent(context, SalahAudioService.class);
            serviceIntent.setAction(SalahAudioService.ACTION_START_PLAYBACK);
            serviceIntent.putExtra(EXTRA_NOTIF_ID, notifId);
            serviceIntent.putExtra("title", intent.getStringExtra("title"));
            serviceIntent.putExtra("body", intent.getStringExtra("body"));
            serviceIntent.putExtra("soundType", intent.getStringExtra("soundType"));

            ContextCompat.startForegroundService(context, serviceIntent);
        }
    }

    private static boolean isRecentlyTriggeredOrStopped(Context context, String dedupKey, int notifId) {
        SharedPreferences prefs = context.getSharedPreferences(GUARD_PREFS, Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        long lastFired = prefs.getLong("fired_" + dedupKey, 0L);
        long lastStopped = prefs.getLong("stopped_" + notifId, 0L);
        return (now - lastFired) < DEDUP_COOLDOWN_MS || (now - lastStopped) < DEDUP_COOLDOWN_MS;
    }

    private static void markEvent(Context context, String key) {
        context.getSharedPreferences(GUARD_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putLong(key, System.currentTimeMillis())
            .apply();
    }
}
