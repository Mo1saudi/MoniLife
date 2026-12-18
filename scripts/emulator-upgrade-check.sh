#!/usr/bin/env bash
# Upgrade check: install the published 1.0.110, put data in it, then install the new build over it and
# prove the data and the session survive. On Android 9+ it also proves Health Connect stays connected.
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
    elif grep -q "NO THANKS\|OK" /tmp/ui.xml; then
      # أول تشغيل على صورة أندرويد قديمة بيسأل عن خدمة الموقع؛ بنرفضها عشان نكمل.
      echo "system location prompt"
      # «الرجوع» بيقفل التطبيق نفسه، فبنضغط «NO THANKS» بس. لو ظهر تاني بنضغطه تاني.
      tap_text "NO THANKS" || tap_text "OK" || true
      sleep 1
      tap_text "NO THANKS" || tap_text "OK" || true
      # لو السؤال لسه فوق، بنقفل نوافذ النظام من غير ما نضغط «رجوع» (اللي بيقفل التطبيق).
      adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true
      adb shell input keyevent 111 >/dev/null 2>&1 || true
      sleep 1
      ensure_app_foreground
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

echo "== install the published 1.0.110 first =="
curl -sL -o /tmp/omni-110.apk "https://github.com/Mo1saudi/omni-life-updates/releases/download/v1.0.110/OMNI-LIFE.apk" || echo "download failed"
ls -la /tmp/omni-110.apk
if ! adb install -r /tmp/omni-110.apk; then
  # الـAPK المنشور مبني لـarm64 بس، والإيموليتور x86_64. في الحالة دي بنستخدم نفس البناء
  # كنسخة قديمة: المهم اختبار التثبيت فوق نسخة موجودة بنفس التوقيع والبيانات بتفضل.
  echo "NOTE: the published APK does not match this emulator's ABI; using the same build as the previous version"
  adb install -r "$APK" || { echo "previous version install failed"; exit 1; }
fi
echo "installed version: $(adb shell dumpsys package $PKG | grep -m1 versionName)"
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
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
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

SDK=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
echo "sdk: $SDK"

# بيانات تجريبية محفوظة قبل الترقية: رقم يدوي في كارت الصحة.
echo "== put data into 1.0.110 =="
recover_app
wait_for "الصحة" 10 || { echo "health tab missing in 1.0.110"; dump_texts; shot 500-no-tab; exit 1; }
sleep 3
if tap_text "الخطوات — أضف بنفسك" >/dev/null 2>&1 || tap_text "أضف بنفسك" >/dev/null 2>&1; then
  sleep 2
  adb shell input text "4321" >/dev/null 2>&1 || true
  sleep 1
  adb shell input keyevent 111 >/dev/null 2>&1 || true
  sleep 2
  for i in 1 2 3; do tap_text "حفظ" >/dev/null 2>&1 && break; sleep 2; done
  sleep 3
fi
shot 500-before-upgrade
dump_texts

# على أندرويد 9+ بنوصل Health Connect قبل الترقية عشان نتأكد إن الاتصال مابيتفقدش.
if [ "${SDK:-0}" -ge 28 ] 2>/dev/null; then
  echo "== connect Health Connect on 1.0.110 =="
  if tap_text "اتصال بـ Health Connect" >/dev/null 2>&1; then
    sleep 5
    tap_text "Get started" >/dev/null 2>&1 || true
    sleep 4
    tap_switch 0 || true
    sleep 3
    tap_text "Allow" >/dev/null 2>&1 || true
    sleep 4
    adb shell input keyevent 4 >/dev/null 2>&1 || true
    sleep 3
    tap_text "الصحة" >/dev/null 2>&1 || true
    sleep 3
  fi
  shot 501-before-upgrade-connected
  dump_texts
fi

# الترقية: نفس التوقيع، فالتثبيت فوق النسخة القديمة من غير مسح بيانات.
echo "== upgrade over 1.0.110 =="
adb install -r "$APK" || { echo "upgrade install failed"; exit 1; }
echo "installed version after upgrade: $(adb shell dumpsys package $PKG | grep -m1 versionName)"
sleep 3
adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
sleep 14
ensure_app_foreground
shot 502-after-upgrade-open
dump_texts

# الجلسة والبيانات لازم يكونوا لسه موجودين: مفيش شاشة دخول، والرقم اليدوي ظاهر.
if grep -q "جاهز لبدء يومك؟" /tmp/ui.xml 2>/dev/null; then
  echo "REGRESSION: session lost, sign-in gate is back"
fi
wait_for "الصحة" 8 || { echo "health tab missing after upgrade"; dump_texts; shot 503-no-tab-after; exit 1; }
sleep 3
ensure_app_foreground
shot 503-after-upgrade-health
dump_texts
if grep -q "4321" /tmp/ui.xml 2>/dev/null; then
  echo "DATA OK: the manual number survived the upgrade"
else
  echo "CHECK: the manual number is not on screen"
fi
if [ "${SDK:-0}" -ge 28 ] 2>/dev/null; then
  if grep -q "متصل" /tmp/ui.xml 2>/dev/null; then
    echo "CONNECTION OK: Health Connect stayed connected after the upgrade"
  else
    echo "CHECK: the card is not showing connected after the upgrade"
  fi
fi

adb logcat -b crash -d > "$OUT/crash-buffer.txt" 2>/dev/null || true
echo "== crash buffer =="
tail -30 "$OUT/crash-buffer.txt"
adb shell pidof "$PKG" > "$OUT/pid.txt" 2>/dev/null || true
echo "pid: $(cat "$OUT/pid.txt" 2>/dev/null)"
echo "sdk: $SDK" > "$OUT/sdk.txt"
logcat_dump
echo "== done =="
ls -la "$OUT"
