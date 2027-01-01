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

# Taps the centre of the first node whose text or content-desc EQUALS the label.
# tap_text matches substrings, so «العادات» hits the hub's «تصدير المهام والعادات CSV» row first.
tap_text_exact() {
  local label="$1"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  local point
  point=$(python3 /tmp/find_text_exact.py "$label")
  if [ -z "$point" ]; then
    return 1
  fi
  echo "tap exact '$label' at $point"
  adb shell input tap $point
  sleep 2
  return 0
}

# Taps the small round action button that sits beside a screen title (RTL: to its left).
tap_header_action() {
  local label="$1"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  local point
  point=$(python3 /tmp/find_header_action.py "$label")
  if [ -z "$point" ]; then
    return 1
  fi
  echo "header action for '$label' at $point"
  adb shell input tap $point
  sleep 2
  return 0
}

# يفتح كارت في «أنا». الكروت مش أول حاجة في الصفحة (فوقيها «حسابي» و«أدوات»)،
# فبننزل لحد ما الكارت يظهر بدل ما نفترض إنه في أول شاشة.
open_hub_card() {
  local label="$1"
  local i=0
  tap_text_exact "أنا" >/dev/null 2>&1 || true
  sleep 4
  scroll_top
  sleep 2
  while [ "$i" -lt 10 ]; do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
    local point
    point=$(python3 /tmp/find_text_exact.py "$label")
    if [ -z "$point" ]; then
      point=$(python3 /tmp/find_text_prefix.py "$label")
    fi
    if [ -n "$point" ]; then
      echo "tap '$label' at $point"
      adb shell input tap $point
      sleep 5
      return 0
    fi
    adb shell input swipe 360 1250 360 700 260 >/dev/null 2>&1 || true
    sleep 2
    i=$((i + 1))
  done
  echo "hub card '$label' not found"
  return 1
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

cat > /tmp/find_text_exact.py <<'PYEOF'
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
    values = [v for v in [(text.group(1) if text else ""), (desc.group(1) if desc else "")] if v]
    if not any(v.strip() == label for v in values):
        continue
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    if x2 - x1 <= 0 or y2 - y1 <= 0:
        continue
    clickable = re.search(r'clickable="true"', node) is not None
    candidates.append((0 if clickable else 1, y1, (x1 + x2) // 2, (y1 + y2) // 2))
if candidates:
    candidates.sort()
    print(f"{candidates[0][2]} {candidates[0][3]}")
    sys.exit(0)
PYEOF

cat > /tmp/find_header_action.py <<'PYEOF'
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
    values = [(text.group(1) if text else ""), (desc.group(1) if desc else "")]
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    if x2 - x1 <= 0 or y2 - y1 <= 0:
        continue
    clickable = re.search(r'clickable="true"', node) is not None
    nodes.append((values, x1, y1, x2, y2, clickable))
titles = [n for n in nodes if any(v.strip() == label for v in n[0])]
if not titles:
    sys.exit(0)
_, tx1, ty1, tx2, ty2, _ = titles[0]
best = None
for values, x1, y1, x2, y2, clickable in nodes:
    if not clickable:
        continue
    cy = (y1 + y2) // 2
    if cy < ty1 - 60 or cy > ty2 + 140:
        continue
    if not (x2 <= tx1 or x1 >= tx2):
        continue
    dist = abs(cy - (ty1 + ty2) // 2) * 4 + abs(tx1 - x2)
    if best is None or dist < best[0]:
        best = (dist, (x1 + x2) // 2, cy)
if best:
    print(f"{best[1]} {best[2]}")
    sys.exit(0)
PYEOF

cat > /tmp/find_text_prefix.py <<'PYEOF'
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
    values = [v.strip() for v in [(text.group(1) if text else ""), (desc.group(1) if desc else "")] if v.strip()]
    if not any(v.startswith(label) for v in values):
        continue
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    if x2 - x1 <= 0 or y2 - y1 <= 0:
        continue
    clickable = re.search(r'clickable="true"', node) is not None
    candidates.append((0 if clickable else 1, y1, (x1 + x2) // 2, (y1 + y2) // 2))
if candidates:
    candidates.sort()
    print(f"{candidates[0][2]} {candidates[0][3]}")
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

scroll_top() { local k=0; while [ "$k" -lt 3 ]; do adb shell input swipe 360 600 360 1250 200 >/dev/null 2>&1 || true; sleep 1; k=$((k + 1)); done; }
open_tasks() { scroll_top; if tap_text "عرض الكل"; then sleep 4; return 0; fi; if tap_text_scroll "عرض الكل" 3; then sleep 4; return 0; fi; return 1; }
clear_field() { adb shell input keyevent 123 >/dev/null 2>&1 || true; local n=0; while [ "$n" -lt 40 ]; do adb shell input keyevent 67 >/dev/null 2>&1 || true; n=$((n + 1)); done; }


echo "== display 1080x1920 =="
adb shell wm size 1080x1920 || true
sleep 3
adb shell wm size

cat > /tmp/find_side.py <<'PYEOF'
import re, sys
label, side = sys.argv[1], sys.argv[2]
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(0)
nodes = []
for node in re.findall(r"<node[^>]*>", xml):
    text = re.search(r'text="([^"]*)"', node)
    desc = re.search(r'content-desc="([^"]*)"', node)
    values = [(text.group(1) if text else ""), (desc.group(1) if desc else "")]
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    if x2 - x1 <= 0 or y2 - y1 <= 0:
        continue
    clickable = re.search(r'clickable="true"', node) is not None
    nodes.append((values, x1, y1, x2, y2, clickable))
anchors = [n for n in nodes if any(v.strip() == label for v in n[0])]
if not anchors:
    sys.exit(0)
_, ax1, ay1, ax2, ay2, _ = anchors[0]
acy = (ay1 + ay2) // 2
best = None
for values, x1, y1, x2, y2, clickable in nodes:
    if not clickable:
        continue
    cy = (y1 + y2) // 2
    if abs(cy - acy) > 80:
        continue
    if side == "left" and x2 > ax1:
        continue
    if side == "right" and x1 < ax2:
        continue
    size = (x2 - x1) * (y2 - y1)
    if best is None or size < best[0]:
        best = (size, (x1 + x2) // 2, cy)
if best:
    print(f"{best[1]} {best[2]}")
    sys.exit(0)
PYEOF

tap_side() {
  local label="$1" side="$2"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  local point
  point=$(python3 /tmp/find_side.py "$label" "$side")
  [ -z "$point" ] && return 1
  echo "tap $side of '$label' at $point"
  adb shell input tap $point
  sleep 2
  return 0
}

open_route() {
  local route="$1"
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  sleep 2
  adb shell am start -n "$PKG/.MainActivity" --es omni-route "$route" >/dev/null 2>&1 || true
  sleep 9
  local f
  f=$(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus || true)
  case "$f" in
    *"$PKG"*) echo "route $route in front"; return 0 ;;
  esac
  echo "route $route not in front ($f); relaunching"
  adb shell am start -n "$PKG/.MainActivity" --es omni-route "$route" >/dev/null 2>&1 || true
  sleep 8
  return 0
}

rec_start() {
  adb shell rm -f "/sdcard/$1.mp4" >/dev/null 2>&1 || true
  adb shell screenrecord --size 1080x1920 --bit-rate 14000000 --time-limit "$2" "/sdcard/$1.mp4" >/dev/null 2>&1 &
  sleep 2
  echo "recording $1"
}

rec_stop() {
  adb shell pkill -INT screenrecord >/dev/null 2>&1 || true
  sleep 4
  adb pull "/sdcard/$1.mp4" "$OUT/$1.mp4" 2>&1 | tail -1
}

cat > /tmp/find_y.py <<'PYEOF'
import re, sys
label = sys.argv[1]
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(0)
for node in re.findall(r"<node[^>]*>", xml):
    text = re.search(r'text="([^"]*)"', node)
    desc = re.search(r'content-desc="([^"]*)"', node)
    values = [(text.group(1) if text else ""), (desc.group(1) if desc else "")]
    if not any(label in v for v in values if v.strip()):
        continue
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    if y2 - y1 <= 0:
        continue
    print((y1 + y2) // 2)
    sys.exit(0)
PYEOF

ensure_app() {
  local i=0
  while [ "$i" -lt 3 ]; do
    local f
    f=$(adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus || true)
    case "$f" in
      *"$PKG"*) return 0 ;;
    esac
    adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
    sleep 8
    i=$((i + 1))
  done
  return 1
}

sweep() {
  adb shell input swipe 540 1500 540 700 "${1:-2000}" >/dev/null 2>&1 || true
  sleep 1
}

rec_start() {
  adb shell rm -f "/sdcard/$1.mp4" >/dev/null 2>&1 || true
  adb shell screenrecord --size 1080x1920 --bit-rate 16000000 --time-limit "$2" "/sdcard/$1.mp4" >/dev/null 2>&1 &
  sleep 2
  echo "recording $1"
}

rec_stop() {
  adb shell pkill -INT screenrecord >/dev/null 2>&1 || true
  sleep 4
  adb pull "/sdcard/$1.mp4" "$OUT/$1.mp4" 2>&1 | tail -1
}

cat > /tmp/find_switch.py <<'PYEOF'
import re, sys
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(0)
for node in re.findall(r"<node[^>]*>", xml):
    cls = re.search(r'class="([^"]*)"', node)
    if not cls or "Switch" not in cls.group(1):
        continue
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    if x2 - x1 <= 0 or y2 - y1 <= 0:
        continue
    print(f"{(x1 + x2) // 2} {(y1 + y2) // 2}")
    sys.exit(0)
PYEOF

cat > /tmp/find_container.py <<'PYEOF'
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
    values = [(text.group(1) if text else ""), (desc.group(1) if desc else "")]
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    if x2 - x1 <= 0 or y2 - y1 <= 0:
        continue
    clickable = re.search(r'clickable="true"', node) is not None
    nodes.append((values, x1, y1, x2, y2, clickable))
anchors = [n for n in nodes if any(v.strip().startswith(label) for v in n[0] if v.strip())]
if not anchors:
    sys.exit(0)
_, ax1, ay1, ax2, ay2, _ = anchors[0]
cx, cy = (ax1 + ax2) // 2, (ay1 + ay2) // 2
best = None
for values, x1, y1, x2, y2, clickable in nodes:
    if not clickable:
        continue
    if not (x1 <= cx <= x2 and y1 <= cy <= y2):
        continue
    area = (x2 - x1) * (y2 - y1)
    if best is None or area < best[0]:
        best = (area, (x1 + x2) // 2, (y1 + y2) // 2)
if best:
    print(f"{best[1]} {best[2]}")
    sys.exit(0)
PYEOF

tap_container() {
  local label="$1"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  local point
  point=$(python3 /tmp/find_container.py "$label")
  [ -z "$point" ] && return 1
  echo "tap container of '$label' at $point"
  adb shell input tap $point
  sleep 3
  return 0
}


cat > /tmp/find_preview.py <<'PYEOF'
import re, sys
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(0)
best = None
best_area = 0
for node in re.findall(r"<node[^>]*>", xml):
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    w, h = x2 - x1, y2 - y1
    if w < 600 or h < 260:
        continue
    if y1 < 900:
        continue
    if best is None or y1 < best[2]:
        best = ((x1 + x2) // 2, (y1 + y2) // 2, y1)
if best:
    print(f"{best[0]} {best[1]}")
PYEOF
echo "== clip 1: the prayer widget on the launcher =="
adb shell input keyevent 3 >/dev/null 2>&1 || true
sleep 5
adb shell input swipe 540 700 540 700 1200 >/dev/null 2>&1 || true
sleep 4
tap_text "Widgets" || tap_text "الويدجت" || tap_text "ودجت" || tap_text "Widget" || echo "widgets menu missing"
sleep 5
found=""
for _ in 1 2 3 4 5 6 7 8; do
  refresh_dump
  if tap_text "OMNI LIFE" >/dev/null 2>&1; then found="omni"; break; fi
  adb shell input swipe 540 1600 540 800 300 >/dev/null 2>&1 || true
  sleep 2
done
if [ -n "$found" ]; then
  sleep 3
  for _ in 1 2 3 4; do
    adb shell input swipe 540 1750 540 950 320 >/dev/null 2>&1 || true
    sleep 2
    refresh_dump
    cell=$(python3 /tmp/find_preview.py 2>/dev/null)
    [ -n "$cell" ] && break
  done
  shot 06-widget-preview
  dump_texts
  cell=$(python3 /tmp/find_preview.py 2>/dev/null)
  echo "top widget cell at ${cell:-unknown}"
  if [ -n "$cell" ]; then
    set -- $cell
    adb shell input motionevent DOWN "$1" "$2" >/dev/null 2>&1 || true
    sleep 2
    adb shell input motionevent MOVE "$1" "$(( $2 - 200 ))" >/dev/null 2>&1 || true
    sleep 1
    adb shell input motionevent MOVE 540 1200 >/dev/null 2>&1 || true
    sleep 1
    adb shell input motionevent MOVE 540 700 >/dev/null 2>&1 || true
    sleep 1
    adb shell input motionevent UP 540 700 >/dev/null 2>&1 || true
    sleep 6
  fi
fi
adb shell input keyevent 3 >/dev/null 2>&1 || true
sleep 4
shot 07-widget-dropped
echo "widget hosts: $(adb shell dumpsys appwidget 2>/dev/null | grep -c 'com.app.omnilifecenter' || true)"
rec_start clip1-widget 16
sleep 14
rec_stop clip1-widget
shot 08-widget-home

echo "== clip 2: adhan with play and stop =="
open_route prayer
ensure_app
tap_text "العبادة" || echo "worship tab missing"
sleep 4
tap_text "الأذان" || tap_text_scroll "الأذان" 4 || echo "adhan card missing"
sleep 5
scroll_top
sleep 2
shot 82-adhan-library
dump_texts
rec_start clip2-adhan 24
sweep 1500
tap_text "مختصر" || echo "short toggle missing"
sleep 2
tap_text "أذان كامل" || echo "full toggle missing"
sleep 2
tap_right_of "اختيار" || echo "play button missing"
sleep 5
tap_right_of "اختيار" || tap_text "إيقاف" || echo "stop button missing"
sleep 2
sweep 1500
rec_stop clip2-adhan
shot 83-adhan-after

echo "== clip 3: mushaf with motion =="
open_route mushaf
ensure_app
sleep 4
shot 90-mushaf-open
rec_start clip3-mushaf 24
sweep 1600
adb shell input swipe 900 1000 150 1000 1100 >/dev/null 2>&1 || true
sleep 2
adb shell input swipe 900 1000 150 1000 1100 >/dev/null 2>&1 || true
sleep 2
adb shell input tap 540 950 >/dev/null 2>&1 || true
sleep 3
tap_text "علّم الآية" || echo "mark ayah missing"
sleep 2
tap_text "المظهر" || echo "theme toggle missing"
sleep 3
adb shell input swipe 900 1000 150 1000 1100 >/dev/null 2>&1 || true
sleep 2
rec_stop clip3-mushaf
shot 91-mushaf-after

echo "== clip 4: qibla after setting the place =="
open_route prayer
ensure_app
sleep 4
scroll_top
sleep 2
tap_text "مفيش مكان" || echo "place chip missing"
sleep 4
dump_texts
tap_text "مكاني الحالي (GPS)" || tap_text_scroll "القاهرة" 8 || echo "place option missing"
sleep 8
tap_text "القبلة" || tap_text_scroll "القبلة" 5 || echo "qibla card missing"
sleep 4
shot 92-qibla-open
dump_texts
rec_start clip4-qibla 18
for a in 0 30 60 90 120 150 180 210 240 270 300 330; do
  x=$(python3 -c "import math;print(round(25*math.cos(math.radians($a)),2))")
  y=$(python3 -c "import math;print(round(25*math.sin(math.radians($a)),2))")
  adb emu sensor set rotation-vector "$x" "$y" -18 1 >/dev/null 2>&1 || true
  adb emu sensor set magnetic-field "$x" "$y" -18 >/dev/null 2>&1 || true
  sleep 1.3
done
rec_stop clip4-qibla
shot 93-qibla-after

echo "== done =="
logcat_dump
ls -la "$OUT"
