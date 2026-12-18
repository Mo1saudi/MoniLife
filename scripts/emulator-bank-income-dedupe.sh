#!/usr/bin/env bash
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

# Synthetic bank messages only (no real account, no personal data): one incoming transfer must land as
# income, and the same expense message sent twice must land once.
echo "== bank sms import =="
adb shell pm grant "$PKG" android.permission.READ_SMS >/dev/null 2>&1 || true
adb shell pm grant "$PKG" android.permission.RECEIVE_SMS >/dev/null 2>&1 || true
TODAY_DM=$(TZ=Africa/Cairo date +%d/%m)
EXPENSE_MSG="بنك مصر: تم خصم مبلغ 385.00 ج.م من بطاقتك المنتهية بـ 1234 لدى TALABAT بتاريخ ${TODAY_DM}. الرصيد المتاح 12,430.55 ج.م."
CREDIT_MSG="بنك مصر: تم إيداع مبلغ 2,500.00 ج.م في حسابك المنتهي بـ 1234 من تحويل وارد بتاريخ ${TODAY_DM}. الرصيد المتاح 14,930.55 ج.م."
adb emu sms send 201000000000 "$CREDIT_MSG" >/dev/null 2>&1 || echo "credit sms inject failed"
sleep 4
# نفس الرسالة مرتين: لازم تتسجل عملية واحدة بس.
adb emu sms send 201000000000 "$EXPENSE_MSG" >/dev/null 2>&1 || echo "expense sms 1 inject failed"
sleep 3
adb emu sms send 201000000000 "$EXPENSE_MSG" >/dev/null 2>&1 || echo "expense sms 2 inject failed"
sleep 6

go_money() {
  local i=0
  while [ "$i" -lt 6 ]; do
    ensure_app_foreground
    # الشريط بقى ستة تابات، فالإحداثي الثابت بقى يفتح تاب المشاريع. بنضغط على اسم التاب نفسه.
    tap_text "الفلوس" >/dev/null 2>&1 || tap_exact "الفلوس" >/dev/null 2>&1 || true
    sleep 4
    refresh_dump || true
    if grep -q "معاملات اليوم" /tmp/ui.xml 2>/dev/null || grep -q "سجّل مصروفاتك اليومية" /tmp/ui.xml 2>/dev/null; then
      echo "money tab open"
      return 0
    fi
    i=$((i + 1))
  done
  return 1
}

# مفتاح التتبع بعيد عن أول Switch في الشاشة، فبندوّر على المفتاح اللي على نفس سطر عنوان التتبع.
cat > /tmp/find_switch_near.py <<'PYEOF'
import re, sys
label = sys.argv[1]
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(0)
anchors, switches = [], []
for node in re.findall(r"<node[^>]*>", xml):
    text = (re.search(r'text="([^"]*)"', node) or [None, ""])[1] or ""
    desc = (re.search(r'content-desc="([^"]*)"', node) or [None, ""])[1] or ""
    cls = (re.search(r'class="([^"]*)"', node) or [None, ""])[1] or ""
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not b:
        continue
    x1, y1, x2, y2 = map(int, b.groups())
    cy = (y1 + y2) // 2
    if label in text or label in desc:
        anchors.append(cy)
    if "Switch" in cls:
        switches.append(((x1 + x2) // 2, cy, x2 - x1, y2 - y1))
if not anchors or not switches:
    sys.exit(0)
best = None
for cx, cy, w, h in switches:
    if w < 40 or h < 20:
        continue
    d = min(abs(cy - a) for a in anchors)
    if best is None or d < best[0]:
        best = (d, cx, cy)
if best:
    print(f"{best[1]} {best[2]}")
PYEOF

if go_money; then
  shot 60-money-top
  dump_texts
  point=$(python3 /tmp/find_switch_near.py "تتبع المصروفات" 2>/dev/null)
  if [ -n "$point" ]; then
    echo "tracker switch at $point"
    adb shell input tap $point
    sleep 6
    dismiss_dialogs
    ensure_app_foreground
  else
    echo "MISSING: tracker switch"
  fi
  shot 61-tracker-on
  dump_texts
else
  echo "MISSING: money tab"
  shot 60-money-missing
  dump_texts
  logcat_dump
  exit 1
fi

# الرسالة بتتقرا عند رجوع التطبيق، فبنقفله ونفتحه تاني وندخل على المال من جديد.
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 3
adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
sleep 16
ensure_app_foreground
go_money || { shot 70-money-gone; dump_texts; logcat_dump; exit 1; }
sleep 3
shot 70-money-after-import
dump_texts

# ندوّر على الصفين: الدخل والخصم.
found_credit=""
found_expense=""
n=0
for _ in 1 2 3 4 5 6 7 8 9 10; do
  refresh_dump || true
  if grep -q "2,500\|2500\|إيداع\|دخل" /tmp/ui.xml 2>/dev/null; then found_credit="yes"; fi
  if grep -q "TALABAT\|طلبات" /tmp/ui.xml 2>/dev/null; then found_expense="yes"; fi
  if [ -n "$found_credit" ] && [ -n "$found_expense" ]; then break; fi
  adb shell input swipe 540 1800 540 950 300 >/dev/null 2>&1 || true
  sleep 2
  n=$((n + 1))
  shot "71-scroll-$n"
done
echo "credit row: ${found_credit:-no} / expense row: ${found_expense:-no}"
shot 72-income-row
dump_texts

# عدد مرات ظهور اسم التاجر في الشاشة: لازم يبقى واحد لو منع التكرار شغال.
COUNT=$(python3 - <<'PYEOF'
import re
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    print("no-dump")
    raise SystemExit
hits = 0
for node in re.findall(r"<node[^>]*>", xml):
    text = (re.search(r'text="([^"]*)"', node) or [None, ""])[1] or ""
    if "TALABAT" in text.upper() or "طلبات" in text:
        hits += 1
print(hits)
PYEOF
)
echo "expense merchant occurrences on screen: $COUNT"
shot 73-dedupe
logcat_dump
echo "== done =="
ls -la "$OUT"
