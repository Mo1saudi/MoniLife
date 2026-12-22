#!/usr/bin/env bash
# Batch: أذان أوفلاين — الصوت المضمّن بيشتغل من غير نت، وبعد التنزيل الصوت المختار بيفضل شغّال بعد قفل وفتح التطبيق.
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
  hide_keyboard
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
  hide_keyboard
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
# الحساب التجريبي بيتعمل من بره التطبيق: زرار «إنشاء الحساب» جوه التطبيق بيعلّق على
# الإيموليتور (السيرفر نفسه بيرد في ثانيتين). فبنعمل الحساب بـ curl على نفس الـAPI وبعدها
# بندخل بيه من شاشة تسجيل الدخول — نفس الحساب ونفس المسار اللي المستخدم بيمشي فيه.
echo "== test account =="
API_BASE="https://omni-life-api.vercel.app"
TEST_EMAIL="test_shots_$(date +%s)@omnilife.test"
curl -s -m 90 -X POST "$API_BASE/api/trpc/manualAuth.register?batch=1" \
  -H "Content-Type: application/json" \
  -d "{\"0\":{\"json\":{\"fullName\":\"محمد\",\"age\":31,\"email\":\"$TEST_EMAIL\",\"phone\":\"01000000000\",\"pin\":\"123456\",\"passwordConfirmation\":\"123456\"}}}" \
  -o /tmp/reg.json -w "register http=%{http_code}\n" || true
if grep -q manualSessionToken /tmp/reg.json 2>/dev/null; then
  echo "account created: $TEST_EMAIL"
else
  echo "register failed:"; head -c 400 /tmp/reg.json 2>/dev/null; echo
  shot 01b-signup-failed; logcat_dump; exit 1
fi

echo "== sign in =="
tap_text "لدي حساب — تسجيل الدخول" || tap_text "تسجيل الدخول" || { echo "login entry missing"; dump_texts; shot 01b-login-missing; exit 1; }
sleep 3
fill_edit 0 "$TEST_EMAIL"
fill_edit 1 "123456"
sleep 1
tap_text_scroll "تسجيل الدخول" 4 || { echo "login submit missing"; dump_texts; }
sleep 15
shot 01c-after-signin
if ! pass_first_run_gates; then
  echo "gates did not clear after sign-in; retrying once"
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 3
  adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
  sleep 18
  recover_app
  login_if_needed || true
  if ! pass_first_run_gates; then
    echo "first-run gates did not clear"; dump_texts; shot 01d-gates-stuck; logcat_dump; exit 1
  fi
fi
sleep 2
shot 01e-ready
# ---------------------------------------------------------------------------
# لقطات «بياناتي»: صندوق النسخة الاحتياطية + زرار النسخة الآن + تقرير PDF.

# ---------------------------------------------------------------------------
# جولة الأدوات الجديدة في 1.0.117: كل شاشة جديدة بلقطة.
# ---------------------------------------------------------------------------
# بيفضل ينزّل شوية صغيرة لحد ما الكلام المطلوب يبان، وبعدها يوقف — عشان اللقطة تبقى على المكان الصح.
scroll_until() {
  local label="$1"
  local tries="${2:-10}"
  local i=0
  while [ "$i" -lt "$tries" ]; do
    refresh_dump
    if [ -s /tmp/ui.xml ] && grep -q "$label" /tmp/ui.xml; then
      echo "visible: $label"
      return 0
    fi
    adb shell input swipe 540 1400 540 1000 300 >/dev/null 2>&1 || true
    sleep 1
    i=$((i + 1))
  done
  echo "NOT VISIBLE: $label"
  return 1
}

# يقفل الكيبورد بس لما يكون ظاهر فعلاً. زرار ESC/الرجوع بيقفل الشاشة نفسها لو الكيبورد مش ظاهر،
# فبنبص على حالة الـIME الأول.
hide_keyboard() {
  if adb shell dumpsys input_method 2>/dev/null | grep -q "mInputShown=true"; then
    adb shell input keyevent 4 >/dev/null 2>&1 || true
    sleep 1
  fi
}

# يرجّع القايمة لأولها قبل ما ندوّر على بند في الشريط اللي فوق.
scroll_top() {
  local i=0
  while [ "$i" -lt 4 ]; do
    adb shell input swipe 540 500 540 1500 180 >/dev/null 2>&1 || true
    sleep 1
    i=$((i + 1))
  done
}

close_tool() {
  tap_label "إغلاق" 3 >/dev/null 2>&1 || true
  sleep 2
}

# نفس tap_text بس بيعيد الـdump كذا مرة: الـdump بيفشل وقت الأنيميشن، وساعتها الزر بيبان
# موجود في اللوج ومش بيتضغط أصلًا.
tap_label() {
  local label="$1"
  local tries="${2:-5}"
  local i=0
  while [ "$i" -lt "$tries" ]; do
    refresh_dump
    local point
    point=$(python3 /tmp/find_text.py "$label" 2>/dev/null)
    if [ -n "$point" ]; then
      echo "tap '$label' at $point"
      adb shell input tap $point
      sleep 2
      return 0
    fi
    sleep 1
    i=$((i + 1))
  done
  echo "NOT TAPPED: $label"
  return 1
}

# بيصوّر ويتأكد إن اللي المفروض يبان لسه في الشاشة بعد التصوير — اللقطة على إيموليتور بطيء
# ممكن تطلع فريم قديم حتى لو الـdump سليم.
shot_verified() {
  local name="$1"
  local label="$2"
  local i=0
  while [ "$i" -lt 3 ]; do
    sleep 2
    adb exec-out screencap -p > "$OUT/$name.png" 2>/dev/null
    refresh_dump
    if [ -s /tmp/ui.xml ] && grep -q "$label" /tmp/ui.xml; then
      echo "shot ok: $name ($label)"
      return 0
    fi
    echo "shot retry: $name ($label not on screen)"
    sleep 2
    i=$((i + 1))
  done
  echo "SHOT UNVERIFIED: $name"
  return 1
}



scroll_until() {
  local label="$1"
  local tries="${2:-10}"
  local i=0
  while [ "$i" -lt "$tries" ]; do
    refresh_dump
    if [ -s /tmp/ui.xml ] && grep -q "$label" /tmp/ui.xml; then
      echo "visible: $label"
      return 0
    fi
    adb shell input swipe 540 1400 540 1000 300 >/dev/null 2>&1 || true
    sleep 1
    i=$((i + 1))
  done
  echo "NOT VISIBLE: $label"
  return 1
}

open_me_tile() {
  local label="$1"
  local i=0
  while [ "$i" -lt 4 ]; do
    # مطابقة النص بالظبط: كارت «تصدير المهام والعادات» فيه كلمة «المهام» وبيتلخبط مع التاب.
    tap_exact "$label" || true
    sleep 3
    refresh_dump
    if [ -s /tmp/ui.xml ] && ! grep -q "كل اللي مش محتاج تاب لوحده" /tmp/ui.xml; then
      echo "left the me hub via $label"
      return 0
    fi
    recover_app
    i=$((i + 1))
  done
  echo "STILL ON ME HUB after tapping $label"
  return 1
}

# الكتابة بالعربي على الإيموليتور مستحيلة بـ`adb shell input text` (ASCII بس)، فبنثبّت لوحة
# مفاتيح صغيرة بتقبل Unicode عن طريق broadcast، ونرجّع اللوحة الأصلية بعد كل حقل.
ADBKB="com.android.adbkeyboard/.AdbIME"
DEFAULT_IME="$(adb shell settings get secure default_input_method 2>/dev/null | tr -d '\r')"
setup_unicode_ime() {
  if ! adb shell pm list packages 2>/dev/null | grep -q com.android.adbkeyboard; then
    curl -sL -o /tmp/adbkb.apk https://github.com/senzhk/ADBKeyBoard/raw/master/ADBKeyboard.apk || return 1
    adb install -r /tmp/adbkb.apk 2>&1 | tail -2
  fi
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

# أي مودال مفتوح بيمنع أي تنقل بعده، فبنقفله قبل ما نكمل.

# تمرير بخطوات صغيرة: بنقف عند أول لحظة العنصر يبان، فاللقطة بتاخد أقل قدر من القطع.
scroll_until_fine() {
  local label="$1"
  local tries="${2:-12}"
  local i=0
  while [ "$i" -lt "$tries" ]; do
    refresh_dump
    if [ -s /tmp/ui.xml ] && grep -q "$label" /tmp/ui.xml; then
      echo "visible fine: $label"
      return 0
    fi
    adb shell input swipe 540 1300 540 1140 250 >/dev/null 2>&1 || true
    sleep 1
    i=$((i + 1))
  done
  return 1
}


# بيرجّع إحداثي Y لأول عنصر فيه النص المطلوب — عشان نوقف التمرير على مكان محدد بالظبط.
cat > /tmp/find_y.py <<'PYEOF'
import re, sys
label = sys.argv[1]
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(1)
for node in re.findall(r"<node[^>]*>", xml):
    text = re.search(r'text="([^"]*)"', node)
    desc = re.search(r'content-desc="([^"]*)"', node)
    value = (text.group(1) if text else "") + "|" + (desc.group(1) if desc else "")
    if label not in value:
        continue
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    print(int(bounds.group(2)))
    sys.exit(0)
sys.exit(1)
PYEOF

# يمرّر لحد ما العنصر يبقى عند ارتفاع معيّن في الشاشة (target) — مش مجرد «يبان».
scroll_to_y() {
  local label="$1"
  local target="$2"
  local i=0
  local y=""
  while [ "$i" -lt 16 ]; do
    refresh_dump
    y=$(python3 /tmp/find_y.py "$label" 2>/dev/null)
    if [ -z "$y" ]; then
      adb shell input swipe 540 1400 540 1180 200 >/dev/null 2>&1 || true
      sleep 1
      i=$((i + 1))
      continue
    fi
    if [ "$y" -ge "$target" ] && [ "$y" -le $((target + 140)) ]; then
      echo "settled '$label' at y=$y"
      return 0
    fi
    if [ "$y" -gt "$target" ]; then
      adb shell input swipe 540 1400 540 1220 220 >/dev/null 2>&1 || true
    else
      adb shell input swipe 540 1150 540 1330 220 >/dev/null 2>&1 || true
    fi
    sleep 1
    i=$((i + 1))
  done
  echo "could not settle '$label' (last y=$y)"
  return 1
}

close_composer() {
  refresh_dump
  if [ -s /tmp/ui.xml ] && grep -q "أضف مهمة بسرعة\|عادة جديدة\|حفظ سريع" /tmp/ui.xml; then
    echo "composer still open; closing"
    adb shell input keyevent 4 >/dev/null 2>&1 || true
    sleep 1
    tap_label "إغلاق" 2 || tap_label "إلغاء" 2 || true
    sleep 2
  fi
}

setup_unicode_ime || echo "WARN: unicode keyboard not installed; Arabic input may fail"

offline_off() {
  adb shell svc wifi disable >/dev/null 2>&1 || true
  adb shell svc data disable >/dev/null 2>&1 || true
  adb shell settings put global airplane_mode_on 1 >/dev/null 2>&1 || true
  adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state true >/dev/null 2>&1 || true
  sleep 3
  echo "-- network off --"
  adb shell ping -c 1 -W 2 8.8.8.8 2>&1 | tail -2 || true
}
offline_on() {
  adb shell settings put global airplane_mode_on 0 >/dev/null 2>&1 || true
  adb shell am broadcast -a android.intent.action.AIRPLANE_MODE --ez state false >/dev/null 2>&1 || true
  adb shell svc wifi enable >/dev/null 2>&1 || true
  adb shell svc data enable >/dev/null 2>&1 || true
  sleep 8
  echo "-- network on --"
  adb shell ping -c 1 -W 3 8.8.8.8 2>&1 | tail -2 || true
}
# المدخل لمكتبة الأذان هو كارت «الأذان» في «أدواتك» جوه تاب العبادة (مش «مكتبة الأذان» — ده عنوان جوّه الشاشة).
ftap() {
  local label="$1"
  local tries="${2:-6}"
  local i=0
  while [ "$i" -lt "$tries" ]; do
    if timeout 25 adb shell uiautomator dump /sdcard/ui.xml 2>&1 | grep -q "dumped to"; then
      adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
      local pt
      pt=$(python3 /tmp/find_text.py "$label" 2>/dev/null)
      if [ -n "$pt" ]; then
        echo "ftap '$label' at $pt"
        adb shell input tap $pt
        sleep 2
        return 0
      fi
    else
      echo "dump failed (try $i)"
      sleep 2
    fi
    if [ $((i % 3)) -eq 2 ]; then
      adb shell input swipe 540 1500 540 900 300 >/dev/null 2>&1 || true
      sleep 1
    fi
    sleep 1
    i=$((i + 1))
  done
  echo "ftap MISSING: $label"
  return 1
}

open_library() {
  recover_app
  ensure_app_foreground
  scroll_top
  ftap "العبادة" 4 || return 1
  sleep 4
  recover_app
  ensure_app_foreground
  ftap "الأذان" 8 || { echo "MISSING: adhan tile"; return 1; }
  sleep 4
  ensure_app_foreground
  if timeout 25 adb shell uiautomator dump /sdcard/ui.xml 2>&1 | grep -q "dumped to"; then
    adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  fi
  if grep -q "مكتبة الأذان" /tmp/ui.xml 2>/dev/null; then
    echo "library open"
    return 0
  fi
  echo "MISSING: library did not open"
  return 1
}
# الـrelease build مش debuggable، فـrun-as مش شغّال؛ بنقرا من مسار البيانات بالـroot بتاع الإيموليتور.
stored_adhan() {
  echo "-- stored settings --"
  adb shell "cat /data/data/$PKG/databases/RKStorage" 2>/dev/null | strings | grep -ao 'adhanId[^,}]*' | head -3 || echo "no RKStorage read"
}
device_files() {
  echo "-- files/adhan --"
  adb shell "ls -l /data/data/$PKG/files/adhan" 2>&1 | head -8 || echo "adhan dir read failed"
}
launch_ready() {
  local i=0
  while [ "$i" -lt 6 ]; do
    adb shell cmd statusbar collapse >/dev/null 2>&1 || true
    adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | grep -aE "Status|Error|Warning" | head -3 || true
    sleep 14
    local focus
    focus=$(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus)
    echo "focus: $focus"
    case "$focus" in
      *"$PKG"*) return 0 ;;
    esac
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
    sleep 8
    i=$((i + 1))
  done
  echo "MISSING: app never came to the foreground"
  adb logcat -d 2>/dev/null | grep -aE "FATAL|AndroidRuntime|$PKG" | tail -15 || true
  return 1
}

echo "######## tour: كل تاب على 411dp و360dp ########"
TABS="today:اليوم worship:العبادة projects:المشاريع money:الفلوس health:الصحة me:أنا"

tour() {
  local tag="$1"
  local pair name label
  for pair in $TABS; do
    name="${pair%%:*}"
    label="${pair#*:}"
    adb shell cmd statusbar collapse >/dev/null 2>&1 || true
    if ftap "$label" 5; then
      sleep 4
      recover_app
      ensure_app_foreground
      sleep 1
      shot "${tag}-${name}"
      dump_texts >/dev/null 2>&1 || true
    else
      echo "MISSING: tab $label ($tag)"
      dump_texts
      shot "${tag}-${name}-missing"
    fi
  done
}

echo "== 411dp =="
tour t411

echo "== 360dp =="
adb shell wm density 480 >/dev/null 2>&1 || true
sleep 3
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell am start -W -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
sleep 20
recover_app
login_if_needed || true
tour t360
adb shell wm density reset >/dev/null 2>&1 || true

echo "######## widgets: شاشة الودجات على 411dp و360dp ########"

open_widgets() {
  adb shell cmd statusbar collapse >/dev/null 2>&1 || true
  if ! ftap "العبادة" 5; then echo "MISSING: worship tab"; return 1; fi
  sleep 4
  recover_app
  ensure_app_foreground
  sleep 1
  if ! ftap "الويدجت" 6; then echo "MISSING: widget card in the worship tab"; dump_texts; return 1; fi
  sleep 3
  return 0
}

shoot_widgets() {
  local tag="$1"
  open_widgets || true
  shot "${tag}-widgets"
  adb shell input swipe 540 1500 540 700 320 >/dev/null 2>&1; sleep 2
  shot "${tag}-widgets-scrolled"
  adb shell input swipe 540 1500 540 700 320 >/dev/null 2>&1; sleep 2
  shot "${tag}-widgets-bottom"
  if ftap "تخصيص عناصر الودجت" 4; then
    sleep 2
    shot "${tag}-customize"
    adb shell input swipe 540 1500 540 700 320 >/dev/null 2>&1; sleep 2
    shot "${tag}-customize-scrolled"
    ftap "خلصت" 3 || true
    sleep 2
  else
    echo "MISSING: customize row ($tag)"
  fi
  ftap "2×2" 3 || true; sleep 2; shot "${tag}-widgets-2x2"
  ftap "4×4" 3 || true; sleep 2; shot "${tag}-widgets-4x4"
}

echo "== 411dp =="
shoot_widgets w411

echo "== 360dp =="
adb shell wm density 480 >/dev/null 2>&1 || true
sleep 3
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb shell am start -W -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
sleep 20
recover_app
login_if_needed || true
shoot_widgets w360
adb shell wm density reset >/dev/null 2>&1 || true

echo "######## done tabs tour ########"
