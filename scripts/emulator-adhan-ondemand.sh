#!/usr/bin/env bash
# أذان عند الطلب: بنفتح المكتبة، ننزّل صوت، ونتأكد إن الملف اتحفظ على الجهاز فعلاً.
set -uo pipefail

PKG="com.app.omnilifecenter"
OUT="${OUT_DIR:-/tmp/emulator-shots}"
APK="${APK_PATH:-android/app/build/outputs/apk/release/app-release.apk}"
mkdir -p "$OUT"

shot() { adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; echo "shot: $1"; }
refresh_dump() { rm -f /tmp/ui.xml; timeout 25 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true; adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1 || true; }
dump_texts() { refresh_dump; grep -o 'text="[^"]*"' /tmp/ui.xml 2>/dev/null | sed 's/text="//;s/"$//' | grep -v '^$' | head -60; }

cat > /tmp/find_text.py <<'PYEOF'
import re, sys
label = sys.argv[1]
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(1)
for node in re.findall(r"<node[^>]*>", xml):
    for attr in ("text", "content-desc"):
        m = re.search(attr + r'="([^"]*)"', node)
        if not m or label not in m.group(1):
            continue
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
        if not b:
            continue
        x1, y1, x2, y2 = map(int, b.groups())
        if x2 - x1 <= 0 or y2 - y1 <= 0:
            continue
        print(f"{(x1 + x2) // 2} {(y1 + y2) // 2}")
        sys.exit(0)
sys.exit(1)
PYEOF

tap_text() {
  local label="$1"
  refresh_dump
  local point
  point=$(python3 /tmp/find_text.py "$label" 2>/dev/null)
  [ -z "$point" ] && return 1
  adb shell input tap $point
  sleep 2
  return 0
}

tap_text_scroll() {
  local label="$1"; local tries="${2:-4}"; local i=0
  while [ "$i" -lt "$tries" ]; do
    tap_text "$label" && return 0
    adb shell input swipe 540 1500 540 600 320 >/dev/null 2>&1 || true
    sleep 2
    i=$((i + 1))
  done
  return 1
}

ensure_app_foreground() {
  local focus
  focus=$(adb shell dumpsys window 2>/dev/null | grep -m1 "mCurrentFocus" || true)
  case "$focus" in *"$PKG"*) return 0 ;; esac
  adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
  sleep 6
}

adb wait-for-device
adb shell settings put global window_animation_scale 0 || true
adb shell settings put global transition_animation_scale 0 || true
adb shell settings put global animator_duration_scale 0 || true
adb shell settings put global hide_error_dialogs 1 || true
adb emu geo fix 31.2357 30.0444 || true

echo "== install =="
adb install -r "$APK" || exit 1
adb root >/dev/null 2>&1 || true
sleep 3
adb shell setprop persist.sys.timezone Africa/Cairo >/dev/null 2>&1 || true
adb shell am start -n "$PKG/.MainActivity" || exit 1
sleep 30
ensure_app_foreground
shot 3500-launch

echo "== sign in =="
API_BASE="https://omni-life-api.vercel.app"
TEST_EMAIL="test_adhan_$(date +%s)@omnilife.test"
curl -s -m 90 -X POST "$API_BASE/api/trpc/manualAuth.register?batch=1" -H "Content-Type: application/json" \
  -d "{\"0\":{\"json\":{\"fullName\":\"محمد\",\"age\":31,\"email\":\"$TEST_EMAIL\",\"phone\":\"01000000000\",\"pin\":\"123456\",\"passwordConfirmation\":\"123456\"}}}" \
  -o /tmp/reg-adhan.json -w "register http=%{http_code}\n" || true
if tap_text "لدي حساب — تسجيل الدخول" || tap_text "تسجيل الدخول"; then
  sleep 3
  refresh_dump
  read -r p0 p1 p2 p3 <<< "$(python3 - <<'PYEOF'
import re
xml = open("/tmp/ui.xml", encoding="utf-8").read()
fields = []
for node in re.findall(r"<node[^>]*>", xml):
    if "EditText" not in node: continue
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if b: fields.append(((int(b.group(2))+int(b.group(4)))//2, (int(b.group(1))+int(b.group(3)))//2))
fields.sort()
pts = [f"{x} {y}" for y, x in fields]
print(" ".join(pts[:2]) if len(pts) >= 2 else "")
PYEOF
)"
  if [ -n "${p0:-}" ] && [ -n "${p2:-}" ]; then
    adb shell input tap $p0 $p1; sleep 1; adb shell input text "$TEST_EMAIL"; sleep 1
    adb shell input tap $p2 $p3; sleep 1; adb shell input text "123456"; sleep 1
    adb shell input keyevent 4 >/dev/null 2>&1 || true
    tap_text_scroll "تسجيل الدخول" 4 || true
    sleep 15
  fi
fi
ensure_app_foreground
shot 3501-after-signin

echo "== open the adhan library =="
ensure_app_foreground
tap_text "العبادة" || true
sleep 4
ensure_app_foreground
if ! tap_text_scroll "الأذان" 6; then echo "MISSING: adhan entry"; shot 3502-adhan-missing; fi
sleep 4
ensure_app_foreground
shot 3502-adhan-library
dump_texts

echo "== download one sound =="
if tap_text "أذان المسجد النبوي"; then
  sleep 3
  ensure_app_foreground
  shot 3503-selected
  dump_texts
  if tap_text "اختيار" || tap_text "تنزيل"; then
    sleep 2
    shot 3504-downloading
    sleep 18
    shot 3505-after-download
    dump_texts
  fi
else
  echo "MISSING: madinah card"
  shot 3503-card-missing
fi

echo "== the file on the device =="
adb shell run-as "$PKG" ls -la files/adhan 2>/dev/null || adb shell ls -la /data/data/$PKG/files/adhan 2>/dev/null || echo "cannot read app files"
adb logcat -d | grep -aiE "adhan|download" | tail -10
shot 3506-final
echo "== done adhan-on-demand =="
