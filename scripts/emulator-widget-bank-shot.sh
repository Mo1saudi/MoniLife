#!/usr/bin/env bash
# Walks the six fixed screens and the four accepted suggestions on a booted emulator, so the after
# state of every item in the QA report is seen on the real app instead of assumed from the source.
set -uo pipefail

PKG="com.app.omnilifecenter"
OUT="${OUT_DIR:-/tmp/emulator-shots}"
APK="${APK_PATH:-android/app/build/outputs/apk/release/app-release.apk}"
mkdir -p "$OUT"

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

# Cold start on the CI emulator sometimes takes longer than one sleep, and a launch that loses the
# race leaves every later step photographing the launcher. Retry until the app really is focused.
ensure_app_foreground() {
  local focus i=0
  while [ "$i" -lt 4 ]; do
    focus=$(adb shell dumpsys window 2>/dev/null | grep -m1 "mCurrentFocus" || true)
    case "$focus" in
      *"$PKG"*) return 0 ;;
    esac
    echo "foreground was: ${focus:-unknown}"
    adb shell am start -W -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
    sleep 8
    i=$((i + 1))
  done
  focus=$(adb shell dumpsys window 2>/dev/null | grep -m1 "mCurrentFocus" || true)
  case "$focus" in
    *"$PKG"*) return 0 ;;
  esac
  echo "foreground was: ${focus:-unknown}"
  return 1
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
    elif grep -qi "nexuslauncher\|launcher" /tmp/ui.xml; then
      echo "launcher is showing; bringing the app back"
      ensure_app_foreground >/dev/null 2>&1 || true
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
  TEST_EMAIL="mohamed${stamp}@omnilife.test"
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
  fill_edit 0 "Mohamed"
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
adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global transition_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global animator_duration_scale 0 >/dev/null 2>&1 || true
adb shell settings put global hide_error_dialogs 1 >/dev/null 2>&1 || true
adb emu geo fix 31.2357 30.0444 >/dev/null 2>&1 || true

# من غير السطور دي التطبيق مش متسطّب أصلاً، فكل am start بيرجع result code=-92 واللانشر بيفضل
# قدام وكل اللقطات تطلع للاunchر بدل التطبيق.
echo "== install =="
adb install -r "$APK" || exit 1
for perm in android.permission.ACCESS_FINE_LOCATION android.permission.ACCESS_COARSE_LOCATION android.permission.POST_NOTIFICATIONS; do
  adb shell pm grant "$PKG" "$perm" >/dev/null 2>&1 || true
done

echo "== device timezone =="
# The runner's clock is UTC. A device left on UTC draws a status bar that disagrees with Cairo
# prayer times in every frame, so the timezone is set through the alarm service (works without
# root) and then proven, instead of being assumed from a silent setprop.
adb shell settings put global auto_time_zone 0 >/dev/null 2>&1 || true
adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
adb root >/dev/null 2>&1 || true
sleep 3
adb shell setprop persist.sys.timezone Africa/Cairo >/dev/null 2>&1 || true
adb shell service call alarm 3 s16 Africa/Cairo >/dev/null 2>&1 || true
adb shell am broadcast -a android.intent.action.TIMEZONE_CHANGED >/dev/null 2>&1 || true
sleep 3
echo "device date: $(adb shell date 2>/dev/null)"
echo "device tz: $(adb shell getprop persist.sys.timezone 2>/dev/null)"
if ! adb shell date 2>/dev/null | grep -qE "\+0200|\+0300|EET|EEST"; then
  echo "TIMEZONE NOT APPLIED — every prayer countdown in this run would be off by the offset"
fi
adb shell svc power stayon true >/dev/null 2>&1 || true

echo "== launch =="
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
sleep 20
ensure_app_foreground
dismiss_onboarding || true
recover_app
refresh_dump
# A fresh install has no account, so the app stops on «جاهز لبدء يومك؟». Register the throwaway
# test account the other emulator scripts use, then clear whatever onboarding is left.
if ! grep -q "العبادة" /tmp/ui.xml 2>/dev/null; then
  sign_up_test_account || { echo "sign-up did not complete"; dump_texts; shot 01b-signup-failed; logcat_dump; exit 1; }
  sleep 4
fi
pass_first_run_gates || { echo "first-run gates did not clear"; dump_texts; shot 01c-gates-stuck; logcat_dump; exit 1; }
shot 01-ready

echo "== money tab =="
money_visible() {
  refresh_dump || return 1
  grep -q "سجّل مصروفاتك اليومية" /tmp/ui.xml && return 0
  grep -q "معاملات اليوم" /tmp/ui.xml && return 0
  return 1
}

go_fitness() {
  local i=0
  while [ "$i" -lt 7 ]; do
    ensure_app_foreground
    if [ "$i" -ge 2 ]; then
      echo "tap health tab at fixed position"
      adb shell input tap 324 2270
    else
      tap_exact "الصحة" >/dev/null 2>&1 || tap_text "الصحة" >/dev/null 2>&1 || true
    fi
    sleep 4
    if fitness_visible; then echo "health tab open"; return 0; fi
    i=$((i + 1))
  done
  echo "MISSING: health tab"
  return 1
}

fitness_visible() {
  refresh_dump || return 1
  grep -q "تمرين النهاردة" /tmp/ui.xml && return 0
  grep -q "القوالب الجاهزة" /tmp/ui.xml && return 0
  return 1
}

go_money() {
  local i=0
  while [ "$i" -lt 7 ]; do
    ensure_app_foreground
    # The tab label «المال» also appears in screen text, and a text tap can land while the app is
    # animating and do nothing (that is how an earlier run photographed العادات instead). Text
    # first, then the tab bar's fixed position on 1080x2400, and prove the screen each time.
    if [ "$i" -ge 1 ]; then
      echo "tap money tab at fixed position"
      adb shell input tap 542 2248
    else
      tap_exact "الفلوس" >/dev/null 2>&1 || tap_text "الفلوس" >/dev/null 2>&1 || true
    fi
    sleep 4
    if money_visible; then echo "money tab open"; return 0; fi
    i=$((i + 1))
  done
  echo "MISSING: money tab"
  return 1
}
true


add_expense() {
  local amount="$1" name="$2" tag="$3"
  tap_exact "إضافة مصروف يومي" >/dev/null 2>&1 || tap_text "إضافة مصروف يومي" >/dev/null 2>&1 || { echo "add button missing"; return 1; }
  sleep 3
  fill_edit 0 "$amount"
  fill_edit 1 "$name"
  sleep 1
  tap_exact "حفظ المصروف" >/dev/null 2>&1 || tap_text "حفظ المصروف" >/dev/null 2>&1 || { echo "save missing"; return 1; }
  sleep 3
  echo "recorded $name $amount"
  return 0
}

echo "== five-tab shell =="
shot 00-today-five-tabs
tap_exact "أنا" >/dev/null 2>&1 || tap_text "أنا" >/dev/null 2>&1 || echo "me tab missing"
sleep 3
shot 00b-me-hub
dump_texts
tap_exact "المهام" >/dev/null 2>&1 || tap_text "المهام" >/dev/null 2>&1 || echo "tasks tile missing"
sleep 3
shot 00c-tasks-from-me
tap_exact "أنا" >/dev/null 2>&1 || tap_text "أنا" >/dev/null 2>&1 || true
sleep 2

echo "== fitness tab =="
go_fitness || { shot 02-fitness-FAILED; dump_texts; logcat_dump; exit 1; }
shot 01-fitness-empty
dump_texts

echo "== health segments: meds and appointments =="
tap_exact "الأدوية" >/dev/null 2>&1 || tap_text "الأدوية" >/dev/null 2>&1 || echo "meds segment missing"
sleep 2
shot 05-health-meds
dump_texts
tap_exact "المواعيد" >/dev/null 2>&1 || tap_text "المواعيد" >/dev/null 2>&1 || echo "appointments segment missing"
sleep 2
shot 06-health-appointments
dump_texts
tap_exact "اللياقة" >/dev/null 2>&1 || tap_text "اللياقة" >/dev/null 2>&1 || echo "fitness segment missing"
sleep 2

echo "== open the three-day plan =="
tap_exact "جيم ٣ أيام" >/dev/null 2>&1 || tap_text "جيم ٣ أيام" >/dev/null 2>&1 || echo "template card missing"
sleep 2
shot 02-fitness-session
dump_texts

echo "== log one set and finish =="
tap_text "تم" >/dev/null 2>&1 || tap_text "Done" >/dev/null 2>&1 || echo "set check missing"
sleep 2
shot 03-fitness-set-done
dump_texts
tap_exact "خلّص التمرين واحفظه" >/dev/null 2>&1 || tap_text "خلّص التمرين واحفظه" >/dev/null 2>&1 || echo "finish missing"
sleep 3
go_fitness >/dev/null 2>&1 || true
adb shell input swipe 540 1700 540 900 300 >/dev/null 2>&1 || true
sleep 2
shot 04-fitness-history
dump_texts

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

# Cold start on the CI emulator sometimes takes longer than one sleep, and a launch that loses the
# race leaves every later step photographing the launcher. Retry until the app really is focused.
ensure_app_foreground() {
  local focus i=0
  while [ "$i" -lt 4 ]; do
    focus=$(adb shell dumpsys window 2>/dev/null | grep -m1 "mCurrentFocus" || true)
    case "$focus" in
      *"$PKG"*) return 0 ;;
    esac
    echo "foreground was: ${focus:-unknown}"
    adb shell am start -W -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
    sleep 8
    i=$((i + 1))
  done
  focus=$(adb shell dumpsys window 2>/dev/null | grep -m1 "mCurrentFocus" || true)
  case "$focus" in
    *"$PKG"*) return 0 ;;
  esac
  echo "foreground was: ${focus:-unknown}"
  return 1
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
    elif grep -qi "nexuslauncher\|launcher" /tmp/ui.xml; then
      echo "launcher is showing; bringing the app back"
      ensure_app_foreground >/dev/null 2>&1 || true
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
  TEST_EMAIL="mohamed${stamp}@omnilife.test"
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
  fill_edit 0 "Mohamed"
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
adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global transition_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global animator_duration_scale 0 >/dev/null 2>&1 || true
adb shell settings put global hide_error_dialogs 1 >/dev/null 2>&1 || true
adb emu geo fix 31.2357 30.0444 >/dev/null 2>&1 || true

# من غير السطور دي التطبيق مش متسطّب أصلاً، فكل am start بيرجع result code=-92 واللانشر بيفضل
# قدام وكل اللقطات تطلع للاunchر بدل التطبيق.
echo "== install =="
adb install -r "$APK" || exit 1
for perm in android.permission.ACCESS_FINE_LOCATION android.permission.ACCESS_COARSE_LOCATION android.permission.POST_NOTIFICATIONS; do
  adb shell pm grant "$PKG" "$perm" >/dev/null 2>&1 || true
done

echo "== device timezone =="
adb root >/dev/null 2>&1 || true
sleep 3
adb shell setprop persist.sys.timezone Africa/Cairo >/dev/null 2>&1 || true
adb shell settings put system time_zone Africa/Cairo >/dev/null 2>&1 || true
adb shell svc power stayon true >/dev/null 2>&1 || true

echo "== launch =="
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
sleep 20
ensure_app_foreground
dismiss_onboarding || true
recover_app
refresh_dump
# A fresh install has no account, so the app stops on «جاهز لبدء يومك؟». Register the throwaway
# test account the other emulator scripts use, then clear whatever onboarding is left.
if ! grep -q "العبادة" /tmp/ui.xml 2>/dev/null; then
  sign_up_test_account || { echo "sign-up did not complete"; dump_texts; shot 01b-signup-failed; logcat_dump; exit 1; }
  sleep 4
fi
pass_first_run_gates || { echo "first-run gates did not clear"; dump_texts; shot 01c-gates-stuck; logcat_dump; exit 1; }
shot 01-ready

echo "== money tab =="
money_visible() {
  refresh_dump || return 1
  grep -q "سجّل مصروفاتك اليومية" /tmp/ui.xml && return 0
  grep -q "معاملات اليوم" /tmp/ui.xml && return 0
  return 1
}

go_money() {
  local i=0
  while [ "$i" -lt 7 ]; do
    ensure_app_foreground
    # The tab label «المال» also appears in screen text, and a text tap can land while the app is
    # animating and do nothing (that is how an earlier run photographed العادات instead). Text
    # first, then the tab bar's fixed position on 1080x2400, and prove the screen each time.
    if [ "$i" -ge 1 ]; then
      echo "tap money tab at fixed position"
      adb shell input tap 542 2248
    else
      tap_exact "الفلوس" >/dev/null 2>&1 || tap_text "الفلوس" >/dev/null 2>&1 || true
    fi
    sleep 4
    if money_visible; then echo "money tab open"; return 0; fi
    i=$((i + 1))
  done
  echo "MISSING: money tab"
  return 1
}
true


add_expense() {
  local amount="$1" name="$2" tag="$3"
  tap_exact "إضافة مصروف يومي" >/dev/null 2>&1 || tap_text "إضافة مصروف يومي" >/dev/null 2>&1 || { echo "add button missing"; return 1; }
  sleep 3
  fill_edit 0 "$amount"
  fill_edit 1 "$name"
  sleep 1
  tap_exact "حفظ المصروف" >/dev/null 2>&1 || tap_text "حفظ المصروف" >/dev/null 2>&1 || { echo "save missing"; return 1; }
  sleep 3
  echo "recorded $name $amount"
  return 0
}

echo "== record two expenses =="
add_expense "385" "Talabat" "one"
sleep 2
# The composer closed on the dashboard after the first save, so walk back to the money tab first.
money_visible || go_money >/dev/null 2>&1 || true
for _ in 1 2 3; do adb shell input swipe 540 900 540 1800 260 >/dev/null 2>&1 || true; sleep 1; done
sleep 2
add_expense "75" "Uber" "two"
sleep 3
ensure_app_foreground
# scroll to the transactions block that carries the filter
adb shell input swipe 540 1600 540 900 320 >/dev/null 2>&1 || true
sleep 2
shot 03-money-filter
dump_texts

echo "== search =="
# One typing path only: fill_edit already types the text, so appending another "input text" left
# «TalTal» in the field and every filter shot afterwards showed zero results.
money_visible || go_money >/dev/null 2>&1 || true
adb shell input swipe 540 1600 540 900 320 >/dev/null 2>&1 || true
sleep 2
if tap_text "دوّر على معاملة" >/dev/null 2>&1; then
  sleep 1
  adb shell input text "Tal" >/dev/null 2>&1 || true
  sleep 3
  shot 04-money-search
  dump_texts
  for _ in 1 2 3 4 5 6; do adb shell input keyevent 67 >/dev/null 2>&1 || true; done
  sleep 1
  # Never send BACK here: it closes the money screen and every later frame comes out on «اليوم»
  # (that is exactly what the previous run produced). Tap the section header to drop the keyboard.
  tap_exact "معاملات اليوم" >/dev/null 2>&1 || adb shell input tap 540 880 >/dev/null 2>&1 || true
  sleep 2
else
  echo "MISSING: search field"
fi
money_visible || go_money >/dev/null 2>&1 || true
# The chips sit well below the fold (past the totals, the SMS card and the month report), so the
# frame needs several swipes, not one, before the search box and the filter chips are on screen.
for _ in 1 2 3 4; do adb shell input swipe 540 1800 540 900 260 >/dev/null 2>&1 || true; sleep 1; done
sleep 2
shot 04b-money-chips
dump_texts

echo "== direction filter =="
money_visible || go_money >/dev/null 2>&1 || true
tap_exact "خارج" >/dev/null 2>&1 || tap_text "خارج" >/dev/null 2>&1 || echo "out chip missing"
sleep 2
shot 05-money-out-filter
dump_texts
money_visible || go_money >/dev/null 2>&1 || true
tap_exact "داخل" >/dev/null 2>&1 || tap_text "داخل" >/dev/null 2>&1 || echo "in chip missing"
sleep 2
shot 06-money-in-filter
dump_texts
money_visible || go_money >/dev/null 2>&1 || true
tap_exact "الكل" >/dev/null 2>&1 || tap_text "الكل" >/dev/null 2>&1 || true
sleep 1
shot 07-money-all
dump_texts

# ---------------------------------------------------------------------------
# The two frames still owed: the widget at each shape, and the recorded bank transaction row.
# This script reuses the sign-in path that has been reliable, instead of the widget-only script
# whose first-run gate check kept mis-reading a mid-animation dump.
# ---------------------------------------------------------------------------
echo "== widget settings =="
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -n "$PKG/.MainActivity" --es omni-route widgetSettings >/dev/null 2>&1 || true
sleep 14
ensure_app_foreground
refresh_dump
if tap_text "معاينة حقيقية" >/dev/null 2>&1 || grep -q "معاينة" /tmp/ui.xml 2>/dev/null; then
  echo "widget settings open"
else
  echo "widget settings route missed"
fi
sleep 4
shot 20-widget-settings
dump_texts
if tap_text "صغير"; then sleep 4; shot 21-widget-small; dump_texts; fi
if tap_text "متوسط"; then sleep 4; shot 22-widget-medium; dump_texts; fi
if tap_text "كبير"; then sleep 4; shot 23-widget-large; dump_texts; fi
# The day-name size control must change the preview. The widget-shape chips and the day-name chips
# carry the same labels, so match the chip that sits directly under «حجم اسم اليوم», not the first
# «كبير» on the screen (that one is the widget shape, and it is what the earlier run photographed).
cat > /tmp/find_below.py <<'PYEOF'
import re, sys
anchor, label = sys.argv[1].strip(), sys.argv[2].strip()
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(0)
nodes = []
for node in re.findall(r"<node[^>]*>", xml):
    text = (re.search(r'text="([^"]*)"', node) or [None, ""])[1].strip()
    desc = (re.search(r'content-desc="([^"]*)"', node) or [None, ""])[1].strip()
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not b:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    nodes.append((text, desc, x1, y1, x2, y2))
anchor_y = None
for text, desc, x1, y1, x2, y2 in nodes:
    if anchor in (text, desc):
        anchor_y = y2
        break
if anchor_y is None:
    sys.exit(0)
best = None
for text, desc, x1, y1, x2, y2 in nodes:
    if label not in (text, desc):
        continue
    if y1 < anchor_y:
        continue
    gap = y1 - anchor_y
    if best is None or gap < best[0]:
        best = (gap, (x1 + x2) // 2, (y1 + y2) // 2)
if best:
    print(f"{best[1]} {best[2]}")
PYEOF
for _ in 1 2 3 4 5 6; do
  refresh_dump || true
  if grep -q "حجم اسم اليوم" /tmp/ui.xml 2>/dev/null; then break; fi
  adb shell input swipe 540 1700 540 900 300 >/dev/null 2>&1 || true
  sleep 2
done
refresh_dump || true
point=$(python3 /tmp/find_below.py "حجم اسم اليوم" "صغير" 2>/dev/null)
if [ -n "$point" ]; then adb shell input tap $point; echo "day size small at $point"; else echo "MISSING: day size small chip"; fi
sleep 2
# The preview sits at the top of the same scroll view, so come back up before photographing it.
for _ in 1 2 3 4 5; do adb shell input swipe 540 900 540 1900 260 >/dev/null 2>&1 || true; done
sleep 3
shot 24-day-before
for _ in 1 2 3 4 5 6; do
  refresh_dump || true
  if grep -q "حجم اسم اليوم" /tmp/ui.xml 2>/dev/null; then break; fi
  adb shell input swipe 540 1700 540 900 300 >/dev/null 2>&1 || true
  sleep 2
done
refresh_dump || true
point=$(python3 /tmp/find_below.py "حجم اسم اليوم" "كبير" 2>/dev/null)
if [ -n "$point" ]; then adb shell input tap $point; echo "day size large at $point"; else echo "MISSING: day size large chip"; fi
sleep 2
for _ in 1 2 3 4 5; do adb shell input swipe 540 900 540 1900 260 >/dev/null 2>&1 || true; done
sleep 3
shot 25-day-after
dump_texts

echo "== bank transaction row =="
adb shell pm grant "$PKG" android.permission.READ_SMS >/dev/null 2>&1 || true
adb shell pm grant "$PKG" android.permission.RECEIVE_SMS >/dev/null 2>&1 || true
TODAY_DM=$(TZ=Africa/Cairo date +%d/%m)
adb emu sms send 201000000000 "بنك مصر: تم خصم مبلغ 385.00 ج.م من بطاقتك المنتهية بـ 1234 لدى TALABAT بتاريخ ${TODAY_DM}. الرصيد المتاح 12,430.55 ج.م." >/dev/null 2>&1 || echo "sms inject failed"
sleep 4
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
sleep 14
ensure_app_foreground
go_money || { shot 30-money-missing; dump_texts; logcat_dump; exit 1; }
tap_text "تتبع المصروفات التلقائي عبر الرسائل البنكية" >/dev/null 2>&1 || true
sleep 2
refresh_dump
point=$(python3 /tmp/find_class.py "Switch" 2>/dev/null)
if [ -n "$point" ]; then adb shell input tap $point; sleep 5; fi
shot 31-tracker
dump_texts
row=""
n=0
for _ in 1 2 3 4 5 6 7 8 9 10; do
  adb shell input swipe 540 1800 540 950 300 >/dev/null 2>&1 || true
  sleep 2
  n=$((n + 1))
  shot "40-scroll-$n"
  refresh_dump
  if grep -qi "TALABAT\|طلبات" /tmp/ui.xml 2>/dev/null; then row="yes"; break; fi
done
echo "transaction row: ${row:-not found}"
shot 32-transaction-row
dump_texts
adb shell input swipe 540 1500 540 1050 260 >/dev/null 2>&1 || true
sleep 2
shot 33-transaction-row-tight
dump_texts

logcat_dump
echo "== done =="
ls -la "$OUT"
