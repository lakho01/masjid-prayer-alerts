package io.github.lakho01.prayertimes;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.RemoteViews;
import java.time.LocalDateTime;
import java.time.ZoneId;

/** Every size of the widget at its smallest, with the widest times. Only in test builds. */
public final class Gallery extends Activity {
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        float d = getResources().getDisplayMetrics().density;
        LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); list.setBackgroundColor(0xff88aaaa); list.setPadding((int) (8 * d), (int) (30 * d), 0, 0);
        StringBuilder days = new StringBuilder();
        for (int i = 27; i < 32; i++) days.append(i > 27 ? "," : "").append("\"202612").append(i).append("\":{\"fajr\":358,\"fajr_j\":390,\"sunrise\":437,\"dhuhr\":753,\"dhuhr_j\":795,\"asr\":928,\"asr_j\":960,\"maghrib\":1220,\"isha\":1360,\"isha_j\":1380}");
        String city = "{\"name\":\"Karachi\",\"lat\":24.861,\"lon\":67.01,\"tz\":\"Asia/Karachi\"}", rest = ",\"method\":\"Karachi\",\"madhab\":\"hanafi\",\"sunrise\":true,\"ishaBy\":true,\"days\":";
        int page = getIntent().getIntExtra("page", 0);
        try {
            Times mosque = new Times("{\"city\":" + city + rest + "{" + days + "}}", ZoneId.systemDefault()), none = new Times("{\"city\":null" + rest + "{" + days + "}}", ZoneId.systemDefault());
            if (page == 0) { add(list, mosque, 21, 4, 110, 100); add(list, mosque, 21, 5, 250, 100); add(list, mosque, 21, 6, 290, 140); add(list, mosque, 21, 1, 290, 158); add(list, mosque, 13, 0, 150, 140); add(list, none, 24 * 40, 1, 270, 110); }
            else if (page == 2) add(list, mosque, 21, 3, 320, 170); else { add(list, mosque, 21, 2, 270, 300); add(list, mosque, 23, 2, 340, 400); }
        } catch (Exception e) { throw new RuntimeException(e); }
        setContentView(list);
    }
    private void add(LinearLayout list, Times times, int hour, int size, int w, int h) {
        float d = getResources().getDisplayMetrics().density;
        long now = LocalDateTime.of(2026, 12, 30, 0, 5).plusHours(hour).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        FrameLayout f = new FrameLayout(this); RemoteViews v = PrayerWidget.build(this, times, times.now(now), now, size);
        f.addView(v.apply(this, f), new FrameLayout.LayoutParams(-1, -1));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams((int) (w * d), (int) (h * d)); p.bottomMargin = (int) (8 * d); list.addView(f, p);
    }
}
