package com.ultramuslim.salahtimes;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.util.Calendar;

public class SalahWidgetProvider extends AppWidgetProvider {

    private static final String[] PRAYER_KEYS = {"Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"};

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId);
        }
    }

    static void updateWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_salah);

        Intent launchIntent = new Intent(context, MainActivity.class);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            context,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);

        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        String raw = prefs.getString("um_widget_data", null);

        if (raw != null) {
            try {
                JSONObject data = new JSONObject(raw);
                String locationName = data.optString("locationName", "UltraMuslim");
                JSONObject timings = data.optJSONObject("timings");
                views.setTextViewText(R.id.widget_location, locationName);

                if (timings != null) {
                    views.setTextViewText(R.id.widget_fajr, formatCompact(timings.optString("Fajr", "--:--")));
                    views.setTextViewText(R.id.widget_dhuhr, formatCompact(timings.optString("Dhuhr", "--:--")));
                    views.setTextViewText(R.id.widget_asr, formatCompact(timings.optString("Asr", "--:--")));
                    views.setTextViewText(R.id.widget_maghrib, formatCompact(timings.optString("Maghrib", "--:--")));
                    views.setTextViewText(R.id.widget_isha, formatCompact(timings.optString("Isha", "--:--")));

                    String nextText = computeNextPrayer(timings);
                    views.setTextViewText(R.id.widget_next_prayer, nextText);
                }
            } catch (Exception ignored) {
                views.setTextViewText(R.id.widget_next_prayer, "Open UltraMuslim to sync");
            }
        } else {
            views.setTextViewText(R.id.widget_next_prayer, "Open UltraMuslim to sync");
        }

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    private static String computeNextPrayer(JSONObject timings) {
        Calendar now = Calendar.getInstance();
        int nowMinutes = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);

        for (String key : PRAYER_KEYS) {
            String hhmm = timings.optString(key, "");
            int mins = parseMinutes(hhmm);
            if (mins > nowMinutes) {
                return "Next: " + key + " • " + format12Hour(hhmm);
            }
        }
        String fajr = timings.optString("Fajr", "--:--");
        return "Next: Fajr • " + format12Hour(fajr);
    }

    private static int parseMinutes(String hhmm) {
        try {
            String[] parts = hhmm.split(":");
            return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
        } catch (Exception e) {
            return -1;
        }
    }

    private static String formatCompact(String hhmm) {
        try {
            String[] parts = hhmm.split(":");
            int h = Integer.parseInt(parts[0]);
            int m = Integer.parseInt(parts[1]);
            int h12 = h % 12 == 0 ? 12 : h % 12;
            return h12 + ":" + (m < 10 ? "0" + m : String.valueOf(m));
        } catch (Exception e) {
            return hhmm;
        }
    }

    private static String format12Hour(String hhmm) {
        try {
            String[] parts = hhmm.split(":");
            int h = Integer.parseInt(parts[0]);
            int m = Integer.parseInt(parts[1]);
            String ampm = h >= 12 ? "PM" : "AM";
            int h12 = h % 12 == 0 ? 12 : h % 12;
            return h12 + ":" + (m < 10 ? "0" + m : String.valueOf(m)) + " " + ampm;
        } catch (Exception e) {
            return hhmm;
        }
    }
}
