#!/usr/bin/env bash
# Screenshots the content screens (settings, help, FAQ, privacy, how to) from a real build so every
# text change can be shown before and after.
set -uo pipefail

PKG="com.app.omnilifecenter"
OUT="${OUT_DIR:-/tmp/emulator-shots}"
APK="${APK_PATH:-android/app/build/outputs/apk/release/app-release.apk}"
mkdir -p "$OUT"

shot() { adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; echo "shot: $1"; }

dump_texts() {
  timeout 25 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  python3 /tmp/dump_texts.py
}

# Taps the centre of the first node whose text or content-desc contains the label.
tap_text() {
  local label="$1"
  timeout 25 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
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
  timeout 25 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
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
    adb shell input swipe 540 1500 540 500 400 >/dev/null 2>&1 || true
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

# نفس الفكرة بس بيختار أطول حقل (مربع النص الكبير) بدل أول حقل.
cat > /tmp/tap_tall_edit.py <<'PYEOF'
import re, sys
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(1)
best = None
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
    area = (x2 - x1) * (y2 - y1)
    if best is None or area > best[0]:
        best = (area, (x1 + x2) // 2, (y1 + y2) // 2)
if best is None:
    sys.exit(1)
print(f"{best[1]} {best[2]}")
PYEOF

# بيكتب في أطول حقل في الشاشة (مربع نص «كلّمنا» مثلًا).
type_into_tall() {
  local text="$1"
  local point=""
  timeout 25 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  point=$(python3 /tmp/tap_tall_edit.py 2>/dev/null)
  if [ -z "$point" ]; then echo "no tall field"; return 1; fi
  adb shell input tap $point
  sleep 1
  unicode_on
  adb shell am broadcast -a ADB_INPUT_TEXT --es msg "$text" >/dev/null 2>&1 || adb shell input text "$text"
  sleep 1
  unicode_off
  adb shell input keyevent 4 >/dev/null 2>&1 || true
  sleep 1
  return 0
}

# Types into the nth text field of the current screen, scrolling if it is below the fold.
fill_edit() {
  local index="$1"
  local text="$2"
  local point=""
  local tries=0
  while [ -z "$point" ] && [ "$tries" -lt 4 ]; do
    timeout 25 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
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
    elif grep -q "NO THANKS\|OK" /tmp/ui.xml; then
      # أول تشغيل على صورة أندرويد قديمة بيسأل عن خدمة الموقع؛ بنرفضها عشان نكمل.
      echo "system location prompt"
      # «الرجوع» بيقفل التطبيق نفسه، فبنضغط «NO THANKS» بس. لو ظهر تاني بنضغطه تاني.
      tap_text "NO THANKS" || tap_text "OK" || true
      sleep 1
      tap_text "NO THANKS" || tap_text "OK" || true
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

echo "== boot =="
adb wait-for-device
adb shell settings put global window_animation_scale 0 || true
adb shell settings put global transition_animation_scale 0 || true
adb shell settings put global animator_duration_scale 0 || true
# Stop the system ANR dialogs (Pixel Launcher on a slow runner) from stealing the app.
adb shell settings put global hide_error_dialogs 1 || true
adb emu geo fix 31.2357 30.0444 || true
# صورة أندرويد القديمة بتطلع سؤال «تشغيل خدمة الموقع؟» فوق التطبيق كل مرة. بنفعّل الموقع من
# إعدادات النظام قبل ما نفتح التطبيق، فالسؤال مايظهرش أصلًا.
# ملاحظة: إيقاف خدمات جوجل على صورة أندرويد 7 بيقفل التطبيق، فبنعالج سؤال الموقع
# بالضغط على «NO THANKS» في كل مرة بيظهر، مش بإيقاف الخدمة.
adb shell settings put secure location_mode 3 >/dev/null 2>&1 || true
adb shell settings put secure location_providers_allowed +gps,+network >/dev/null 2>&1 || true
adb shell cmd location set-location-enabled true >/dev/null 2>&1 || true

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
# إنشاء الحساب بيروح للسيرفر، ولو الشبكة اتأخرت الزرار بيفضل «جار إنشاء الحساب…» للأبد.
# فبنستنى شوية، ولو لسه واقف بنرجع وندخل بنفس البيانات (الحساب غالبًا اتcreate على السيرفر).
sleep 25
shot 01c-after-signup
if ! pass_first_run_gates; then
  echo "gates did not clear after sign-up; trying a sign-in with the same account"
  login_if_needed || true
  if ! pass_first_run_gates; then
    echo "first-run gates did not clear"; dump_texts; shot 01d-gates-stuck; logcat_dump; exit 1
  fi
fi
sleep 2
shot 01e-ready

# Exact-text tapper: chip labels like "3" must not match a longer string somewhere else.
cat > /tmp/find_exact.py <<'PYEOF'
import re, sys
label = sys.argv[1]
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(1)
for node in re.findall(r"<node[^>]*>", xml):
    text = re.search(r'text="([^"]*)"', node)
    if not text or text.group(1).strip() != label:
        continue
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    if x2 - x1 <= 0 or y2 - y1 <= 0:
        continue
    print(f"{(x1 + x2) // 2} {(y1 + y2) // 2}")
    sys.exit(0)
sys.exit(1)
PYEOF

tap_exact() {
  local label="$1"
  timeout 25 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  local point
  point=$(python3 /tmp/find_exact.py "$label" 2>/dev/null)
  if [ -z "$point" ]; then
    return 1
  fi
  echo "tap exact '$label' at $point"
  adb shell input tap $point
  sleep 2
  return 0
}

# يجيب التطبيق لقدام، ولو الجلسة راحت بعد إعادة التشغيل بيدخل بنفس الحساب التجريبي.
login_if_needed() {
  refresh_dump
  if [ -s /tmp/ui.xml ] && grep -q "العبادة\|الفلوس" /tmp/ui.xml; then return 0; fi
  if [ -s /tmp/ui.xml ] && grep -q "تسجيل الدخول\|إنشاء حساب جديد" /tmp/ui.xml; then
    echo "sign-in gate; logging in as $TEST_EMAIL"
    tap_text "لدي حساب — تسجيل الدخول" >/dev/null 2>&1 || tap_text "تسجيل الدخول" >/dev/null 2>&1 || true
    sleep 3
    fill_edit 0 "$TEST_EMAIL"
    fill_edit 1 "123456"
    sleep 1
    tap_text_scroll "تسجيل الدخول" 4 || echo "MISSING: login submit"
    sleep 10
  fi
  pass_first_run_gates || true
  refresh_dump
}

# بيوقف التطبيق ويشغله تاني عشان يقرا حالة الأذونات من جديد.
restart_app() {
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 2
  adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
  sleep 12
  ensure_app_foreground
  login_if_needed
}

open_health_tab() {
  recover_app
  wait_for "الصحة" 10 || { echo "health tab missing"; dump_texts; return 1; }
  sleep 3
  ensure_app_foreground
  return 0
}


# ---------------------------------------------------------------------------
# جولة اللقطات النهائية: كل تاب + كل الشاشات الجديدة.
#
# الكتابة بالعربي على الإيموليتور مستحيلة بـ`adb shell input text` (بيحقن ASCII بس)،
# و«الإضافة السريعة» كل قيمتها إنها تفهم الكلام المصري. عشان كده بنثبّت لوحة مفاتيح
# صغيرة (ADBKeyboard) بتقبل نص Unicode عن طريق broadcast، ونرجّع اللوحة الأصلية بعدها.
# ---------------------------------------------------------------------------
ADBKB="com.android.adbkeyboard/.AdbIME"
DEFAULT_IME="$(adb shell settings get secure default_input_method 2>/dev/null | tr -d '\r')"
setup_unicode_ime() {
  if adb shell pm list packages 2>/dev/null | grep -q com.android.adbkeyboard; then return 0; fi
  curl -sL -o /tmp/adbkb.apk https://github.com/senzhk/ADBKeyBoard/raw/master/ADBKeyboard.apk || return 1
  adb install -r /tmp/adbkb.apk >/dev/null 2>&1 || return 1
  adb shell ime enable "$ADBKB" >/dev/null 2>&1 || true
  return 0
}
unicode_on() { adb shell ime set "$ADBKB" >/dev/null 2>&1 || true; sleep 1; }
unicode_off() { [ -n "$DEFAULT_IME" ] && adb shell ime set "$DEFAULT_IME" >/dev/null 2>&1 || true; sleep 1; }

# يكتب نص عربي/إنجليزي في الحقل رقم index.
type_into() {
  local index="$1"
  local text="$2"
  local point=""
  timeout 25 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  point=$(python3 /tmp/tap_edit.py "$index" 2>/dev/null)
  if [ -z "$point" ]; then echo "field $index not found"; return 1; fi
  adb shell input tap $point
  sleep 1
  unicode_on
  adb shell am broadcast -a ADB_INPUT_TEXT --es msg "$text" >/dev/null 2>&1 || adb shell input text "$text"
  sleep 1
  unicode_off
  # الكيبورد بيغطي نص الشاشة، فبنقفله قبل اللقطة (back بيقفل الكيبورد بس وهو مفتوح).
  adb shell input keyevent 4 >/dev/null 2>&1 || true
  sleep 1
  return 0
}

back_arrow() {
  if ! tap_text "رجوع"; then
    adb shell input keyevent 4 >/dev/null 2>&1 || true
  fi
  sleep 2
}

setup_unicode_ime || echo "unicode IME unavailable; Arabic typing will be skipped"
echo "default ime: $DEFAULT_IME"

echo "== 600 اليوم =="
recover_app
shot 600-today
dump_texts

echo "== 603 الإضافة السريعة بالكلام =="
# الحقل مش بيتلقط بالاسم (الـplaceholder مش بيظهر في uiautomator)، فبنروح عليه كأول EditText.
recover_app
if type_into 0 "صرفت ٤٥ جنيه على الغدا"; then
  sleep 2
  adb shell input keyevent 66 >/dev/null 2>&1 || true
  sleep 3
  recover_app
  shot 603-quickadd-expense
  dump_texts
  # بنحفظ المصروف عشان البحث بعدها يلاقي حاجة حقيقية.
  if tap_text_scroll "حفظ المصروف" 6; then
    sleep 3
    recover_app
    shot 604-expense-saved
    dump_texts
  else
    echo "MISSING: save expense"
  fi
else
  echo "MISSING: quick add field"
  shot 603-quickadd-missing
fi

echo "== 601 البحث الموحّد =="
recover_app
if tap_text "البحث في كل شيء"; then
  sleep 3
  recover_app
  shot 601-search-empty
  # «الغدا» هو اللي اتسجّل من الإضافة السريعة، فالبحث لازم يلاقيه في الفلوس.
  if type_into 0 "الغدا"; then
    sleep 2
    recover_app
    shot 602-search-results
    dump_texts
  fi
  back_arrow
else
  echo "MISSING: search icon"
  shot 601-search-missing
fi

echo "== 610 العبادة =="
recover_app
if wait_for "العبادة" 8; then sleep 3; recover_app; shot 610-prayer; dump_texts; fi

echo "== 620 المشاريع =="
recover_app
if wait_for "المشاريع" 8; then sleep 3; recover_app; shot 620-projects; dump_texts; fi

echo "== 630 الفلوس =="
recover_app
if wait_for "الفلوس" 8; then sleep 3; recover_app; shot 630-money; dump_texts; fi

echo "== 640 الصحة =="
if open_health_tab; then
  shot 640-health
  dump_texts
  adb shell input swipe 540 1450 540 550 300 >/dev/null 2>&1 || true
  sleep 2
  shot 641-health-scrolled
  # «مش عارف توصّل ساعتك؟» بتفتح شاشة الخطوات.
  if tap_text_scroll "مش عارف توصّل ساعتك" 10; then
    sleep 3
    recover_app
    shot 642-connect-watch
    dump_texts
    adb shell input swipe 540 1450 540 550 300 >/dev/null 2>&1 || true
    sleep 2
    shot 643-connect-watch-scrolled
    back_arrow
  else
    echo "MISSING: connect-watch link"
  fi
fi

echo "== 650 أنا =="
recover_app
if wait_for "أنا" 8; then sleep 2; shot 650-me; dump_texts; fi

echo "== 651 الإعدادات =="
if wait_for "الإعدادات" 8; then
  sleep 3
  recover_app
  shot 651-settings-top
  dump_texts
  adb shell input swipe 360 1250 360 550 300 >/dev/null 2>&1 || true
  sleep 2
  shot 652-settings-mid
  adb shell input swipe 360 1250 360 550 300 >/dev/null 2>&1 || true
  sleep 2
  shot 653-settings-lower
  # «بياناتي» (تصدير + حذف الحساب) آخر قسم في الإعدادات.
  local_i=0
  while [ "$local_i" -lt 10 ]; do
    refresh_dump
    if [ -s /tmp/ui.xml ] && grep -q "بياناتي" /tmp/ui.xml; then break; fi
    adb shell input swipe 540 1450 540 550 250 >/dev/null 2>&1 || true
    sleep 1
    local_i=$((local_i + 1))
  done
  # عنوان «بياناتي» بيبان في آخر الشاشة والكارت تحته، فبننزل شوية عشان الكارت يبان كامل.
  adb shell input swipe 540 1450 540 900 250 >/dev/null 2>&1 || true
  sleep 2
  shot 654-settings-data
  dump_texts
  # زرار «حذف حسابي» تحت في الكارت، ولو مش ظاهر بننزل شوية لحد ما يبان.
  found_delete="no"
  tries_delete=0
  while [ "$tries_delete" -lt 6 ]; do
    if tap_text "حذف حسابي"; then found_delete="yes"; break; fi
    adb shell input swipe 540 1450 540 900 250 >/dev/null 2>&1 || true
    sleep 1
    tries_delete=$((tries_delete + 1))
  done
  if [ "$found_delete" = "yes" ]; then
    sleep 2
    recover_app
    shot 655-delete-confirm
    dump_texts
    tap_text "إلغاء" >/dev/null 2>&1 || true
    sleep 1
  else
    echo "MISSING: delete account row"
  fi
fi

echo "== 660 معلومات ومساعدة =="
recover_app
if tap_text_scroll "الأسئلة الشائعة" 12; then
  sleep 3
  recover_app
  shot 660-faq
  dump_texts
  if tap_text "إيه الجديد"; then sleep 3; shot 661-changelog; dump_texts; fi
  if tap_text "سياسة الخصوصية"; then sleep 3; shot 662-privacy; dump_texts; fi
  if tap_text "كيفية استخدام التطبيق"; then sleep 3; shot 663-howto; dump_texts; fi
else
  echo "MISSING: faq link"
fi

echo "== 670 كلّمنا =="
recover_app
# الزرار في آخر صفحة الأسئلة، فبنرجع لتاب الأسئلة الأول لو إحنا على تاب تاني.
tap_text "الأسئلة الشائعة" >/dev/null 2>&1 || true
sleep 2
if tap_text "مالقيتش إجابتك" || tap_text_scroll "كلّمنا" 14; then
  sleep 3
  recover_app
  shot 670-contact-empty
  dump_texts
  if type_into_tall "جرّبت أضيف دوا مرتين في نفس اليوم وماحصلش تنبيه."; then
    sleep 2
    adb shell input swipe 540 1500 540 800 300 >/dev/null 2>&1 || true
    sleep 2
    shot 671-contact-filled
    dump_texts
  fi
else
  echo "MISSING: contact button"
  shot 670-contact-missing
  dump_texts
fi

echo "== 680 ويدجت الصلاة =="
# مسار مباشر لشاشة الويدجت: أوطى بكتير من الدوس عبر تاب العبادة على إيموليتور بطيء.
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -n "$PKG/.MainActivity" --es omni-route widgetSettings >/dev/null 2>&1 || true
sleep 14
recover_app
if wait_for "معاينة حقيقية" 8 || tap_text_scroll "شكل ودجت الشاشة الرئيسية" 4; then
  sleep 4
  recover_app
  shot 680-widget-settings
  dump_texts
  # «إضافة الويدجت للشاشة» بيرمي طلب التثبيت على اللانشر، وبعدها بنروح للشاشة الرئيسية ونشوفه.
  if tap_text "إضافة الويدجت للشاشة"; then
    sleep 4
    if tap_text "إضافة" || tap_text "Add"; then sleep 4; fi
    adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
    sleep 6
    shot 681-widget-home
    # مفيش dump هنا: عدّاد الويدجت بيتحرك كل ثانية، وأداة الـdump بتستنى واجهة ساكنة فبتعلّق.
  fi
else
  echo "MISSING: widget settings"
  shot 680-widget-missing
  dump_texts
fi
echo "widget hosts: $(adb shell dumpsys appwidget 2>/dev/null | grep -c 'provider=ComponentInfo{com.app.omnilifecenter' || true)"

adb logcat -b crash -d > "$OUT/crash-buffer.txt" 2>/dev/null || true
echo "== crash buffer =="
tail -40 "$OUT/crash-buffer.txt"
adb shell pidof "$PKG" > "$OUT/pid.txt" 2>/dev/null || true
echo "pid: $(cat "$OUT/pid.txt" 2>/dev/null)"
adb shell getprop ro.build.version.sdk > "$OUT/sdk.txt" 2>/dev/null || true
echo "sdk: $(cat "$OUT/sdk.txt" 2>/dev/null)"
logcat_dump
echo "== done =="
ls -la "$OUT"
