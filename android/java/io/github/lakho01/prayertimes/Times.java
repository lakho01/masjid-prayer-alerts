package io.github.lakho01.prayertimes;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Which prayer is active, which is next, and every time of a day. The same rules as docs/widget.js, and the same
 * calculation as the Adhan library (Meeus, Astronomical Algorithms). No Android screens here, so it can be tested on a computer.
 */
final class Times {
    static final int FAJR = 0, SUNRISE = 1, DHUHR = 2, ASR = 3, MAGHRIB = 4, ISHA = 5, ISHA_BY = 6;
    static final String[] NAME = {"Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha", "Isha by"};
    static final int[] FIVE = {FAJR, DHUHR, ASR, MAGHRIB, ISHA};
    private static final String[] KEY = {"fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"};
    private static final long DAY = 86400000L, MIN = 60000L;

    /** One day. A time is in milliseconds, or 0 if there is none. */
    static final class Day {
        final LocalDate date; final ZoneId zone; final boolean mosque;
        final long[] begins = new long[7], jamaah = new long[7];
        Day(LocalDate date, ZoneId zone, boolean mosque) { this.date = date; this.zone = zone; this.mosque = mosque; }
        long at(int k) { return begins[k] != 0 ? begins[k] : jamaah[k]; }
        boolean hasJamaah() { for (int k : FIVE) if (begins[k] != 0 && jamaah[k] != 0) return true; return false; }
    }

    static final class Moment {
        final int k; final long at; final Day day;
        Moment(int k, long at, Day day) { this.k = k; this.at = at; this.day = day; }
    }

    /** Everything that a widget shows at one moment. next is null when a timetable has ended and there is no city. */
    static final class Now { Moment next, after, active, ending; Day day; long refreshAt; }

    final boolean sunrise, ishaBy;
    private final JSONObject days, city;
    private final Method method; private final boolean hanafi; private final ZoneId phone;

    Times(String setup, ZoneId phone) throws JSONException {
        JSONObject s = new JSONObject(setup);
        this.phone = phone; days = s.getJSONObject("days"); city = s.optJSONObject("city");
        sunrise = s.optBoolean("sunrise"); ishaBy = s.optBoolean("ishaBy");
        method = Method.of(s.optString("method")); hanafi = "hanafi".equals(s.optString("madhab"));
    }

    String source(Day d) {
        if (d.mosque) return "Mosque timetable";
        return city.optString("name") + (days.length() > 0 ? " (timetable ended)" : "");
    }

    /** The mosque's times if its timetable has the day, otherwise the city's. */
    Day day(LocalDate d) {
        JSONObject row = days.optJSONObject(String.valueOf(d.getYear() * 10000 + d.getMonthValue() * 100 + d.getDayOfMonth()));
        if (row != null) {
            Day x = new Day(d, phone, true);
            for (int k = 0; k < 6; k++) { x.begins[k] = clock(d, row.optInt(KEY[k], -1)); x.jamaah[k] = clock(d, row.optInt(KEY[k] + "_j", -1)); }
            return x;
        }
        if (city == null) return null;
        Day x = new Day(d, ZoneId.of(city.optString("tz", phone.getId())), false);
        System.arraycopy(cityTimes(d.toEpochDay(), city.optDouble("lat"), city.optDouble("lon"), method, hanafi), 0, x.begins, 0, 6);
        return x;
    }

    /** Minutes after midnight on the phone's clock. A late Isha can be over 24 hours. */
    private long clock(LocalDate d, int minutes) {
        return minutes < 0 ? 0 : d.plusDays(minutes / 1440).atTime(minutes % 1440 / 60, minutes % 60).atZone(phone).toInstant().toEpochMilli();
    }

    /** Halfway between Maghrib and the next day's Fajr, to the minute. */
    private void addIshaBy(Day x) {
        Day next = x == null ? null : day(x.date.plusDays(1));
        if (next != null && x.at(MAGHRIB) != 0 && next.at(FAJR) != 0) x.begins[ISHA_BY] = Math.floorDiv(x.at(MAGHRIB) + next.at(FAJR), 2 * MIN) * MIN;
    }

    Now now(long now) {
        LocalDate today = java.time.Instant.ofEpochMilli(now).atZone(phone).toLocalDate();
        Now n = new Now();
        Moment begun = null;
        List<Day> list = new ArrayList<Day>();
        for (int i = -1; i < 3; i++) { Day x = day(today.plusDays(i)); if (x != null) { addIshaBy(x); list.add(x); } }
        for (Day x : list) for (int k : FIVE) {
            long at = x.at(k); if (at == 0) continue;
            Moment m = new Moment(k, at, x);
            if (at <= now) { if (!x.date.isAfter(today) && (begun == null || at >= begun.at)) begun = m; }
            else if (n.next == null || at < n.next.at) { n.after = n.next; n.next = m; }
            else if (n.after == null || at < n.after.at) n.after = m;
        }
        if (n.next == null) { n.refreshAt = now + 60 * MIN; return n; }
        // Fajr ends at sunrise, so from then until Dhuhr no prayer is active.
        if (begun != null && !(begun.k == FAJR && begun.day.begins[SUNRISE] != 0 && begun.day.begins[SUNRISE] <= now)) n.active = begun;
        for (Day x : list) {
            if (x.date.isAfter(today) || n.ending != null) continue;
            if (sunrise && x.begins[SUNRISE] > now && x.at(FAJR) != 0 && x.at(FAJR) <= now) n.ending = new Moment(SUNRISE, x.begins[SUNRISE], x);
            else if (ishaBy && x.begins[ISHA_BY] > now && x.at(ISHA) != 0 && x.at(ISHA) <= now) n.ending = new Moment(ISHA_BY, x.begins[ISHA_BY], x);
        }
        n.day = n.active != null ? n.active.day : n.next.day;   // tonight's times stay until Fajr, while Isha is active
        n.refreshAt = n.next.at;
        if (n.ending != null) n.refreshAt = Math.min(n.refreshAt, n.ending.at);
        if (n.active != null && n.active.k == FAJR && n.day.begins[SUNRISE] > now) n.refreshAt = Math.min(n.refreshAt, n.day.begins[SUNRISE]);
        return n;
    }

    // ---- The calculation ----

    /** Angles below the horizon, minutes from Maghrib to Isha, and minutes added to each time. */
    static final class Method {
        final double fajr, isha, maghrib; final int after; final int[] add; final boolean moonsighting, up;
        private Method(double fajr, double isha, int after, double maghrib, boolean moonsighting, boolean up, int... add) {
            this.fajr = fajr; this.isha = isha; this.after = after; this.maghrib = maghrib; this.moonsighting = moonsighting; this.up = up; this.add = add;
        }
        static Method of(String name) {
            switch (name) {
                case "MoonsightingCommittee": return new Method(18, 18, 0, 0, true, false, 0, 0, 5, 0, 3, 0);
                case "NorthAmerica": return new Method(15, 15, 0, 0, false, false, 0, 0, 1, 0, 0, 0);
                case "Egyptian": return new Method(19.5, 17.5, 0, 0, false, false, 0, 0, 1, 0, 0, 0);
                case "Karachi": return new Method(18, 18, 0, 0, false, false, 0, 0, 1, 0, 0, 0);
                case "UmmAlQura": return new Method(18.5, 0, 90, 0, false, false, 0, 0, 0, 0, 0, 0);
                case "Dubai": return new Method(18.2, 18.2, 0, 0, false, false, 0, -3, 3, 3, 3, 0);
                case "Qatar": return new Method(18, 0, 90, 0, false, false, 0, 0, 0, 0, 0, 0);
                case "Kuwait": return new Method(18, 17.5, 0, 0, false, false, 0, 0, 0, 0, 0, 0);
                case "Singapore": return new Method(20, 18, 0, 0, false, true, 0, 0, 1, 0, 0, 0);
                case "Turkey": return new Method(18, 17, 0, 0, false, false, 0, -7, 5, 4, 7, 0);
                case "Tehran": return new Method(17.7, 14, 0, 4.5, false, false, 0, 0, 0, 0, 0, 0);
                default: return new Method(18, 17, 0, 0, false, false, 0, 0, 1, 0, 0, 0);   // Muslim World League
            }
        }
    }

    private static double sin(double d) { return Math.sin(Math.toRadians(d)); }
    private static double cos(double d) { return Math.cos(Math.toRadians(d)); }
    private static double turn(double d) { return d - 360 * Math.floor(d / 360); }

    /** Where the sun is at 0:00 UTC: declination, right ascension and sidereal time, in degrees. */
    private static double[] sun(long day) {
        double t = (day + 2440587.5 - 2451545) / 36525, l = turn(280.4664567 + 36000.76983 * t + 0.0003032 * t * t), moon = turn(218.3165 + 481267.8813 * t);
        double node = turn(125.04452 - 1934.136261 * t + 0.0020708 * t * t + t * t * t / 450000), m = turn(357.52911 + 35999.05029 * t - 0.0001537 * t * t), om = 125.04 - 1934.136 * t;
        double c = (1.914602 - 0.004817 * t - 0.000014 * t * t) * sin(m) + (0.019993 - 0.000101 * t) * sin(2 * m) + 0.000289 * sin(3 * m), lon = turn(l + c - 0.00569 - 0.00478 * sin(om));
        double e0 = 23.439291 - 0.013004167 * t - 1.639e-7 * t * t + 5.036e-7 * t * t * t, e = e0 + 0.00256 * cos(om);
        double psi = (-17.2 * sin(node) - 1.32 * sin(2 * l) - 0.23 * sin(2 * moon) + 0.21 * sin(2 * node)) / 3600, eps = (9.2 * cos(node) + 0.57 * cos(2 * l) + 0.1 * cos(2 * moon) - 0.09 * cos(2 * node)) / 3600;
        return new double[] {Math.toDegrees(Math.asin(sin(e) * sin(lon))), turn(Math.toDegrees(Math.atan2(cos(e) * sin(lon), cos(lon)))),
            turn(280.46061837 + 360.98564736629 * 36525 * t + 0.000387933 * t * t - t * t * t / 38710000) + psi * cos(e0 + eps)};
    }

    private static double between(double a, double b, double n, double y) { return y + n / 2 * (a + b + n * (b - a)); }

    /** The sun over one day at one place. Its results are hours after 0:00 UTC, or NaN when the sun never gets there. */
    private static final class SunDay {
        final double lat, lon, m0, noon, rise, set; final double[] p, s, q;
        SunDay(long day, double lat, double lon) {
            this.lat = lat; this.lon = lon; p = sun(day - 1); s = sun(day); q = sun(day + 1);
            double t0 = (s[1] - lon - s[2]) / 360; m0 = t0 - Math.floor(t0);
            double gap = turn(s[2] + 360.985647 * m0) + lon - ascension(m0);
            noon = 24 * (m0 - (gap - 360 * Math.rint(gap / 360)) / 360); rise = cross(-5 / 6.0, false); set = cross(-5 / 6.0, true);
        }
        double ascension(double m) { return turn(between(turn(s[1] - p[1]), turn(q[1] - s[1]), m, s[1])); }
        double cross(double h, boolean later) {
            double h0 = Math.toDegrees(Math.acos((sin(h) - sin(lat) * sin(s[0])) / (cos(lat) * cos(s[0])))), m = later ? m0 + h0 / 360 : m0 - h0 / 360;
            double dec = between(s[0] - p[0], q[0] - s[0], m, s[0]), a = turn(s[2] + 360.985647 * m) + lon - ascension(m);
            double alt = Math.toDegrees(Math.asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(a)));
            return 24 * (m + (alt - h) / (360 * cos(dec) * cos(lat) * sin(a)));
        }
        double asr(int shadow) { return cross(Math.toDegrees(Math.atan(1 / (shadow + Math.tan(Math.toRadians(Math.abs(lat - s[0])))))), true); }
        boolean whole() { return !Double.isNaN(rise + set); }
    }

    /** Minutes of twilight by season and latitude, for the Moonsighting Committee. */
    private static double twilight(long day, double lat, double... slopes) {
        LocalDate date = LocalDate.ofEpochDay(day);
        int n = date.getDayOfYear(), len = date.lengthOfYear(), d = lat >= 0 ? (n + 10) % len : (n - (len == 366 ? 173 : 172) + len) % len, i = 0;
        double[] v = new double[4]; for (int j = 0; j < 4; j++) v[j] = 75 + slopes[j] / 55 * Math.abs(lat);
        int[] from = {0, 91, 137, 183, 229, 275, 366}; double[] y = {v[0], v[1], v[2], v[3], v[2], v[1], v[0]};
        while (d >= from[i + 1]) i++;
        return y[i] + (y[i + 1] - y[i]) / (from[i + 1] - from[i]) * (d - from[i]);
    }

    static long[] cityTimes(long day, double lat, double lon, Method m, boolean hanafi) {
        SunDay s = new SunDay(day, lat, lon), next = new SunDay(day + 1, lat, lon);
        // Where the sun does not rise or set: the nearest day on which it does.
        for (int i = 1; i <= 183 && !(s.whole() && next.whole()); i++) for (int d = i; d >= -i; d -= 2 * i) {
            SunDay a = new SunDay(day + d, lat, lon), b = new SunDay(day + d + 1, lat, lon);
            if (a.whole() && b.whole()) { s = a; next = b; break; }
        }
        double night = next.rise + 24 - s.set, part = lat > 48 ? 1 / 7.0 : 0.5; boolean north = m.moonsighting && lat >= 55;
        double early = s.rise - (m.moonsighting ? twilight(day, lat, 28.65, 19.44, 32.74, 48.1) / 60 : part * night), late = s.set + (m.moonsighting ? twilight(day, lat, 25.6, 2.05, -9.21, 6.14) / 60 : part * night);
        double fajr = north ? s.rise - night / 7 : s.cross(-m.fajr, false), isha = m.after > 0 ? s.set + m.after / 60.0 : north ? s.set + night / 7 : s.cross(-m.isha, true), maghrib = s.set;
        if (!(fajr >= early)) fajr = early;
        if (m.after == 0 && !(isha <= late)) isha = late;
        if (m.maghrib > 0) { double v = s.cross(-m.maghrib, true); if (v > s.set && isha > v) maghrib = v; }
        double[] hours = {fajr, s.rise, s.noon, s.asr(hanafi ? 2 : 1), maghrib, isha}; long[] out = new long[6];
        for (int i = 0; i < 6; i++) { double v = Math.floor(hours[i] * 3600) / 60 + m.add[i]; out[i] = day * DAY + (m.up ? (long) Math.floor(v) + 1 : Math.round(v)) * MIN; }
        return out;
    }
}
