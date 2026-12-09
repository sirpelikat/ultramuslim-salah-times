package com.ultramuslim.salahtimes;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;

public class SalahAlarmReceiver extends BroadcastReceiver {

    public static final String ACTION_TRIGGER_SALAH = "com.ultramuslim.salahtimes.TRIGGER_SALAH";
    public static final String ACTION_STOP_ADHAN = "com.ultramuslim.salahtimes.STOP_ADHAN";
    public static final String EXTRA_STOP_ADHAN = "stopAdhan";
    public static final String EXTRA_NOTIF_ID = "notifId";
    private static final String CHANNEL_ID = "salah-alarm-v2";

    private static MediaPlayer activePlayer = null;
    private static int activeNotifId = -1;

    public static synchronized boolean isPlaying() {
        try {
            return activePlayer != null && activePlayer.isPlaying();
        } catch (Exception e) {
            return false;
        }
    }

    public static synchronized void stopPlaybackAndClear(Context context) {
        int idToCancel = activeNotifId;
        stopPlayback();
        if (context != null && idToCancel != -1) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(idToCancel);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;

        if (ACTION_STOP_ADHAN.equals(intent.getAction())) {
            int notifId = intent.getIntExtra(EXTRA_NOTIF_ID, activeNotifId != -1 ? activeNotifId : 1001);
            stopPlayback();
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(notifId);
            return;
        }

        if (ACTION_TRIGGER_SALAH.equals(intent.getAction())) {
            int notifId = intent.getIntExtra(EXTRA_NOTIF_ID, 1001);
            String title = intent.getStringExtra("title");
            String body = intent.getStringExtra("body");
            String soundType = intent.getStringExtra("soundType");

            if (title == null) title = "UltraMuslim";
            if (body == null) body = "It is time for Salah.";
            if (soundType == null) soundType = "adhan";

            wakeScreen(context);
            startPlayback(context, soundType, notifId);
            postNotification(context, notifId, title, body, soundType);
        }
    }

    @SuppressWarnings("deprecation")
    private static void wakeScreen(Context context) {
        try {
            PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            if (pm != null && !pm.isInteractive()) {
                PowerManager.WakeLock wl = pm.newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                    "UltraMuslim:SalahWakeLock"
                );
                wl.acquire(10_000L);
            }
        } catch (Exception ignored) {}
    }

    public static synchronized void stopPlayback() {
        if (activePlayer != null) {
            try {
                if (activePlayer.isPlaying()) activePlayer.stop();
            } catch (Exception ignored) {}
            try {
                activePlayer.release();
            } catch (Exception ignored) {}
            activePlayer = null;
        }
        activeNotifId = -1;
    }

    private static synchronized void startPlayback(Context context, String soundType, int notifId) {
        stopPlayback();
        try {
            Uri soundUri;
            int audioUsage;
            if ("subuh".equals(soundType)) {
                soundUri = Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.adhan_subuh);
                audioUsage = AudioAttributes.USAGE_ALARM;
            } else if ("adhan".equals(soundType)) {
                soundUri = Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.adhan);
                audioUsage = AudioAttributes.USAGE_ALARM;
            } else {
                soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                audioUsage = AudioAttributes.USAGE_NOTIFICATION;
            }

            MediaPlayer player = new MediaPlayer();
            player.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(audioUsage)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            );
            player.setDataSource(context, soundUri);
            player.setOnCompletionListener(mp -> {
                stopPlayback();
                if ("subuh".equals(soundType) || "adhan".equals(soundType)) {
                    NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm != null) nm.cancel(notifId);
                }
            });
            player.prepare();
            player.start();
            activePlayer = player;
            activeNotifId = notifId;
        } catch (Exception ignored) {
            stopPlayback();
        }
    }

    private static void postNotification(Context context, int notifId, String title, String body, String soundType) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "Salah Prayer Alerts",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("Prayer time Adhan and Salah completion reminders");
            ch.setSound(null, null); // MediaPlayer handles Adhan/normal audio so notification bar actions stop it immediately
            ch.enableVibration(true);
            ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }

        Intent stopIntent = new Intent(context, SalahAlarmReceiver.class);
        stopIntent.setAction(ACTION_STOP_ADHAN);
        stopIntent.putExtra(EXTRA_NOTIF_ID, notifId);
        PendingIntent stopPending = PendingIntent.getBroadcast(
            context,
            notifId + 50000,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        // Tapping the notification in the notification bar opens the app AND immediately stops playback
        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        openIntent.putExtra(EXTRA_STOP_ADHAN, true);
        openIntent.putExtra(EXTRA_NOTIF_ID, notifId);
        PendingIntent openPending = PendingIntent.getActivity(
            context,
            notifId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        boolean isAdhan = "subuh".equals(soundType) || "adhan".equals(soundType);
        String expandedBody = isAdhan
            ? body + "\nTap, swipe, or press Turn Off to stop Adhan."
            : body;

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(expandedBody))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(isAdhan ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(openPending)
            .setDeleteIntent(stopPending)
            .addAction(0, isAdhan ? "Turn Off Adhan" : "Dismiss", stopPending);

        nm.notify(notifId, builder.build());
    }
}
