package com.ultramuslim.salahtimes;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.PowerManager;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SalahAlarmPlugin.class);
        super.onCreate(savedInstanceState);
        handleNotificationStopIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleNotificationStopIntent(intent);
    }

    /**
     * When the user pulls down the notification bar while the app is open,
     * the activity loses window focus while the screen remains interactive —
     * stop any actively ringing Adhan immediately.
     */
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus && SalahAlarmReceiver.isPlaying()) {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm == null || pm.isInteractive()) {
                SalahAlarmReceiver.stopPlaybackAndClear(this);
            }
        }
    }

    private void handleNotificationStopIntent(Intent intent) {
        if (intent != null && intent.getBooleanExtra(SalahAlarmReceiver.EXTRA_STOP_ADHAN, false)) {
            int notifId = intent.getIntExtra(SalahAlarmReceiver.EXTRA_NOTIF_ID, -1);
            SalahAlarmReceiver.stopPlayback();
            if (notifId != -1) {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.cancel(notifId);
            }
        }
    }
}
