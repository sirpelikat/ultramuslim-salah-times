package com.ultramuslim.salahtimes;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

public class SalahAudioService extends Service {

    public static final String ACTION_START_PLAYBACK = "com.ultramuslim.salahtimes.START_PLAYBACK";
    public static final String ACTION_STOP_PLAYBACK = "com.ultramuslim.salahtimes.STOP_PLAYBACK";
    private static final String CHANNEL_ADHAN = "salah-adhan-alert-v3";
    private static final String CHANNEL_REMINDER = "salah-reminder-v3";

    private static volatile boolean playing = false;
    private static volatile int currentNotifId = 1001;

    private MediaPlayer mediaPlayer = null;
    private AudioManager audioManager = null;
    private AudioFocusRequest focusRequest = null;
    private PowerManager.WakeLock screenWakeLock = null;
    private long startedAtMs = 0L;
    private boolean hardwareReceiverRegistered = false;

    private final AudioManager.OnAudioFocusChangeListener focusListener = focusChange -> {
        // Stop Adhan cleanly if a phone call or exclusive media takes over,
        // but ignore brief ducking from incoming text notifications.
        if (focusChange == AudioManager.AUDIOFOCUS_LOSS
            || focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            stopEverything();
        }
    };

    private final BroadcastReceiver hardwareStopReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null || intent.getAction() == null) return;
            long elapsed = System.currentTimeMillis() - startedAtMs;
            String action = intent.getAction();
            if ("android.media.VOLUME_CHANGED_ACTION".equals(action) && elapsed > 800L) {
                stopEverything();
            } else if (Intent.ACTION_SCREEN_OFF.equals(action) && elapsed > 2500L) {
                stopEverything();
            }
        }
    };

    public static boolean isPlaying() {
        return playing;
    }

    public static void stopService(Context context) {
        if (context == null) return;
        playing = false;
        try {
            Intent stop = new Intent(context, SalahAudioService.class);
            stop.setAction(ACTION_STOP_PLAYBACK);
            context.stopService(stop);
        } catch (Exception ignored) {}
        try {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && currentNotifId > 0) nm.cancel(currentNotifId);
        } catch (Exception ignored) {}
        try {
            Intent closeUi = new Intent(AdhanAlertActivity.ACTION_CLOSE_ALERT_UI);
            closeUi.setPackage(context.getPackageName());
            context.sendBroadcast(closeUi);
        } catch (Exception ignored) {}
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP_PLAYBACK.equals(intent.getAction())) {
            stopEverything();
            return START_NOT_STICKY;
        }

        int notifId = intent.getIntExtra(SalahAlarmReceiver.EXTRA_NOTIF_ID, 1001);
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        String soundType = intent.getStringExtra("soundType");

        if (title == null) title = "UltraMuslim";
        if (body == null) body = "It is time for Salah.";
        if (soundType == null) soundType = "adhan";

        currentNotifId = notifId;
        startedAtMs = System.currentTimeMillis();
        boolean isAdhan = "subuh".equals(soundType) || "adhan".equals(soundType);

        ensureChannels();
        Notification notification = buildNotification(notifId, title, body, isAdhan);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(notifId, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(notifId, notification);
        }

        wakeScreenBriefly(isAdhan);
        registerHardwareStopReceivers(isAdhan);
        startMediaPlayer(soundType, isAdhan);

        return START_NOT_STICKY;
    }

    private void ensureChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel adhanCh = new NotificationChannel(
            CHANNEL_ADHAN,
            "Salah Adhan Alerts",
            NotificationManager.IMPORTANCE_HIGH
        );
        adhanCh.setDescription("Full Adhan prayer-time alerts with lock-screen wake");
        adhanCh.setSound(null, null);
        adhanCh.enableVibration(true);
        adhanCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(adhanCh);

        NotificationChannel reminderCh = new NotificationChannel(
            CHANNEL_REMINDER,
            "Salah & Hadith Reminders",
            NotificationManager.IMPORTANCE_HIGH
        );
        reminderCh.setDescription("Pre-prayer, uncompleted Salah, and daily Hadith reminders");
        reminderCh.setSound(null, null);
        reminderCh.enableVibration(true);
        reminderCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(reminderCh);
    }

    private Notification buildNotification(int notifId, String title, String body, boolean isAdhan) {
        Intent stopIntent = new Intent(this, SalahAlarmReceiver.class);
        stopIntent.setAction(SalahAlarmReceiver.ACTION_STOP_ADHAN);
        stopIntent.putExtra(SalahAlarmReceiver.EXTRA_NOTIF_ID, notifId);
        PendingIntent stopPending = PendingIntent.getBroadcast(
            this,
            notifId + 50000,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        openIntent.putExtra(SalahAlarmReceiver.EXTRA_STOP_ADHAN, true);
        openIntent.putExtra(SalahAlarmReceiver.EXTRA_NOTIF_ID, notifId);
        PendingIntent openPending = PendingIntent.getActivity(
            this,
            notifId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String expandedBody = isAdhan
            ? body + "\nTap, swipe, press Volume/Power, or tap Turn Off to stop."
            : body;

        NotificationCompat.Builder builder = new NotificationCompat.Builder(
            this,
            isAdhan ? CHANNEL_ADHAN : CHANNEL_REMINDER
        )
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

        if (isAdhan) {
            Intent fullScreenIntent = new Intent(this, AdhanAlertActivity.class);
            fullScreenIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            fullScreenIntent.putExtra("title", title);
            fullScreenIntent.putExtra("body", body);
            PendingIntent fullScreenPending = PendingIntent.getActivity(
                this,
                notifId + 60000,
                fullScreenIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            builder.setFullScreenIntent(fullScreenPending, true);
        }

        return builder.build();
    }

    @SuppressWarnings("deprecation")
    private void wakeScreenBriefly(boolean isAdhan) {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null && !pm.isInteractive()) {
                releaseWakeLock();
                screenWakeLock = pm.newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                    "UltraMuslim:SalahScreenWake"
                );
                screenWakeLock.acquire(isAdhan ? 12_000L : 6_000L);
            }
        } catch (Exception ignored) {}
    }

    private void releaseWakeLock() {
        if (screenWakeLock != null) {
            try {
                if (screenWakeLock.isHeld()) screenWakeLock.release();
            } catch (Exception ignored) {}
            screenWakeLock = null;
        }
    }

    private void registerHardwareStopReceivers(boolean isAdhan) {
        if (!isAdhan || hardwareReceiverRegistered) return;
        try {
            IntentFilter filter = new IntentFilter();
            filter.addAction("android.media.VOLUME_CHANGED_ACTION");
            filter.addAction(Intent.ACTION_SCREEN_OFF);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(hardwareStopReceiver, filter, Context.RECEIVER_EXPORTED);
            } else {
                registerReceiver(hardwareStopReceiver, filter);
            }
            hardwareReceiverRegistered = true;
        } catch (Exception ignored) {}
    }

    private void unregisterHardwareStopReceivers() {
        if (!hardwareReceiverRegistered) return;
        try { unregisterReceiver(hardwareStopReceiver); } catch (Exception ignored) {}
        hardwareReceiverRegistered = false;
    }

    private void requestAudioFocus(AudioAttributes attrs) {
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                .setAudioAttributes(attrs)
                .setOnAudioFocusChangeListener(focusListener)
                .build();
            audioManager.requestAudioFocus(focusRequest);
        } else {
            audioManager.requestAudioFocus(
                focusListener,
                AudioManager.STREAM_ALARM,
                AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
            );
        }
    }

    private void abandonAudioFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
                focusRequest = null;
            } else {
                audioManager.abandonAudioFocus(focusListener);
            }
        } catch (Exception ignored) {}
    }

    private void startMediaPlayer(String soundType, boolean isAdhan) {
        releasePlayer();
        try {
            Uri soundUri;
            int usage;
            if ("subuh".equals(soundType)) {
                soundUri = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.adhan_subuh);
                usage = AudioAttributes.USAGE_ALARM;
            } else if ("adhan".equals(soundType)) {
                soundUri = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.adhan);
                usage = AudioAttributes.USAGE_ALARM;
            } else {
                soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                usage = AudioAttributes.USAGE_NOTIFICATION;
            }

            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(usage)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();

            requestAudioFocus(attrs);

            MediaPlayer player = new MediaPlayer();
            player.setAudioAttributes(attrs);
            player.setDataSource(this, soundUri);
            player.setOnCompletionListener(mp -> {
                if (isAdhan) {
                    stopEverything();
                } else {
                    // For short normal reminders, keep the notification visible after the 1s ping finishes,
                    // just detach foreground service while leaving the notification in the shade.
                    playing = false;
                    releasePlayer();
                    abandonAudioFocus();
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                        stopForeground(STOP_FOREGROUND_DETACH);
                    } else {
                        stopForeground(false);
                    }
                    stopSelf();
                }
            });
            player.prepare();
            player.start();
            mediaPlayer = player;
            playing = true;
        } catch (Exception ignored) {
            stopEverything();
        }
    }

    private void releasePlayer() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
            } catch (Exception ignored) {}
            try { mediaPlayer.release(); } catch (Exception ignored) {}
            mediaPlayer = null;
        }
    }

    private void stopEverything() {
        playing = false;
        releasePlayer();
        abandonAudioFocus();
        unregisterHardwareStopReceivers();
        releaseWakeLock();

        try {
            Intent closeUi = new Intent(AdhanAlertActivity.ACTION_CLOSE_ALERT_UI);
            closeUi.setPackage(getPackageName());
            sendBroadcast(closeUi);
        } catch (Exception ignored) {}

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        stopSelf();
    }

    @Override
    public void onDestroy() {
        playing = false;
        releasePlayer();
        abandonAudioFocus();
        unregisterHardwareStopReceivers();
        releaseWakeLock();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
