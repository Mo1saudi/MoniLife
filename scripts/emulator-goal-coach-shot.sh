#!/usr/bin/env bash
# إثبات إن مساعد الأهداف بيرد من جوه التطبيق نفسه (مش من الكول بس).
# بيفتح تاب الأهداف، يفتح شيت هدف جديد، يضغط «ساعدني أصيغ الهدف»، ويصوّر الاقتراح.
set -uo pipefail

PKG="com.app.omnilibfecenter"
PKG="com.app.omnilifecenter"
OUT="${OUT_DIR:-/tmp/emulator-shots}"
APK="${APK_PATH:-android/app/build/outputs/apk/release/app-release.apk}"
mkdir -p "$OUT"

cat > /tmp/find_text.py <<'PY'
import sys, re, xml.etree.ElementTree as ET
needle = sys.argv[1]
try:
    root = ET.parse('/tmp/ui.xml').getroot()
except Exception:
    sys.exit(0)
best = None
for node in root.iter('node'):
    label = (node.get('text') or '') + ' ' + (node.get('content-desc') or '')
    if needle in label:
        b = node.get('bounds') or ''
        m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', b)
        if not m:
            continue
        x1, y1, x2, y2 = map(int, m.groups())
        if x2 <= x1 or y2 <= y1:
            continue
        best = ((x1 + x2) // 2, (y1 + y2) // 2)
        break
if best:
    print(f"{best[0]} {best[1]}")
PY

shot() { adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; echo "shot: $1"; }

dump() {
  rm -f /tmp/ui.xml
  timeout 30 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1 || true
}

dismiss_dialogs() {
  dump
  if grep -q "Allow" /tmp/ui.xml 2>/dev/null; then
    tap_text "Allow" || true
    sleep 2
  fi
}

tap_text() {
  local label="$1"
  dump
  local point
  point=$(python3 /tmp/find_text.py "$label")
  if [ -z "$point" ]; then return 1; fi
  echo "tap '$label' -> $point"
  adb shell input tap $point
  sleep 2
  return 0
}

wait_text() {
  local label="$1"; local tries="${2:-12}"; local i=0
  while [ "$i" -lt "$tries" ]; do
    if tap_text "$label"; then return 0; fi
    sleep 2
    i=$((i + 1))
  done
  return 1
}

adb root >/dev/null 2>&1 || true
adb install -r "$APK" >/dev/null 2>&1 || adb install "$APK" >/dev/null 2>&1 || true
adb shell settings put global window_animation_scale 0.0 || true
adb shell settings put global transition_animation_scale 0.0 || true
adb shell settings put global animator_duration_scale 0.0 || true
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true
adb shell appops set "$PKG" POST_NOTIFICATION allow >/dev/null 2>&1 || true
adb shell am force-stop "$PKG" || true
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
sleep 25
shot 00-launch

# الجولة التعريفية بتقفل التابات: نعدّيها لو ظهرت.
dismiss_dialogs
for i in 1 2 3 4 5 6 7 8; do
  dismiss_dialogs
  if tap_text "تخطي الجولة"; then sleep 2; continue; fi
  if tap_text "تخطي"; then sleep 2; continue; fi
  break
done

dismiss_dialogs
wait_text "الأهداف" 10 || true
sleep 2
shot 01-goals

tap_text "هدف جديد" || true
sleep 3
shot 02-goal-sheet

tap_text "ساعدني أصيغ الهدف" || true
sleep 12
shot 03-coach-loading

for i in $(seq 1 20); do
  dump
  if grep -q "استخدم الاقتراح" /tmp/ui.xml 2>/dev/null; then
    echo "assistant answered"
    break
  fi
  if grep -q "المساعد مش متاح" /tmp/ui.xml 2>/dev/null; then
    echo "assistant unavailable"
    break
  fi
  sleep 3
done
shot 04-coach-answer
adb logcat -d -t 400 > "$OUT/logcat.txt" 2>/dev/null || true
grep -aE "FATAL EXCEPTION|ReactNativeJS.*[Ee]rror" "$OUT/logcat.txt" | tail -10 || true
ls -la "$OUT"
