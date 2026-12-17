#!/usr/bin/env bash
# Two frames with no UI dumps at all: the uiautomator dump has been coming back empty on this
# image, so every text-driven step stalls while the app itself is fine. Fixed taps and screenshots
# only, with the coordinates taken from the frames that already landed.
set -uo pipefail

PKG="com.app.omnilifecenter"
OUT="${OUT_DIR:-/tmp/emulator-shots}"
APK="${APK_PATH:-android/app/build/outputs/apk/release/app-release.apk}"
mkdir -p "$OUT"

shot() { adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; echo "shot: $1"; }
tap() { adb shell input tap "$1" "$2" >/dev/null 2>&1 || true; sleep "${3:-3}"; }

echo "== boot =="
adb wait-for-device
adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global transition_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global animator_duration_scale 0 >/dev/null 2>&1 || true
adb shell settings put global hide_error_dialogs 1 >/dev/null 2>&1 || true

echo "== timezone =="
adb shell settings put global auto_time_zone 0 >/dev/null 2>&1 || true
adb root >/dev/null 2>&1 || true
sleep 3
adb shell setprop persist.sys.timezone Africa/Cairo >/dev/null 2>&1 || true
adb shell service call alarm 3 s16 Africa/Cairo >/dev/null 2>&1 || true
sleep 3
echo "device date: $(adb shell date 2>/dev/null)"

echo "== install =="
adb install -r "$APK" || exit 1
for perm in android.permission.POST_NOTIFICATIONS android.permission.ACCESS_FINE_LOCATION android.permission.ACCESS_COARSE_LOCATION android.permission.READ_SMS android.permission.RECEIVE_SMS; do
  adb shell pm grant "$PKG" "$perm" >/dev/null 2>&1 || true
done
adb emu geo fix 31.2357 30.0444 >/dev/null 2>&1 || true

echo "== sign in =="
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
sleep 22
shot 01-launch
# Onboarding: skip, then register with fixed taps.
tap 541 1960 4
sleep 6
shot 02-after-skip
