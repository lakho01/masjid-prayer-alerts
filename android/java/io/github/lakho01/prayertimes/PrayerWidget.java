package io.github.lakho01.prayertimes;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.text.SpannableString;
import android.text.format.DateFormat;
import android.text.style.StyleSpan;
import android.util.SizeF;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** The Home Screen widget. The app hands it the setup, and it works everything else out on the phone. */
public final class PrayerWidget extends AppWidgetProvider {
    static final String REFRESH = "io.github.lakho01.prayertimes.REFRESH";
    private static final int SMALL = 0, MEDIUM = 1, LARGE = 2, ROOMY = 3, TINY = 4, LOW = 5, TIGHT = 6;   // roomy: medium with larger text. tiny: a small one with less in it. tight and low: medium ones

    @Override public void onReceive(Context context, Intent intent) {
        // A tick of our own alarm, a new clock or zone, another language, or an update of the app.
        if (Intent.ACTION_TIME_CHANGED.equals(intent.getAction()) || Intent.ACTION_TIMEZONE_CHANGED.equals(intent.getAction()) || Intent.ACTION_LOCALE_CHANGED.equals(intent.getAction())
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction()) || REFRESH.equals(intent.getAction())) refresh(context);
        else super.onReceive(context, intent);
    }
    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) { refresh(context); }
    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) { refresh(context); }
    @Override public void onDisabled(Context context) { ((AlarmManager) context.getSystemService(Context.ALARM_SERVICE)).cancel(alarm(context)); }

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, PrayerWidget.class));
        if (ids.length == 0) return;
        long now = System.currentTimeMillis();
        Times times = load(context);
        Times.Now n = times == null ? null : times.now(now);
        for (int id : ids) manager.updateAppWidget(id, sized(context, times, n, now, manager.getAppWidgetOptions(id)));
        if (n != null) schedule(context, n.refreshAt + 500);
    }

    static Times load(Context context) {
        String setup = context.getSharedPreferences("widget", Context.MODE_PRIVATE).getString("setup", null);
        try { return setup == null ? null : new Times(setup, ZoneId.systemDefault()); } catch (Exception e) { return null; }
    }

    private static PendingIntent alarm(Context context) {
        return PendingIntent.getBroadcast(context, 0, new Intent(context, PrayerWidget.class).setAction(REFRESH), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    /** Redraws at the next change. It never wakes a sleeping phone: a late redraw then comes when the screen is next used. */
    private static void schedule(Context context, long at) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) alarms.setExact(AlarmManager.RTC, at, alarm(context));
        else alarms.set(AlarmManager.RTC, at, alarm(context));
    }

    static RemoteViews sized(Context context, Times times, Times.Now n, long now, Bundle options) {
        if (Build.VERSION.SDK_INT >= 31) {   // the launcher picks the largest one that fits, also while the widget is being resized
            Map<SizeF, RemoteViews> sizes = new HashMap<SizeF, RemoteViews>();
            sizes.put(new SizeF(110, 100), build(context, times, n, now, TINY));
            sizes.put(new SizeF(150, 140), build(context, times, n, now, SMALL));
            sizes.put(new SizeF(250, 100), build(context, times, n, now, LOW));
            sizes.put(new SizeF(290, 140), build(context, times, n, now, TIGHT));
            sizes.put(new SizeF(290, 158), build(context, times, n, now, MEDIUM));
            sizes.put(new SizeF(320, 170), build(context, times, n, now, ROOMY));
            sizes.put(new SizeF(270, 300), build(context, times, n, now, LARGE));
            return new RemoteViews(sizes);
        }
        int width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 300), height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 140);
        boolean narrow = width < 250;
        return build(context, times, n, now, narrow ? (width < 150 || height < 140 ? TINY : SMALL) : width < 290 || height < 140 ? LOW : height >= 300 ? LARGE : width >= 320 && height >= 170 ? ROOMY : height >= 158 ? MEDIUM : TIGHT);
    }

    static RemoteViews build(Context c, Times times, Times.Now n, long now, int size) {
        RemoteViews v; boolean roomy = size == ROOMY, tiny = size == TINY, low = size == LOW, tight = size == TIGHT; if (roomy || low || tight) size = MEDIUM; if (tiny) size = SMALL;
        if (n == null || n.next == null) {
            v = new RemoteViews(c.getPackageName(), R.layout.empty);
            v.setTextViewText(R.id.message, c.getString(n == null ? R.string.set_up : R.string.ended));
        } else {
            v = new RemoteViews(c.getPackageName(), size == SMALL ? R.layout.small : size == MEDIUM ? R.layout.medium : R.layout.large);
            ZoneId zone = n.next.day.zone;
            v.setTextViewText(R.id.next, "Next: " + Times.NAME[n.next.k]);
            v.setTextViewText(R.id.time, clock(c, n.next.at, zone));
            v.setChronometer(R.id.countdown, SystemClock.elapsedRealtime() + n.next.at - now, null, true);
            v.setChronometerCountDown(R.id.countdown, true);
            v.setTextViewText(R.id.source, times.source(size == LARGE ? n.day : n.next.day));
            if (size == SMALL) {
                Times.Moment then = n.ending != null ? n.ending : n.after;
                v.setTextViewText(R.id.then, then == null ? "" : (n.ending != null ? "" : "Then ") + Times.NAME[then.k] + " " + clock(c, then.at, then.day.zone));
            }
            if (size == MEDIUM) {
                boolean rise = !low && times.sunrise && n.day.begins[Times.SUNRISE] != 0, by = !low && times.ishaBy && n.day.begins[Times.ISHA_BY] != 0;
                v.setViewVisibility(R.id.marks, rise || by ? View.VISIBLE : View.GONE);
                v.setViewVisibility(R.id.sunrise, rise ? View.VISIBLE : View.GONE);
                v.setViewVisibility(R.id.between, rise && by ? View.VISIBLE : View.GONE);
                v.setViewVisibility(R.id.isha_by, by ? View.VISIBLE : View.GONE);
                if (rise) v.setTextViewText(R.id.sunrise_time, clock(c, n.day.begins[Times.SUNRISE], n.day.zone));
                if (by) v.setTextViewText(R.id.isha_by_time, clock(c, n.day.begins[Times.ISHA_BY], n.day.zone));
            }
            if (size == LARGE) v.setTextViewText(R.id.date, n.day.date.format(DateTimeFormatter.ofPattern(DateFormat.getBestDateTimePattern(Locale.getDefault(), "EEEEdMMMM"), Locale.getDefault())));
            table(c, v, times, n, now, size == LARGE, roomy ? 17 : low ? 13 : 14);
            if (tiny || low) v.setTextViewTextSize(R.id.time, TypedValue.COMPLEX_UNIT_DIP, 28);
            if (tiny || low || tight) v.setViewVisibility(R.id.source, View.GONE);
            if (tiny) v.setViewVisibility(R.id.then, View.GONE);
            if (roomy) {
                int[] ids = {R.id.next, R.id.time, R.id.countdown, R.id.sunrise_time, R.id.isha_by_time, R.id.source}, dp = {17, 40, 17, 15, 15, 14};
                for (int i = 0; i < ids.length; i++) v.setTextViewTextSize(ids[i], TypedValue.COMPLEX_UNIT_DIP, dp[i]);
            }
        }
        v.setOnClickPendingIntent(android.R.id.background, PendingIntent.getActivity(c, 1, new Intent(c, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    /** One day. The active prayer is green and bold, and times before it are grey. */
    private static void table(Context c, RemoteViews v, Times times, Times.Now n, long now, boolean large, int dp) {
        if (v.getLayoutId() == R.layout.small) return;
        boolean jamaah = large && n.day.hasJamaah();
        v.removeAllViews(R.id.table);
        if (jamaah) v.addView(R.id.table, row(c, dp, "", c.getString(R.string.begins), c.getString(R.string.jamaah), R.color.soft, false));
        for (int k = 0; k < 7; k++) {
            if (k == Times.SUNRISE && !(large && times.sunrise) || k == Times.ISHA_BY && !(large && times.ishaBy)) continue;
            long at = n.day.at(k), j = n.day.begins[k] != 0 ? n.day.jamaah[k] : 0;
            boolean on = n.active != null && n.active.k == k;
            v.addView(R.id.table, row(c, dp, Times.NAME[k], at == 0 ? "–" : clock(c, at, n.day.zone), !jamaah ? null : j == 0 ? "" : clock(c, j, n.day.zone), on ? R.color.active : at != 0 && at <= now ? R.color.soft : R.color.ink, on));
        }
    }

    private static RemoteViews row(Context c, int dp, String name, String begins, String jamaah, int color, boolean bold) {
        RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.row);
        int[] ids = {R.id.name, R.id.begins, R.id.jamaah}; String[] texts = {name, begins, jamaah};
        for (int i = 0; i < 3; i++) {
            if (texts[i] == null) { r.setViewVisibility(ids[i], View.GONE); continue; }
            SpannableString s = new SpannableString(texts[i]);
            if (bold) s.setSpan(new StyleSpan(Typeface.BOLD), 0, s.length(), 0);
            r.setTextViewText(ids[i], s);
            r.setTextViewTextSize(ids[i], TypedValue.COMPLEX_UNIT_DIP, dp);
            if (Build.VERSION.SDK_INT >= 31) r.setColor(ids[i], "setTextColor", color);   // follows dark mode without a redraw
            else r.setTextColor(ids[i], c.getColor(color));
        }
        return r;
    }

    private static String clock(Context c, long at, ZoneId zone) {
        return DateTimeFormatter.ofPattern(DateFormat.is24HourFormat(c) ? "H:mm" : "h:mm", Locale.getDefault()).format(Instant.ofEpochMilli(at).atZone(zone));
    }
}
