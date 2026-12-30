#!/bin/bash
# Installs the app on a running emulator, sets it up, adds the widget and takes pictures into shots/.
P=io.github.lakho01.prayertimes; mkdir -p shots; n=0
shot() { n=$((n+1)); adb exec-out screencap -p > "shots/$n-$1.png"; }
tap() { for i in 1 2 3 4 5 6; do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | tr '>' '\n' | grep -iE "(text|content-desc)=\"($1)\"" | head -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]'); [ -n "$b" ] && { set -- $(echo "$b" | tr -c '0-9\n' ' '); adb shell input tap $((($1+$3)/2)) $((($2+$4)/2)); sleep 2; return 0; }; sleep 2; done; echo "not found: $1" >> shots/log.txt; adb shell cat /sdcard/u.xml > "shots/missing-$n.xml"; return 1; }
adb root; sleep 3; adb wait-for-device
adb shell cmd alarm set-timezone Asia/Karachi || adb shell setprop persist.sys.timezone Asia/Karachi
adb shell settings put system time_12_24 24
adb shell settings put global auto_time 0; adb shell date 123014402026.00
adb logcat -c
for i in 1 2 3; do adb shell input keyevent HOME; sleep 2; done
adb install android/build/prayer-times.apk; adb shell am start -W -n $P/.MainActivity; sleep 8; shot app
adb shell run-as $P true 2>/dev/null; adb shell cat /data/data/$P/shared_prefs/widget.xml > shots/prefs.xml
adb push test/pdf/two-months.pdf /sdcard/Download/timetable.pdf >/dev/null
adb shell input swipe 500 1900 500 300 150; sleep 1; adb shell input swipe 500 1900 500 300 150; sleep 2; shot app-lower
for i in 1 2 3; do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml | grep -q "Add the widget" && break; adb shell input swipe 500 1700 500 900 200; sleep 1; done
tap "Isha by.*"; tap "Add the widget"; shot pin
tap "Add automatically|Add to home screen|Add" ; shot added; adb shell input keyevent HOME; sleep 4; shot home
adb shell dumpsys alarm | grep -A6 "$P" | head -30 > shots/alarm.txt
adb shell input swipe 900 900 100 900 300; sleep 3; adb shell uiautomator dump /sdcard/u.xml; adb shell cat /sdcard/u.xml > shots/home.xml; shot home-page2; adb shell input swipe 150 1500 900 1500 200
adb shell am start -W -S -n $P/.Gallery; sleep 5; shot sizes; adb shell am start -W -S -n $P/.Gallery --ei page 1; sleep 3; shot sizes-large; adb shell input keyevent HOME; sleep 2
adb shell cmd uimode night yes; sleep 4; shot home-dark
# At the moment that Asr begins the widget should move on by itself.
adb shell date 123016162026.55; sleep 3; shot before-asr; sleep 12; shot after-asr
adb shell date 123022002026.00; sleep 5; shot isha
adb shell dumpsys appwidget | grep -B2 -A12 "$P" > shots/appwidget.txt
adb logcat -d | grep -iE "AndroidRuntime|$P|appwidget|chromium" | tail -80 > shots/logcat.txt
adb shell getprop ro.build.version.release > shots/version.txt
