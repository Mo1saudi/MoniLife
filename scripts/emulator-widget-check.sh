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

echo "== worship tab =="
recover_app
if ! wait_for "العبادة" 12; then
  echo "worship tab missing"
  dump_texts
  shot 02-no-tab
  logcat_dump
  exit 1
fi
sleep 2
shot 02-worship

echo "== widget settings =="
dismiss_dialogs
# Park the clock seven minutes before sunrise so the countdown has to be in minutes (3 to 10 take
# the plural), and the clock, the sunrise time and the countdown all come from the same instant.
# Android's toybox date sets time from MMDDhhmmCCYY.ss in the device zone, which is Cairo by now.
stamp=$(python3 - <<'PYT'
import datetime, zoneinfo
cairo = zoneinfo.ZoneInfo("Africa/Cairo")
target = datetime.datetime.now(cairo).replace(hour=6, minute=37, second=0, microsecond=0)
print(target.strftime("%m%d%H%M%Y.00"))
PYT
)
echo "setting the clock to 06:37 Cairo ($stamp)"
adb shell su 0 date "$stamp" >/dev/null 2>&1 || adb shell date "$stamp" >/dev/null 2>&1 || echo "clock not set"
sleep 2
adb shell date

# The widget settings screen has its own launch route, which is far steadier than tapping through
# the worship tab on a slow emulator.
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -n "$PKG/.MainActivity" --es omni-route widgetSettings >/dev/null 2>&1 || true
sleep 12
recover_app
if wait_for "معاينة حقيقية" 8; then
  echo "launch route opened the widget settings"
elif tap_text_scroll "شكل ودجت الشاشة الرئيسية" 3; then
  :
else
  echo "widget card missing"
  dump_texts
  shot 03-no-widget-card
  logcat_dump
  exit 1
fi
sleep 3
shot 03-widget-settings

# The three shapes, so the sizes can be checked without guessing which one a phone picked.
if tap_text "صغير"; then
  sleep 4
  shot 03b-small
fi
if tap_text "كبير"; then
  sleep 4
  shot 03c-large
fi
tap_text "متوسط" >/dev/null 2>&1 || true
sleep 2

# آية اليوم: محمد بيقول إن التطبيق بيقفل لما يدوس عليها. بنعيد نفس الدوسة وبنشوف لو العملية لسه عايشة.
echo "== ayah of the day =="
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
sleep 12
recover_app
tap_text "العبادة" >/dev/null 2>&1 || true
sleep 4
if tap_text_scroll "اضغط للتفسير" 4; then
  sleep 8
  if adb shell pidof "$PKG" >/dev/null 2>&1; then
    echo "app still running after the ayah tap"
    shot 09-ayah-opened
    dump_texts
  else
    echo "APP CRASHED on the ayah tap"
    shot 09-ayah-crashed
    logcat_dump
  fi
else
  echo "ayah card not found"
  shot 09-no-ayah-card
  dump_texts
fi

# فحص سريع لكل تاب: بنفتحه، بناخد لقطة، وبنشوف لو التطبيق لسه عايش. أي تاب بيوقع بيبان هنا.
echo "== tab sweep =="
sweep_tab() {
  local label="$1"; local name="$2"
  if ! tap_text "$label"; then
    echo "sweep: tab $name missing"
    return 0
  fi
  sleep 4
  shot "10-$name"
  if adb shell pidof "$PKG" >/dev/null 2>&1; then
    echo "sweep: $name ok"
  else
    echo "sweep: APP CRASHED on $name"
    logcat_dump
    adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
    sleep 10
    recover_app
  fi
}

adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
adb shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1 || true
sleep 12
recover_app
sweep_tab "المهام" tasks
sweep_tab "العادات" habits
sweep_tab "اليوم" today
sweep_tab "المال" money
sweep_tab "العبادة" worship
sweep_tab "المجتمع" community
sweep_tab "إعدادات" settings

# جوه العبادة: المصحف وصفحاته، ثم التفسير، ثم الأذان.
echo "== mushaf =="
tap_text "العبادة" >/dev/null 2>&1 || true
sleep 3
if tap_text_scroll "المصحف" 4; then
  sleep 8
  if adb shell pidof "$PKG" >/dev/null 2>&1; then
    shot 11-mushaf-pages
    dump_texts
    if tap_text "تفسير"; then
      sleep 4
      shot 11b-mushaf-tafsir
    fi
    if tap_text "استماع"; then
      sleep 4
      shot 11c-mushaf-listen
    fi
  else
    echo "mushaf crashed"
    logcat_dump
  fi
fi

# The provider is only on the home screen when the launcher has bound a host for it.
widget_bound() {
  adb shell dumpsys appwidget 2>/dev/null | grep -c "provider=ComponentInfo{com.app.omnilifecenter" || true
}

# Last resort when the pin request shows nothing: place it from the launcher's widget picker.
add_widget_via_picker() {
  adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
  sleep 5
  echo "picker: long-pressing the app icon"
  local icon
  icon=$(python3 /tmp/app_icon.py 2>/dev/null)
  if [ -z "$icon" ]; then echo "picker: app icon not on the home screen"; return 1; fi
  adb shell input swipe $icon $icon 1300 >/dev/null 2>&1 || true
  sleep 3
  refresh_dump
  dump_texts
  shot picker-menu
  if ! tap_text "الودجت" && ! tap_text "Widgets"; then
    echo "picker: no widget entry in the icon menu"
    return 1
  fi
  sleep 4
  refresh_dump
  dump_texts
  # The picker lists apps first; the widget previews live one tap inside.
  local i=0
  while [ "$i" -lt 4 ]; do
    if tap_text "OMNI LIFE"; then break; fi
    adb shell input swipe 360 1200 360 700 300 >/dev/null 2>&1 || true
    sleep 2
    refresh_dump
    i=$((i + 1))
  done
  sleep 3
  refresh_dump
  dump_texts
  # Long-press the preview, then drag it onto the home screen and drop.
  local point
  point=$(python3 /tmp/find_text.py "OMNI LIFE")
  if [ -z "$point" ]; then
    echo "picker: preview not found"
    return 1
  fi
  echo "picker: long-press at $point"
  adb shell input swipe $point $point 1400 >/dev/null 2>&1 || true
  sleep 2
  adb shell input swipe $point 360 700 900 >/dev/null 2>&1 || true
  sleep 3
  return 0
}


cat > /tmp/widget_bounds.py <<'PYEOF'
import re, sys
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(1)
best = None
for node in re.findall(r"<node[^>]*>", xml):
    rid = re.search(r'resource-id="([^"]*)"', node)
    cls = re.search(r'class="([^"]*)"', node)
    if not rid and not cls:
        continue
    ident = (rid.group(1) if rid else "") + " " + (cls.group(1) if cls else "")
    if "omni_prayer" not in ident:
        continue
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    area = (x2 - x1) * (y2 - y1)
    if area <= 0:
        continue
    if best is None or area > best[0]:
        best = (area, x1, y1, x2, y2)
if best is None:
    sys.exit(1)
print(best[1], best[2], best[3], best[4])
PYEOF


cat > /tmp/app_icon.py <<'PYEOF'
import re, sys
try:
    xml = open("/tmp/ui.xml", encoding="utf-8").read()
except Exception:
    sys.exit(1)
best = None
for node in re.findall(r"<node[^>]*>", xml):
    text = re.search(r'text="([^"]*)"', node)
    desc = re.search(r'content-desc="([^"]*)"', node)
    label = ((text.group(1) if text else "") + "|" + (desc.group(1) if desc else "")).upper()
    if "OMNI LIFE" not in label:
        continue
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = map(int, bounds.groups())
    if x2 - x1 <= 0 or y2 - y1 <= 0:
        continue
    best = ((x1 + x2) // 2, (y1 + y2) // 2)
if best is None:
    sys.exit(1)
print(best[0], best[1])
PYEOF

# Widgets are placed at the launcher's default span; drag the corner handle to hit the other sizes.
resize_widget() {
  local delta="$1"
  local label="$2"
  refresh_dump
  local box
  box=$(python3 /tmp/widget_bounds.py 2>/dev/null)
  if [ -z "$box" ]; then echo "resize: widget bounds not found"; return 1; fi
  set -- $box
  local x1=$1 y1=$2 x2=$3 y2=$4
  local cx=$(( (x1 + x2) / 2 )) cy=$(( (y1 + y2) / 2 ))
  local hx=$(( x2 - 6 )) hy=$(( y2 - 6 ))
  echo "resize: widget $x1,$y1 - $x2,$y2 (delta $delta)"
  adb shell input swipe $cx $cy $cx $cy 1300 >/dev/null 2>&1 || true
  sleep 3
  refresh_dump
  dump_texts
  shot "$label-resize-handles"
  adb shell input swipe $hx $hy $hx $((hy + delta)) 900 >/dev/null 2>&1 || true
  sleep 3
  adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
  sleep 4
  adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
  sleep 4
  echo "appwidget options now:"
  adb shell dumpsys appwidget 2>/dev/null | grep -A4 "com.app.omnilifecenter" | grep -E "minWidth|minHeight|maxWidth|maxHeight" | head -6 || true
}

echo "== add widget =="
# The add button sits at the bottom of a long settings screen; scroll it into view first.
scroll_to_add() {
  local i=0
  while [ "$i" -lt 8 ]; do
    refresh_dump
    if grep -q "إضافة الويدجت للشاشة" /tmp/ui.xml 2>/dev/null; then
      if tap_text "إضافة الويدجت للشاشة"; then return 0; fi
    fi
    adb shell input swipe 360 1300 360 500 320 >/dev/null 2>&1 || true
    sleep 2
    i=$((i + 1))
  done
  return 1
}

if ! scroll_to_add && ! tap_text_scroll "Add widget" 3; then
  echo "add button missing"
  dump_texts
  shot 04-no-add-button
  logcat_dump
  exit 1
fi
sleep 5
shot 04-pin-dialog
dump_texts
echo "pin log:"
adb logcat -d -s OmniWidget:I 2>/dev/null | tail -5 || true
echo "windows after pin request:"
adb shell dumpsys window 2>/dev/null | grep -m6 "Window #" || true

# The system asks "Add to Home screen?" — confirm it when it shows up.
if grep -q "إضافة إلى الشاشة الرئيسية\|Add to Home screen\|هل تريد إضافة\|Do you want to add" /tmp/ui.xml 2>/dev/null; then
  echo "pin dialog shown; confirming"
  tap_text "إضافة إلى الشاشة الرئيسية" || tap_text "Add to Home screen" || tap_text "إضافة" || tap_text "Add" || true
else
  echo "no pin dialog on screen"
fi
sleep 6

echo "== home screen with the widget =="
adb shell input keyevent KEYCODE_HOME
sleep 8
echo "bound widgets after pin: $(widget_bound)"
if [ "$(widget_bound)" -eq 0 ]; then
  echo "pin request placed nothing; falling back to the launcher picker"
  add_widget_via_picker || true
  sleep 6
  adb shell input keyevent KEYCODE_HOME
  sleep 6
  echo "bound widgets after picker: $(widget_bound)"
fi
shot 05-home-widget-medium
echo "appwidget options at default:"
adb shell dumpsys appwidget 2>/dev/null | grep -A4 "com.app.omnilifecenter" | grep -E "minWidth|minHeight" | head -4 || true

echo "== resize smaller =="
resize_widget -260 small
shot 06-home-widget-small

echo "== resize larger =="
resize_widget 520 large
shot 07-home-widget-large

echo "== settle =="
adb shell input keyevent KEYCODE_HOME
sleep 70
shot 08-home-widget-after-a-minute

if [ "$(widget_bound)" -eq 0 ]; then
  echo "widget never landed on the home screen"
  dump_texts
  logcat_dump
  exit 1
fi

echo "== done =="
ls -la "$OUT"
