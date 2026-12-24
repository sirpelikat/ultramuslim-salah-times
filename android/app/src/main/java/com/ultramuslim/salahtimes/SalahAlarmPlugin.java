package com.ultramuslim.salahtimes;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "SalahAlarm")
public class SalahAlarmPlugin extends Plugin {

    private static final int MAX_ALARM_SLOTS = 120;
    private static final String STORE_PREFS = "salah_alarm_store";
    private static final String KEY_ALARMS_JSON = "scheduled_alarms_json";

    @PluginMethod
    public void scheduleAlarms(PluginCall call) {
        JSArray alarms = call.getArray("alarms");
        Context context = getContext();
        if (alarms == null) {
            call.resolve();
            return;
        }

        // Persist alarms so SalahBootReceiver can restore them after device reboot
        context.getSharedPreferences(STORE_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_ALARMS_JSON, alarms.toString())
            .apply();

        applyAlarmSchedule(context, alarms);
        call.resolve();
    }

    public static void reschedulePersistedAlarms(Context context) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(STORE_PREFS, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_ALARMS_JSON, null);
            if (raw == null || raw.isEmpty()) return;
            JSONArray alarms = new JSONArray(raw);
            applyAlarmSchedule(context, alarms);
        } catch (Exception ignored) {}
    }

    private static void applyAlarmSchedule(Context context, JSONArray alarms) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null || alarms == null) return;

        cancelExistingAlarms(context, am);

        boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
        long now = System.currentTimeMillis();

        for (int i = 0; i < alarms.length() && i < MAX_ALARM_SLOTS; i++) {
            try {
                JSONObject item = alarms.getJSONObject(i);
                int id = item.optInt("id", 1001 + i);
                long atMs = item.getLong("atMs");
                if (atMs <= now + 5_000L) continue;

                String title = item.optString("title", "UltraMuslim");
                String body = item.optString("body", "It is time for Salah.");
                String soundType = item.optString("soundType", "adhan");
                String dedupKey = item.optString("dedupKey", "id_" + id);

                Intent intent = new Intent(context, SalahAlarmReceiver.class);
                intent.setAction(SalahAlarmReceiver.ACTION_TRIGGER_SALAH);
                intent.putExtra(SalahAlarmReceiver.EXTRA_NOTIF_ID, id);
                intent.putExtra("title", title);
                intent.putExtra("body", body);
                intent.putExtra("soundType", soundType);
                intent.putExtra("dedupKey", dedupKey);

                PendingIntent pi = PendingIntent.getBroadcast(
                    context,
                    id,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );

                boolean isPrimaryAdhan = "adhan".equals(soundType) || "subuh".equals(soundType);
                if (canExact && isPrimaryAdhan) {
                    // Doze-exempt clock alarm (same priority class as Android Clock / Muslim Pro)
                    Intent showIntent = new Intent(context, MainActivity.class);
                    PendingIntent showPending = PendingIntent.getActivity(
                        context,
                        id + 70000,
                        showIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    );
                    am.setAlarmClock(new AlarmManager.AlarmClockInfo(atMs, showPending), pi);
                } else if (canExact) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, pi);
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, pi);
                }
            } catch (Exception ignored) {}
        }
    }

    @PluginMethod
    public void stopSound(PluginCall call) {
        SalahAudioService.stopService(getContext());
        call.resolve();
    }

    @PluginMethod
    public void cancelAll(PluginCall call) {
        Context context = getContext();
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null) cancelExistingAlarms(context, am);
        context.getSharedPreferences(STORE_PREFS, Context.MODE_PRIVATE).edit().remove(KEY_ALARMS_JSON).apply();
        SalahAlarmReceiver.clearCooldowns(context);
        SalahAudioService.stopService(context);
        call.resolve();
    }

    @PluginMethod
    public void clearCooldowns(PluginCall call) {
        SalahAlarmReceiver.clearCooldowns(getContext());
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
        intent.putExtra("dedupKey", "test_" + System.currentTimeMillis());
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

    @PluginMethod
    public void getReliabilityStatus(PluginCall call) {
        Context context = getContext();
        boolean notificationsEnabled = NotificationManagerCompat.from(context).areNotificationsEnabled();

        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        boolean exactAlarmAllowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.S
            || (am != null && am.canScheduleExactAlarms());

        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        boolean batteryUnrestricted = Build.VERSION.SDK_INT < Build.VERSION_CODES.M
            || (pm != null && pm.isIgnoringBatteryOptimizations(context.getPackageName()));

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        boolean fullScreenAllowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE
            || (nm != null && nm.canUseFullScreenIntent());

        JSObject res = new JSObject();
        res.put("notificationsEnabled", notificationsEnabled);
        res.put("exactAlarmAllowed", exactAlarmAllowed);
        res.put("batteryUnrestricted", batteryUnrestricted);
        res.put("fullScreenAllowed", fullScreenAllowed);
        res.put("manufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "");
        call.resolve(res);
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                Intent i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                i.setData(Uri.parse("package:" + context.getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(i);
                call.resolve();
                return;
            } catch (Exception ignored) {}
        }
        openAppDetails(context);
        call.resolve();
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                i.setData(Uri.parse("package:" + context.getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(i);
                call.resolve();
                return;
            } catch (Exception ignored) {}
        }
        openAppDetails(context);
        call.resolve();
    }

    @PluginMethod
    public void openFullScreenSettings(PluginCall call) {
        Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT);
                i.setData(Uri.parse("package:" + context.getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(i);
                call.resolve();
                return;
            } catch (Exception ignored) {}
        }
        openAppDetails(context);
        call.resolve();
    }

    @PluginMethod
    public void openAutoStartSettings(PluginCall call) {
        Context context = getContext();
        Intent[] oemIntents = new Intent[] {
            // Xiaomi / Redmi / POCO (MIUI & HyperOS)
            new Intent().setComponent(new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")),
            // Oppo / Realme (ColorOS)
            new Intent().setComponent(new ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity")),
            new Intent().setComponent(new ComponentName("com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity")),
            // Vivo (Funtouch / OriginOS)
            new Intent().setComponent(new ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity")),
            new Intent().setComponent(new ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity")),
            // Huawei / Honor
            new Intent().setComponent(new ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity")),
            // OnePlus
            new Intent().setComponent(new ComponentName("com.oneplus.security", "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity")),
            // Samsung Device Care
            new Intent().setComponent(new ComponentName("com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity"))
        };

        for (Intent intent : oemIntents) {
            try {
                if (context.getPackageManager().resolveActivity(intent, 0) != null) {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(intent);
                    call.resolve();
                    return;
                }
            } catch (Exception ignored) {}
        }
        openAppDetails(context);
        call.resolve();
    }

    private static void openAppDetails(Context context) {
        try {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            i.setData(Uri.parse("package:" + context.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(i);
        } catch (Exception ignored) {}
    }

    private static void cancelExistingAlarms(Context context, AlarmManager am) {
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
