package io.github.lakho01.prayertimes;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.time.ZoneId;

/** Reads lines of "zone TAB moment TAB setup" and prints what the widget would show, for compare.js. */
final class Dump {
    private static String of(Times.Moment m) { return m == null ? "-" : Times.NAME[m.k] + "@" + m.at / 60000; }
    public static void main(String[] a) throws Exception {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, "UTF-8"));
        StringBuilder out = new StringBuilder();
        for (String line; (line = in.readLine()) != null;) {
            String[] p = line.split("\t");
            Times t = new Times(p[2], ZoneId.of(p[0]));
            Times.Now n = t.now(Long.parseLong(p[1]));
            if (n.next == null) { out.append("-\n"); continue; }
            out.append(of(n.next)).append(' ').append(of(n.after)).append(' ').append(of(n.active)).append(' ').append(of(n.ending));
            out.append(' ').append(n.day.date).append(' ').append(t.source(n.day)); for (int k = 0; k < 7; k++) out.append(' ').append(n.day.at(k) / 60000);
            out.append('\n');
        }
        System.out.write(out.toString().getBytes("UTF-8")); System.out.flush();
    }
}
