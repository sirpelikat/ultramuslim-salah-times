package com.ultramuslim.salahtimes;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Re-arms all persisted UltraMuslim prayer alarms automatically after
 * device reboot, clock/timezone changes, or app updates.
 */
public class SalahBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        SalahAlarmPlugin.reschedulePersistedAlarms(context);
    }
}
