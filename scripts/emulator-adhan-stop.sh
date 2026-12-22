#!/usr/bin/env bash
# Batch: 1.0.131 — إشعار الأذان: لمسة على الإشعار توقف الصوت فورًا، وزر «إيقاف الأذان» يوقفه من غير فتح التطبيق.
set -uo pipefail

PKG="com.app.omnilifecenter"
APK="${APK_PATH:-android/app/build/outputs/apk/release/app-release.apk}"
SVC="$PKG/expo.modules.prayerwidget.OmniAdhanService"
OUT="${OUT_DIR:-/tmp/emulator-shots}"
mkdir -p "$OUT"

shot() { adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; echo "shot: $1"; }

cat > /tmp/find_text.py <<'PY'
import sys, xml.etree.ElementTree as ET
needle = sys.argv[1]
try:
    tree = ET.parse("/tmp/ui.xml")
except Exception:
    sys.exit(0)
for node in tree.iter("node"):
    label = (node.get("text") or "") + " " + (node.get("content-desc") or "")
    if needle in label:
        b = node.get("bounds") or ""
        try:
            l, t = b.split("][")[0].strip("[").split(",")
            r, bo = b.split("][")[1].strip("]").split(",")
            print(int((int(l) + int(r)) / 2), int((int(t) + int(bo)) / 2))
        except Exception:
            continue
        break
PY

dump() {
  rm -f /tmp/ui.xml
  timeout 25 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1 || true
  [ -s /tmp/ui.xml ]
}

# بيدوس على أول عنصر النص بتاعه أو الـcontent-desc فيه الكلمة.
tap_text() {
  dump || return 1
  local point
  point=$(python3 /tmp/find_text.py "$1")
  [ -n "$point" ] || return 1
  echo "tap '$1' at $point"
  adb shell input tap $point
  sleep 2
}

# أندرويد 12+ بيخفي أزرار الإشعار لحد ما الكارت يتوسّع — بنسحب على الكارت نفسه.
expand_notif() {
  local i
  for i in 1 2 3; do
    adb shell input swipe 540 1120 540 1620 320 >/dev/null 2>&1
    sleep 2
    if dump && python3 /tmp/find_text.py "إيقاف الأذان" | grep -q .; then echo "expanded on try $i"; return 0; fi
  done
  return 1
}

svc_log() {
  adb logcat -d -s OmniAdhan:I > "$OUT/$1.txt" 2>/dev/null || true
  echo "-- service log --"
  grep -a "OmniAdhan" "$OUT/$1.txt" | tail -6 || echo "(no service lines)"
}

# المشغّلات الصوتية اللي حالتها started: صفر معناها مفيش صوت شغّال.
active_tracks() {
  local n
  n=$(adb shell dumpsys audio 2>/dev/null | grep -ac "state:started" || true)
  local m
  m=$(adb shell dumpsys media_session 2>/dev/null | grep -ac "state=PlaybackState {state=3" || true)
  echo "${n:-0}/media=${m:-0}"
}

# الإشعار موجود طول ما عنوانه ظاهر في dumpsys.
notif_posted() {
  local n
  n=$(adb shell dumpsys notification --noredact 2>/dev/null | grep -ac "الأذان شغّال" || true)
  echo "${n:-0}"
}

focus_now() {
  adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus || true
}

start_adhan() {
  adb logcat -c >/dev/null 2>&1 || true
  echo "-- am output --"
  adb shell am start-foreground-service -n "$SVC" --es sound haram --es variant long 2>&1 | tail -3
  sleep 6
  echo "players after start: $(active_tracks)  notif: $(notif_posted)"
}

echo "######## 0) تهيئة ########"
# السكربت هو اللي بينزّل الـAPK؛ من غيره الخدمة مش موجودة أصلًا على الجهاز.
echo "== install =="
adb install -r "$APK" || exit 1
# الخدمة مش exported (صح)، فـam لازم يشتغل كـroot عشان يقدر يبدأها من الشِل.
adb root >/dev/null 2>&1 || true
adb wait-for-device
sleep 3
adb shell pm list packages | grep -a "$PKG" || echo "MISSING: app package"
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || echo "grant POST_NOTIFICATIONS skipped"
adb shell dumpsys package "$PKG" 2>/dev/null | grep -a "POST_NOTIFICATIONS" | head -2 || true
adb shell input keyevent 224 >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
sleep 1
start_adhan
shot 4101-playing-screen-on
svc_log 4101

echo "######## 1) الشاشة مقفولة، لمسة على الإشعار ########"
adb shell input keyevent 26 >/dev/null 2>&1   # قفل الشاشة
sleep 2
adb shell input keyevent 224 >/dev/null 2>&1  # شاشة القفل تبان
sleep 2
adb shell cmd statusbar expand-notifications >/dev/null 2>&1
sleep 3
shot 4102-shade-locked
dump && echo "shade dump: $(grep -c 'الأذان' /tmp/ui.xml) nodes with the adhan title"
if tap_text "الأذان شغّال"; then
  echo "TAP: notification body"
else
  echo "retry: swipe the shade down on the lock screen"
  adb shell input swipe 540 1650 540 500 260 >/dev/null 2>&1
  sleep 2
  if tap_text "الأذان شغّال"; then echo "TAP: notification body (after swipe)"; else echo "MISSING: adhan notification body in the shade"; fi
fi
sleep 3
shot 4103-after-tap
svc_log 4103
echo "players after tap: $(active_tracks)  notif: $(notif_posted)"
adb shell dumpsys notification --noredact 2>/dev/null | grep -aE "pkg=$PKG|android.title" | head -6 || true
echo "focus after tap: $(focus_now)"

echo "######## 2) زر «إيقاف الأذان» من غير فتح التطبيق ########"
adb shell input keyevent 26 >/dev/null 2>&1
sleep 1
adb shell input keyevent 224 >/dev/null 2>&1
adb shell wm dismiss-keyguard >/dev/null 2>&1
adb shell cmd statusbar collapse >/dev/null 2>&1
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
sleep 2
start_adhan
adb shell cmd statusbar expand-notifications >/dev/null 2>&1
sleep 3
shot 4104-shade-with-action
expand_notif || echo "MISSING: notification did not expand"
shot 4104b-shade-expanded
if tap_text "إيقاف الأذان"; then
  echo "TAP: stop action"
else
  echo "MISSING: stop action in the notification"
fi
sleep 3
shot 4105-after-action
svc_log 4105
grep -aq "stop reason=action" "$OUT/4105.txt" && echo "LOG: stop reason=action" || echo "LOG MISSING: stop reason=action"
echo "players after action: $(active_tracks)  notif: $(notif_posted)"
echo "focus after action: $(focus_now)"

echo "######## 3) الإشعار اختفى بعد الإيقاف ########"
adb shell cmd statusbar collapse >/dev/null 2>&1
sleep 1
adb shell cmd statusbar expand-notifications >/dev/null 2>&1
sleep 2
shot 4106-shade-empty
echo "notif in shade after stop: $(notif_posted)"
adb shell cmd statusbar collapse >/dev/null 2>&1

echo "######## done adhan stop ########"
