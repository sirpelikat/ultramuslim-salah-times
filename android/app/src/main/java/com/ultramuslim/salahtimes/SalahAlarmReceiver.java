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
    private static final String CHANNEL_ID = "salah-alarm-v1";
    private static MediaPlayer activePlayer = null;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;

        if (ACTION_STOP_ADHAN.equals(intent.getAction())) {
            int notifId = intent.getIntExtra("notifId", 1001);
            stopPlayback();
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(notifId);
            return;
        }

        if (ACTION_TRIGGER_SALAH.equals(intent.getAction())) {
            int notifId = intent.getIntExtra("notifId", 1001);
            String title = intent.getStringExtra("title");
            String body = intent.getStringExtra("body");
            String soundType = intent.getStringExtra("soundType");

            if (title == null) title = "UltraMuslim";
            if (body == null) body = "It is time for Salah.";
            if (soundType == null) soundType = "adhan";

            wakeScreen(context);
            startPlayback(context, soundType, notifId);
            postNotification(context, notifId, title, body);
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
    }

    private static synchronized void startPlayback(Context context, String soundType, int notifId) {
        stopPlayback();
        try {
            Uri soundUri;
            if ("subuh".equals(soundType)) {
                soundUri = Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.adhan_subuh);
            } else if ("adhan".equals(soundType)) {
                soundUri = Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.adhan);
            } else {
                soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            }

            MediaPlayer player = new MediaPlayer();
            player.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
            );
            player.setDataSource(context, soundUri);
            player.setOnCompletionListener(mp -> {
                stopPlayback();
                NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.cancel(notifId);
            });
            player.prepare();
            player.start();
            activePlayer = player;
        } catch (Exception ignored) {
            stopPlayback();
        }
    }

    private static void postNotification(Context context, int notifId, String title, String body) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "Salah Prayer Alerts",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("Prayer time Adhan and reminder alerts");
            ch.setSound(null, null); // MediaPlayer handles Adhan audio so swipe-to-dismiss stops it cleanly
            ch.enableVibration(true);
            ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }

        Intent stopIntent = new Intent(context, SalahAlarmReceiver.class);
        stopIntent.setAction(ACTION_STOP_ADHAN);
        stopIntent.putExtra("notifId", notifId);
        PendingIntent stopPending = PendingIntent.getBroadcast(
            context,
            notifId + 50000,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPending = PendingIntent.getActivity(
            context,
            notifId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(openPending)
            .setDeleteIntent(stopPending)
            .addAction(0, "Stop", stopPending);

        nm.notify(notifId, builder.build());
    }
}
