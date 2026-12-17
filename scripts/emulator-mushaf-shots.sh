#!/usr/bin/env bash
# Drives a booted emulator to the adhan library and screenshots the credit line printed under each
# voice, so the wording is seen on the real app instead of assumed from the source string.
set -uo pipefail

PKG="com.app.omnilifecenter"
OUT="${OUT_DIR:-/tmp/emulator-shots}"
APK="${APK_PATH:-android/app/build/outputs/apk/release/app-release.apk}"
mkdir -p "$OUT"

# Every shot pulls the app back to the front first: a dialog, a system screen or a rotation can
# leave the launcher on top and every frame after that is the launcher.
shot() { ensure_app_foreground >/dev/null 2>&1 || true; sleep 1; adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; echo "shot: $1"; }

dump_texts() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  python3 /tmp/dump_texts.py
}

tap_text() {
  local label="$1"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  local point
  point=$(python3 /tmp/find_text.py "$label")
  if [ -z "$point" ]; then
    return 1
  fi
  echo "tap '$label' at $point"
  adb shell input tap $point
  sleep 2
  return 0
}

# «الأذان» is a substring of «صوت الأذان» and «تنبيه قبل الأذان», so a contains-match can land on
# the settings row instead of the library. These two only ever match the whole label.
cat > /tmp/find_exact.py <<'PYEOF'
import re, sys
label = sys.argv[1].strip()
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(0)
candidates = []
for node in re.findall(r"<node[^>]*>", xml):
    text = (re.search(r'text="([^"]*)"', node) or [None, ""])[1].strip()
    desc = (re.search(r'content-desc="([^"]*)"', node) or [None, ""])[1].strip()
    if label not in (text, desc):
        continue
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    if x2 - x1 <= 0 or y2 - y1 <= 0:
        continue
    clickable = re.search(r'clickable="true"', node) is not None
    candidates.append((0 if clickable else 1, (x1 + x2) // 2, (y1 + y2) // 2))
if candidates:
    candidates.sort()
    print(f"{candidates[0][1]} {candidates[0][2]}")
PYEOF

tap_exact() {
  local label="$1"
  refresh_dump
  local point
  point=$(python3 /tmp/find_exact.py "$label")
  if [ -z "$point" ]; then
    return 1
  fi
  echo "tap exact '$label' at $point"
  adb shell input tap $point
  sleep 2
  return 0
}

verify_text() {
  if ! refresh_dump; then return 1; fi
  grep -q "$1" /tmp/ui.xml
}

# Tap a label and prove the target screen arrived. A tap that lands while the app is still
# animating does nothing and leaves the shot on the previous screen, which is how the first
# adhan run photographed the hub instead of the library.
open_expect() {
  local label="$1" expect="$2" tries="${3:-4}" i=0
  while [ "$i" -lt "$tries" ]; do
    ensure_app_foreground
    if tap_exact "$label"; then
      sleep 3
      if verify_text "$expect"; then echo "opened '$expect' via '$label'"; return 0; fi
      echo "'$expect' not on screen after tapping '$label'"
    else
      echo "'$label' not found on screen"
    fi
    i=$((i + 1))
    sleep 2
  done
  return 1
}

logcat_dump() {
  adb logcat -d -t 800 > "$OUT/logcat.txt" 2>/dev/null || true
  echo "== logcat errors =="
  grep -aE "FATAL EXCEPTION|AndroidRuntime|ReactNativeJS.*[Ee]rror|ANR in" "$OUT/logcat.txt" 2>/dev/null | tail -25 || true
}

recover_app() {
  dismiss_dialogs
  ensure_app_foreground
}

wait_for() {
  local label="$1"
  local tries="${2:-10}"
  local i=0
  while [ "$i" -lt "$tries" ]; do
    if tap_text "$label"; then
      echo "found '$label' after ${i} tries"
      return 0
    fi
    recover_app
    sleep 3
    i=$((i + 1))
  done
  return 1
}

# The live countdown keeps the window from ever going idle, so uiautomator intermittently refuses
# to dump. Never delete the last good dump before a new one is in hand, and retry until one lands.
refresh_dump() {
  local i=0
  while [ "$i" -lt 4 ]; do
    adb shell uiautomator dump --compressed /sdcard/ui.xml >/dev/null 2>&1 || true
    if adb pull /sdcard/ui.xml /tmp/ui_new.xml >/dev/null 2>&1 && [ -s /tmp/ui_new.xml ]; then
      mv /tmp/ui_new.xml /tmp/ui.xml
      return 0
    fi
    i=$((i + 1))
    sleep 1
  done
  echo "uiautomator dump failed"
  return 1
}

tour_visible() {
  refresh_dump
  if [ ! -s /tmp/ui.xml ]; then echo "unknown"; return; fi
  if grep -q "جولة تعريفية" /tmp/ui.xml || grep -qi "onboarding" /tmp/ui.xml; then echo "yes"; else echo "no"; fi
}

dismiss_onboarding() {
  local i=0
  while [ "$i" -lt 12 ]; do
    case "$(tour_visible)" in
      no) echo "onboarding closed"; return 0 ;;
    esac
    if ! tap_text "تخطي الجولة"; then
      if ! tap_text "Skip tour"; then
        if ! tap_text "التالي"; then
          tap_text "Next" || true
        fi
      fi
    fi
    echo "onboarding step tapped ($i)"
    sleep 2
    i=$((i + 1))
  done
  echo "onboarding still visible after 12 tries"
  return 1
}

dismiss_dialogs() {
  local i=0
  while [ "$i" -lt 4 ]; do
    refresh_dump
    [ -s /tmp/ui.xml ] || return 0
    grep -q "isn't responding\|لا يستجيب\|has stopped\|تم إيقاف" /tmp/ui.xml || return 0
    echo "system dialog on screen; dismissing"
    if grep -q "Launcher" /tmp/ui.xml; then
      tap_text "Close app" || tap_text "إغلاق التطبيق" || tap_text "Wait" || true
    else
      tap_text "Wait" || tap_text "انتظار" || tap_text "Close app" || true
    fi
    sleep 2
    i=$((i + 1))
  done
}

tap_text_scroll() {
  local label="$1"
  local tries="${2:-4}"
  local i=0
  while [ "$i" -lt "$tries" ]; do
    local attempt=0
    while [ "$attempt" -lt 3 ]; do
      tap_text "$label" && return 0
      sleep 1
      attempt=$((attempt + 1))
    done
    adb shell input swipe 360 1150 360 650 320 >/dev/null 2>&1 || true
    sleep 2
    i=$((i + 1))
  done
  return 1
}

ensure_app_foreground() {
  local focus
  focus=$(adb shell dumpsys window 2>/dev/null | grep -m1 "mCurrentFocus" || true)
  case "$focus" in
    *"$PKG"*) return 0 ;;
  esac
  echo "foreground was: ${focus:-unknown}"
  adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
  sleep 6
}

cat > /tmp/tap_edit.py <<'PYEOF'
import re, sys
index = int(sys.argv[1])
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(1)
fields = []
for node in re.findall(r"<node[^>]*>", xml):
    cls = re.search(r'class="([^"]*)"', node)
    if not cls or "EditText" not in cls.group(1):
        continue
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    if x2 - x1 <= 0 or y2 - y1 <= 0:
        continue
    fields.append(((y1 + y2) // 2, (x1 + x2) // 2))
fields.sort()
if index >= len(fields):
    sys.exit(1)
y, x = fields[index]
print(f"{x} {y}")
PYEOF

fill_edit() {
  local index="$1"
  local text="$2"
  local point=""
  local tries=0
  while [ -z "$point" ] && [ "$tries" -lt 4 ]; do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
    point=$(python3 /tmp/tap_edit.py "$index" 2>/dev/null)
    if [ -z "$point" ]; then
      echo "field $index off screen; scrolling"
      adb shell input swipe 360 1200 360 600 280 >/dev/null 2>&1 || true
      sleep 1
    fi
    tries=$((tries + 1))
  done
  if [ -z "$point" ]; then
    echo "field $index not found"
    return 1
  fi
  adb shell input tap $point
  sleep 1
  adb shell input text "$text"
  sleep 1
  adb shell input keyevent 4 >/dev/null 2>&1 || true
  sleep 1
  return 0
}

pass_first_run_gates() {
  local i=0
  while [ "$i" -lt 10 ]; do
    refresh_dump
    if [ -s /tmp/ui.xml ] && grep -q "العبادة" /tmp/ui.xml; then echo "tabs reached"; return 0; fi
    if [ ! -s /tmp/ui.xml ]; then sleep 2; i=$((i + 1)); continue; fi
    if grep -q "ديانتك إيه" /tmp/ui.xml; then
      echo "religion gate"
      tap_text "مسلم" || true
      sleep 2
      tap_text "متابعة" || true
    elif grep -q "متابعة" /tmp/ui.xml; then
      echo "continue gate"
      tap_text "متابعة" || true
    elif grep -q "أختار بعدين" /tmp/ui.xml; then
      echo "later gate"
      tap_text "أختار بعدين" || true
    elif grep -q "تخطي" /tmp/ui.xml; then
      echo "skip gate"
      tap_text "تخطي الجولة" || tap_text "تخطي" || true
    elif grep -q "السماح\|Allow" /tmp/ui.xml; then
      echo "permission gate"
      tap_text "السماح" || tap_text "Allow" || true
    else
      echo "no known gate left"
      return 1
    fi
    sleep 3
    i=$((i + 1))
  done
  return 1
}

sign_up_test_account() {
  local stamp
  stamp=$(date +%s)
  TEST_EMAIL="test_adhan_credit${stamp}@omnilife.test"
  echo "signing up $TEST_EMAIL"
  tap_text_scroll "إنشاء حساب جديد" 3 || { echo "register entry missing"; dump_texts; return 1; }
  local i=0
  while [ "$i" -lt 6 ]; do
    if grep -q "إنشاء ملفك الشخصي" /tmp/ui.xml 2>/dev/null; then break; fi
    sleep 2
    refresh_dump
    i=$((i + 1))
  done
  dump_texts
  fill_edit 0 "test_adhan_credit"
  fill_edit 1 "31"
  fill_edit 2 "$TEST_EMAIL"
  fill_edit 3 "01000000000"
  fill_edit 5 "123456"
  fill_edit 6 "123456"
  sleep 1
  tap_text_scroll "إنشاء الحساب" 4 || { echo "register submit missing"; dump_texts; return 1; }
  sleep 12
  dump_texts
  return 0
}

cat > /tmp/find_text.py <<'PYEOF'
import re, sys
label = sys.argv[1]
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(0)
candidates = []
for node in re.findall(r"<node[^>]*>", xml):
    text = re.search(r'text="([^"]*)"', node)
    desc = re.search(r'content-desc="([^"]*)"', node)
    value = (text.group(1) if text else "") + "|" + (desc.group(1) if desc else "")
    if label not in value:
        continue
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    if x2 - x1 <= 0 or y2 - y1 <= 0:
        continue
    clickable = re.search(r'clickable="true"', node) is not None
    candidates.append((0 if clickable else 1, (x1 + x2) // 2, (y1 + y2) // 2))
if candidates:
    candidates.sort()
    print(f"{candidates[0][1]} {candidates[0][2]}")
    sys.exit(0)
PYEOF

cat > /tmp/dump_texts.py <<'PYEOF'
import re
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    print("VISIBLE: <no dump>")
    raise SystemExit
seen = []
for node in re.findall(r"<node[^>]*>", xml):
    for attr in ("text", "content-desc"):
        m = re.search(attr + r'="([^"]+)"', node)
        if m and m.group(1).strip():
            seen.append(m.group(1).strip())
print("VISIBLE:", " | ".join(dict.fromkeys(seen))[:2500])
PYEOF

echo "== boot =="
adb wait-for-device
adb shell settings put global window_animation_scale 0 || true
adb shell settings put global transition_animation_scale 0 || true
adb shell settings put global animator_duration_scale 0 || true
adb shell settings put global hide_error_dialogs 1 || true
adb emu geo fix 31.2357 30.0444 || true

echo "== install =="
adb install -r "$APK" || exit 1
for perm in android.permission.ACCESS_FINE_LOCATION android.permission.ACCESS_COARSE_LOCATION android.permission.POST_NOTIFICATIONS; do
  adb shell pm grant "$PKG" "$perm" >/dev/null 2>&1 || true
done

echo "== device timezone =="
adb root >/dev/null 2>&1 || true
sleep 3
adb shell setprop persist.sys.timezone Africa/Cairo >/dev/null 2>&1 || true

echo "== launch =="
adb shell am start -n "$PKG/.MainActivity" || exit 1
sleep 30
recover_app
shot 01-launch
dismiss_onboarding || true
recover_app
dump_texts
sign_up_test_account || { echo "sign-up did not complete"; shot 02-signup-failed; logcat_dump; exit 1; }
sleep 4
pass_first_run_gates || { echo "first-run gates did not clear"; dump_texts; shot 03-gates-stuck; logcat_dump; exit 1; }
sleep 2
adb shell wm size 1080x2400 >/dev/null 2>&1 || true
adb shell wm density 420 >/dev/null 2>&1 || true
sleep 3

# The mushaf page is one big text node, so an ayah is opened by tapping inside the paper.
open_ayah_sheet() {
  local i=0
  while [ "$i" -lt 5 ]; do
    adb shell input tap 540 $((1150 + i * 90)) >/dev/null 2>&1 || true
    sleep 3
    refresh_dump
    if [ -s /tmp/ui.xml ] && grep -q "علّم الآية" /tmp/ui.xml; then
      echo "ayah sheet opened at try $i"
      return 0
    fi
    i=$((i + 1))
  done
  echo "ayah sheet did not open"
  return 1
}

echo "== mushaf =="
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
sleep 8
ensure_app_foreground
pass_first_run_gates || true
ensure_app_foreground
# The hub carries a live countdown, so uiautomator never sees it idle and every dump fails. The tab
# and the «المصحف» row are tapped at their fixed positions on the 1080x2400 screen instead, and the
# page that opens is checked by eye before anything is sent.
adb shell input tap 687 2301 >/dev/null 2>&1 || true
sleep 4
ensure_app_foreground
shot 10-worship-tab
dump_texts
adb shell input tap 700 1470 >/dev/null 2>&1 || true
sleep 6
ensure_app_foreground
shot 11-page-light
dump_texts
if verify_text "احفظ الصفحة"; then
  echo "mushaf page confirmed"
else
  echo "WARNING: mushaf page not confirmed by text; inspect 11-page-light.png before sending"
fi

echo "== save the page =="
tap_exact "احفظ الصفحة" || echo "save-page pill not found"
sleep 3
shot 12-page-saved-light
dump_texts

echo "== ayah sheet, light =="
open_ayah_sheet || true
shot 13-ayah-sheet-light
dump_texts
tap_exact "علّم الآية" || echo "save-ayah action not found"
sleep 3
shot 14-ayah-saved-light
dump_texts

echo "== dark mode =="
tap_exact "المظهر" || echo "theme toggle not found"
sleep 3
shot 20-page-dark
dump_texts

echo "== ayah sheet, dark =="
open_ayah_sheet || true
shot 21-ayah-sheet-dark
dump_texts
tap_exact "تفسير الآية" || echo "tafsir action not found"
sleep 3
shot 22-tafsir-dark
dump_texts
adb shell input keyevent 4 >/dev/null 2>&1 || true
sleep 2

echo "== saved screen =="
tap_exact "المحفوظات" || echo "saved entry not found"
sleep 3
shot 30-saved-dark
dump_texts
adb shell input keyevent 4 >/dev/null 2>&1 || true
sleep 2

echo "== printed page image =="
tap_exact "صورة الصفحة" || echo "image pill not found"
sleep 10
shot 40-image-dark
dump_texts
tap_exact "المظهر" || true
sleep 3
shot 41-image-light
dump_texts
tap_exact "المصحف" || true
sleep 3
shot 42-page-light-again
dump_texts

echo "== listening: the ayah being recited is highlighted =="
open_ayah_sheet || true
tap_exact "اسمع الآية" || echo "listen action not found"
sleep 10
shot 50-playing
dump_texts
if grep -q "بتتلا" /tmp/ui.xml; then
  echo "FOUND: player bar"
else
  echo "NOT FOUND: player bar (audio may not start on a silent emulator)"
fi

logcat_dump
echo "== done =="
ls -la "$OUT"
