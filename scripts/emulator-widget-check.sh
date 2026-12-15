#!/usr/bin/env bash
# Drives a booted emulator: installs the release APK, lets the app push the widget data,
# adds the widget to the home screen and screenshots it. Fails loudly with a dump on any step.
set -uo pipefail

PKG="com.app.omnilifecenter"
OUT="${OUT_DIR:-/tmp/emulator-shots}"
APK="${APK_PATH:-android/app/build/outputs/apk/release/app-release.apk}"
mkdir -p "$OUT"

shot() { adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; echo "shot: $1"; }

# Taps the centre of the first node whose text or content-desc contains the given label.
tap_text() {
  local label="$1"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  local point
  point=$(python3 - "$label" <<'PY'
import re, sys
label = sys.argv[1]
xml = open("/tmp/ui.xml", encoding="utf-8").read()
best = None
for node in re.findall(r"<node[^>]*>", xml):
    text = re.search(r'text="([^"]*)"', node)
    desc = re.search(r'content-desc="([^"]*)"', node)
    value = (text.group(1) if text else "") + "|" + (desc.group(1) if desc else "")
    if label in value:
        bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
        if not bounds:
            continue
        x1, y1, x2, y2 = map(int, bounds.groups())
        if x2 - x1 <= 0 or y2 - y1 <= 0:
            continue
        best = ((x1 + x2) // 2, (y1 + y2) // 2)
        break
if best:
    print(f"{best[0]} {best[1]}")
PY
)
  if [ -z "$point" ]; then
    echo "could not find '$label' on screen"
    return 1
  fi
  echo "tap '$label' at $point"
  adb shell input tap $point
  sleep 2
}

echo "== boot =="
adb wait-for-device
adb shell settings put global window_animation_scale 0 || true
adb shell settings put global transition_animation_scale 0 || true
adb shell settings put global animator_duration_scale 0 || true
adb emu geo fix 31.2357 30.0444 || true

echo "== install =="
adb install -r "$APK" || exit 1
for perm in android.permission.ACCESS_FINE_LOCATION android.permission.ACCESS_COARSE_LOCATION android.permission.POST_NOTIFICATIONS; do
  adb shell pm grant "$PKG" "$perm" >/dev/null 2>&1 || true
done

echo "== launch =="
adb shell am start -n "$PKG/.MainActivity" || exit 1
sleep 15
shot 01-launch

echo "== worship tab =="
tap_text "العبادة" || tap_text "Worship" || { shot 02-no-tab; exit 1; }
sleep 2
shot 02-worship

echo "== widget settings =="
tap_text "الودجت" || { shot 03-no-widget-card; exit 1; }
sleep 3
shot 03-widget-settings

echo "== add widget =="
tap_text "إضافة الويدجت للشاشة" || tap_text "Add widget" || { shot 04-no-add-button; exit 1; }
sleep 4
shot 04-pin-dialog

# The launcher's confirmation dialog differs per Android version.
tap_text "إضافة" || tap_text "Add" || tap_text "إضافة إلى الشاشة الرئيسية" || tap_text "Add to Home screen" || true
sleep 4

echo "== home screen with the widget =="
adb shell input keyevent KEYCODE_HOME
sleep 6
shot 05-home-widget
adb shell input keyevent KEYCODE_HOME
sleep 70
shot 06-home-widget-after-a-minute

echo "== done =="
ls -la "$OUT"
