#!/usr/bin/env bash
# (الافتراضي على كل دفعة) يصوّر المهام الفرعية والمهام المتكررة من نسخة حقيقية على المحاكي: مهمة كبيرة تحتها مهام صغيرة،
# شريط التقدم، إنجاز الأب أوتوماتيك، ورجوع المهمة المتكررة من غير نسخة مكررة. وبيأكد إن إذن
# المايك مش موجود في الحزمة.
set -uo pipefail

# Drives a booted emulator: installs the release APK, lets the app push the widget data,
# adds the widget to the home screen and screenshots it. Fails loudly with the visible text dumped.
set -uo pipefail

PKG="com.app.omnilifecenter"
OUT="${OUT_DIR:-/tmp/emulator-shots}"
APK="${APK_PATH:-android/app/build/outputs/apk/release/app-release.apk}"
mkdir -p "$OUT"

shot() { adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; echo "shot: $1"; }

dump_texts() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  python3 /tmp/dump_texts.py
}

# Taps the centre of the first node whose text or content-desc contains the label.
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

logcat_dump() {
  adb logcat -d -t 800 > "$OUT/logcat.txt" 2>/dev/null || true
  echo "== logcat errors =="
  grep -aE "FATAL EXCEPTION|AndroidRuntime|ReactNativeJS.*[Ee]rror|ANR in" "$OUT/logcat.txt" 2>/dev/null | tail -25 || true
}

# A slow emulator throws "Pixel Launcher isn't responding" over the app; clear it and come back.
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

refresh_dump() {
  rm -f /tmp/ui.xml
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1 || true
  [ -s /tmp/ui.xml ] || sleep 1
}

tour_visible() {
  refresh_dump
  if [ ! -s /tmp/ui.xml ]; then echo "unknown"; return; fi
  if grep -q "جولة تعريفية" /tmp/ui.xml || grep -qi "onboarding" /tmp/ui.xml; then echo "yes"; else echo "no"; fi
}

# The welcome tour blocks the tabs until it is dismissed; walk it out and confirm with a fresh dump.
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

# System ANR / crash dialogs steal the foreground from the app; clear them.
# A launcher ANR is closed outright (the launcher just restarts) — tapping Wait leaves it looping.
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

# Taps a label, scrolling the current screen down until it shows up.
tap_text_scroll() {
  local label="$1"
  local tries="${2:-4}"
  local i=0
  while [ "$i" -lt "$tries" ]; do
    # uiautomator dump fails while the list is still settling, which leaves a stale ui.xml and makes
    # a visible button look missing. Retry the dump a couple of times before scrolling on.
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

# Bring the app back if a launcher dialog or another window took over.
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

# Types into the nth text field of the current screen, scrolling if it is below the fold.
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
  # Drop the keyboard again so the next field is not hidden behind it.
  adb shell input keyevent 4 >/dev/null 2>&1 || true
  sleep 1
  return 0
}

# After sign-up the app asks for the religion, then walks any remaining first-run screens.
pass_first_run_gates() {
  local i=0
  while [ "$i" -lt 10 ]; do
    refresh_dump
    if [ -s /tmp/ui.xml ] && grep -q "العبادة\|الفلوس" /tmp/ui.xml; then echo "tabs reached"; return 0; fi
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
      # A dump taken mid-animation looks empty of gates; give the app another moment before giving up.
      echo "no known gate left"
      sleep 4
      refresh_dump
      if [ -s /tmp/ui.xml ] && grep -q "العبادة\|الفلوس" /tmp/ui.xml; then echo "tabs reached late"; return 0; fi
    fi
    sleep 3
    i=$((i + 1))
  done
  return 1
}

# The tabs only open behind an account, so the run signs a throwaway one up first.
sign_up_test_account() {
  local stamp
  stamp=$(date +%s)
  TEST_EMAIL="test_widget_verify${stamp}@omnilife.test"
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
  fill_edit 0 "test_widget_verify"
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
print("VISIBLE:", " | ".join(dict.fromkeys(seen))[:1500])
PYEOF

hide_keyboard() {
  if adb shell dumpsys input_method 2>/dev/null | grep -q "mInputShown=true"; then
    adb shell input keyevent 4 >/dev/null 2>&1 || true
    sleep 1
  fi
}
ADBKB="com.android.adbkeyboard/.AdbIME"
DEFAULT_IME="$(adb shell settings get secure default_input_method 2>/dev/null | tr -d '\r')"
setup_unicode_ime() {
  if ! adb shell pm list packages 2>/dev/null | grep -q com.android.adbkeyboard; then
    curl -sL -o /tmp/adbkb.apk https://github.com/senzhk/ADBKeyBoard/raw/master/ADBKeyboard.apk || return 1
    adb install -r /tmp/adbkb.apk 2>&1 | tail -2
    sleep 4
  fi
  # اللوحة بتظهر في ime list بعد لحظة من التثبيت، فبنحاول كذا مرة قبل ما نستسلم.
  local t=0
  while [ "$t" -lt 5 ]; do
    if adb shell ime list -s 2>/dev/null | grep -q com.android.adbkeyboard; then break; fi
    sleep 3
    t=$((t + 1))
  done
  echo "IMES: $(adb shell ime list -s 2>/dev/null | tr -d '\r' | tr '\n' ' ')"
  adb shell ime enable "$ADBKB" 2>&1 | tail -1
  adb shell ime set "$ADBKB" 2>&1 | tail -1
  # لو ime set فشل، بنحط اللوحة كافتراضي على مستوى النظام.
  if [ "$(adb shell settings get secure default_input_method 2>/dev/null | tr -d '\r')" != "$ADBKB" ]; then
    adb shell settings put secure default_input_method "$ADBKB" >/dev/null 2>&1 || true
  fi
  echo "DEFAULT_IME_NOW: $(adb shell settings get secure default_input_method 2>/dev/null | tr -d '\r')"
  [ "$(adb shell settings get secure default_input_method 2>/dev/null | tr -d '\r')" = "$ADBKB" ]
}
unicode_on() {
  adb shell ime set "$ADBKB" >/dev/null 2>&1 || true
  adb shell settings put secure default_input_method "$ADBKB" >/dev/null 2>&1 || true
  sleep 2
}
unicode_off() {
  [ -n "$DEFAULT_IME" ] && adb shell settings put secure default_input_method "$DEFAULT_IME" >/dev/null 2>&1 || true
  [ -n "$DEFAULT_IME" ] && adb shell ime set "$DEFAULT_IME" >/dev/null 2>&1 || true
  sleep 1
}

# يكتب نص عربي في الحقل رقم index.
fill_arabic() {
  local index="$1"
  local text="$2"
  local point=""
  local tries=0
  # لوحة الـUnicode لازم تبقى شغالة *قبل* ما الحقل يتحدد، وإلا الاتصال بالحقل بيروح مع تبديل اللوحة.
  unicode_on
  while [ "$tries" -lt 2 ]; do
    timeout 25 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
    point=$(python3 /tmp/tap_edit.py "$index" 2>/dev/null)
    if [ -z "$point" ]; then echo "field $index not found"; unicode_off; return 1; fi
    adb shell input tap $point
    sleep 2
    local b64
    b64=$(printf '%s' "$text" | base64 -w0)
    echo "broadcast: $(adb shell am broadcast -a ADB_INPUT_B64 --es msg "$b64" 2>&1 | tail -1)"
    sleep 2
    refresh_dump
    if [ -s /tmp/ui.xml ] && grep -q "$text" /tmp/ui.xml; then
      echo "typed arabic ok: $text"
      unicode_off
      hide_keyboard
      sleep 1
      return 0
    fi
    echo "arabic text did not land (try $((tries + 1)))"
    tries=$((tries + 1))
  done
  unicode_off
  hide_keyboard
  sleep 1
  return 1
}

cat > /tmp/find_text_last.py <<'PYEOF'
import re, sys
label = sys.argv[1]
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(0)
hits = []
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
    hits.append((0 if clickable else 1, y1, (x1 + x2) // 2, (y1 + y2) // 2))
hits.sort()
if hits:
    print(f"{hits[-1][2]} {hits[-1][3]}")
PYEOF

echo "== boot =="
adb wait-for-device
adb shell settings put global window_animation_scale 0 || true
adb shell settings put global transition_animation_scale 0 || true
adb shell settings put global animator_duration_scale 0 || true
# Stop the system ANR dialogs (Pixel Launcher on a slow runner) from stealing the app.
adb shell settings put global hide_error_dialogs 1 || true
adb emu geo fix 31.2357 30.0444 || true

echo "== install =="
adb install -r "$APK" || exit 1
for perm in android.permission.ACCESS_FINE_LOCATION android.permission.ACCESS_COARSE_LOCATION android.permission.POST_NOTIFICATIONS; do
  adb shell pm grant "$PKG" "$perm" >/dev/null 2>&1 || true
done

# The emulator boots in UTC, so the widget clock and the Cairo prayer times would sit two hours
# apart and the screenshot would read as a bug that isn't one. Put the device in the same zone as
# the city it shows.
echo "== device timezone =="
adb root >/dev/null 2>&1 || true
sleep 3
adb shell setprop persist.sys.timezone Africa/Cairo >/dev/null 2>&1 || true
sleep 1
adb shell date >/dev/null 2>&1

echo "== launch =="
adb shell am start -n "$PKG/.MainActivity" || exit 1
sleep 30
recover_app
shot 01-launch
dismiss_onboarding || true
recover_app
shot 01a-after-onboarding
dump_texts
sign_up_test_account || { echo "sign-up did not complete"; shot 01b-signup-failed; logcat_dump; exit 1; }
sleep 4
shot 01c-after-signup
pass_first_run_gates || { echo "first-run gates did not clear"; dump_texts; shot 01d-gates-stuck; logcat_dump; exit 1; }
sleep 2
shot 01e-ready

echo "== unicode keyboard =="
setup_unicode_ime || echo "arabic keyboard setup failed; continuing anyway"

scroll_top() {
  local k=0
  while [ "$k" -lt 3 ]; do
    adb shell input swipe 360 600 360 1250 200 >/dev/null 2>&1 || true
    sleep 1
    k=$((k + 1))
  done
}

# المهام مش تاب في الشريط تحت؛ بتتفتح من كارت «مهام اليوم» في الرئيسية بزر «عرض الكل».
open_tasks() {
  scroll_top
  if tap_text "عرض الكل"; then sleep 4; return 0; fi
  if tap_text_scroll "عرض الكل" 3; then sleep 4; return 0; fi
  return 1
}

cat > /tmp/find_check_last.py <<'PYEOF'
import re, sys
label = sys.argv[1]
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(0)
nodes = []
for node in re.findall(r"<node[^>]*>", xml):
    text = re.search(r'text="([^"]*)"', node)
    desc = re.search(r'content-desc="([^"]*)"', node)
    value = (text.group(1) if text else "") + "|" + (desc.group(1) if desc else "")
    if label not in value:
        continue
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not b:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    # علامة الصح مربع صغير (18dp)؛ جسم الكارت عريض، فبعرض العنصر بنفرّق بينهم.
    if x2 - x1 <= 0 or y2 - y1 <= 0 or (x2 - x1) > 220:
        continue
    if 'clickable="true"' not in node:
        continue
    nodes.append((y2, x1, True, (x1 + x2) // 2, (y1 + y2) // 2))
if not nodes:
    sys.exit(0)
lowest = max(n[0] for n in nodes)
group = [n for n in nodes if n[0] >= lowest - 140]
cands = [n for n in group if n[2]] or group
cands.sort(key=lambda n: n[1])
print(f"{cands[0][3]} {cands[0][4]}")
PYEOF

echo "== tasks screen =="
recover_app
if ! open_tasks; then
  echo "tasks entry missing"
  dump_texts
  shot 40-no-tasks-entry
  logcat_dump
  exit 1
fi
sleep 2
shot 40-tasks-screen
dump_texts

echo "== parent task =="
scroll_top
if ! tap_text "أضف مهمة"; then
  echo "add-task button missing"
  dump_texts
  shot 41-no-add
  exit 1
fi
sleep 4
fill_arabic 0 "تجهيز عرض المشروع" || echo "parent title typing failed"
sleep 1
tap_text "إضافة المهمة" || tap_text_scroll "إضافة المهمة" 2 || { echo "save missing"; dump_texts; shot 41b-no-save; }
sleep 5
shot 41-parent-created
dump_texts

add_subtask() {
  local title="$1"; local name="$2"
  if ! tap_text_scroll "أضف مهمة فرعية" 3; then
    echo "add-subtask button missing for $name"
    dump_texts
    shot "42-missing-$name"
    return 1
  fi
  sleep 4
  fill_arabic 0 "$title" || echo "subtask title typing failed for $name"
  sleep 1
  tap_text "إضافة المهمة" || tap_text_scroll "إضافة المهمة" 2 || echo "subtask save missing"
  sleep 4
  shot "42-subtask-$name"
  return 0
}

echo "== subtasks =="
add_subtask "جمع أرقام الميزانية" one
add_subtask "تجهيز الشرائح" two
add_subtask "مراجعة مع الفريق" three
sleep 2
shot 43-subtasks-all
dump_texts

echo "== progress =="
tap_text "جمع أرقام الميزانية" || echo "first subtask not tappable"
sleep 3
shot 44-progress-one
tap_text "تجهيز الشرائح" || echo "second subtask not tappable"
sleep 3
shot 45-progress-two
tap_text "مراجعة مع الفريق" || echo "third subtask not tappable"
sleep 5
shot 46-parent-auto-done
dump_texts

echo "== recurring task =="
scroll_top
tap_text "أضف مهمة" || tap_text_scroll "أضف مهمة" 2 || echo "add-task missing (recurring)"
sleep 4
fill_arabic 0 "مراجعة أسبوعية للخطة" || echo "recurring title typing failed"
sleep 1
tap_text "تخصيص أكثر عند الحاجة" || tap_text_scroll "تخصيص أكثر عند الحاجة" 2 || echo "advanced toggle missing"
sleep 5
tap_text_scroll "كل يوم" 4 || echo "daily repeat missing"
sleep 2
shot 46b-recurring-daily
tap_text_scroll "إضافة المهمة" 5 || { echo "recurring save missing"; dump_texts; shot 47b-recurring-no-save; }
sleep 5
shot 47-recurring-created
dump_texts

tap_text "مراجعة أسبوعية للخطة" || echo "recurring card not tappable"
sleep 5

adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
# فلتر «المكتملة» بيجيب الأصلية المعلّمة لوحدها، فبنشوفها من غير ما ندور في القايمة.
tap_text "المكتملة" || echo "done filter missing"
sleep 4
shot 48-recurring-done-next
dump_texts
# المهمة الأصلية تحت كارت الأب في فلتر «المكتملة»، فبننزل شوية قبل ما ندوّر عليها.
adb shell input swipe 360 1900 360 1100 300 >/dev/null 2>&1 || true
sleep 2
adb shell input swipe 360 1900 360 1100 300 >/dev/null 2>&1 || true
sleep 2
shot 48b-recurring-done-card
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
python3 /tmp/find_text_last.py "مراجعة أسبوعية للخطة" > /tmp/lastpoint.txt 2>/dev/null
LAST=$(cat /tmp/lastpoint.txt)
if [ -n "$LAST" ]; then
  # الكارت نفسه بيتعلّم بالضغط المطول، فمش محتاجين نوصّل لعلامة الصح الصغيرة.
  echo "long-pressing the original at $LAST"
  set -- $LAST
  adb shell input swipe "$1" "$2" "$1" "$2" 900 >/dev/null 2>&1 || true
  sleep 5
else
  echo "could not find the original recurring card to reopen"
fi
# نرجّع الفلتر على «الكل»: المفروض يبقى كارت واحد للمهمة المتكررة، مش اتنين.
tap_text "الكل" || echo "all filter missing"
sleep 4
shot 49-recurring-reopened
dump_texts

echo "== microphone =="
# لو أي مودال فضل مفتوح بنقفله بضغطة رجوع واحدة بس، وبعدها بنرجّع التطبيق لو خرج للاينشر.
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1 || true
if grep -q "أضف مهمة بسرعة" /tmp/ui.xml 2>/dev/null; then
  adb shell input keyevent 4 >/dev/null 2>&1 || true
  sleep 3
fi
ensure_app_foreground
sleep 3
adb shell dumpsys package "$PKG" 2>/dev/null | grep -i "RECORD_AUDIO" || echo "RECORD_AUDIO: absent from the installed package"
tap_text "اليوم" >/dev/null 2>&1 || tap_text "النهاردة" >/dev/null 2>&1 || true
sleep 5
shot 50-home-no-mic
dump_texts
open_tasks >/dev/null 2>&1 || true
sleep 3
shot 51-tasks-no-mic
dump_texts
logcat_dump

echo "== done =="
ls -la "$OUT"
