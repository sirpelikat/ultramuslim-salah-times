package com.ultramuslim.salahtimes;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

@CapacitorPlugin(name = "SalahAlarm")
public class SalahAlarmPlugin extends Plugin {

    private static final int MAX_ALARM_SLOTS = 120;

    @PluginMethod
    public void scheduleAlarms(PluginCall call) {
        JSArray alarms = call.getArray("alarms");
        Context context = getContext();
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null || alarms == null) {
            call.resolve();
            return;
        }

        cancelExistingAlarms(context, am);

        boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();

        for (int i = 0; i < alarms.length() && i < MAX_ALARM_SLOTS; i++) {
            try {
                JSONObject item = alarms.getJSONObject(i);
                int id = item.optInt("id", 1001 + i);
                long atMs = item.getLong("atMs");
                String title = item.optString("title", "UltraMuslim");
                String body = item.optString("body", "It is time for Salah.");
                String soundType = item.optString("soundType", "adhan");

                Intent intent = new Intent(context, SalahAlarmReceiver.class);
                intent.setAction(SalahAlarmReceiver.ACTION_TRIGGER_SALAH);
                intent.putExtra(SalahAlarmReceiver.EXTRA_NOTIF_ID, id);
                intent.putExtra("title", title);
                intent.putExtra("body", body);
                intent.putExtra("soundType", soundType);

                PendingIntent pi = PendingIntent.getBroadcast(
                    context,
                    id,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );

                if (canExact) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, pi);
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, pi);
                }
            } catch (Exception ignored) {}
        }

        call.resolve();
    }

    @PluginMethod
    public void stopSound(PluginCall call) {
        SalahAlarmReceiver.stopPlaybackAndClear(getContext());
        call.resolve();
    }

    @PluginMethod
    public void cancelAll(PluginCall call) {
        Context context = getContext();
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null) cancelExistingAlarms(context, am);
        SalahAlarmReceiver.stopPlaybackAndClear(context);
        call.resolve();
    }

    @PluginMethod
    public void triggerNow(PluginCall call) {
        Context context = getContext();
        Intent intent = new Intent(context, SalahAlarmReceiver.class);
        intent.setAction(SalahAlarmReceiver.ACTION_TRIGGER_SALAH);
        intent.putExtra(SalahAlarmReceiver.EXTRA_NOTIF_ID, 9999);
        intent.putExtra("title", call.getString("title", "UltraMuslim"));
        intent.putExtra("body", call.getString("body", "Test Salah Alert"));
        intent.putExtra("soundType", call.getString("soundType", "adhan"));
        context.sendBroadcast(intent);
        call.resolve();
    }

    @PluginMethod
    public void refreshWidgets(PluginCall call) {
        Context context = getContext();
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(context, SalahWidgetProvider.class));
        if (ids != null && ids.length > 0) {
            Intent updateIntent = new Intent(context, SalahWidgetProvider.class);
            updateIntent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
            updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
            context.sendBroadcast(updateIntent);
        }
        call.resolve();
    }

    private void cancelExistingAlarms(Context context, AlarmManager am) {
        for (int id = 1001; id < 1001 + MAX_ALARM_SLOTS; id++) {
            Intent intent = new Intent(context, SalahAlarmReceiver.class);
            intent.setAction(SalahAlarmReceiver.ACTION_TRIGGER_SALAH);
            PendingIntent pi = PendingIntent.getBroadcast(
                context,
                id,
                intent,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
            );
            if (pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
        }
    }
}
