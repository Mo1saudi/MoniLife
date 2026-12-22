#!/usr/bin/env bash
# Batch: 1.0.131 — إشعار الأذان: لمسة على الإشعار توقف الصوت فورًا، وزر «إيقاف الأذان» يوقفه من غير فتح التطبيق.
set -uo pipefail

PKG="com.app.omnilifecenter"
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

svc_log() {
  adb logcat -d -s OmniAdhan:I > "$OUT/$1.txt" 2>/dev/null || true
  echo "-- service log --"
  grep -a "OmniAdhan" "$OUT/$1.txt" | tail -6 || echo "(no service lines)"
}

# عدد المسارات الصوتية النشطة: صفر معناها مفيش صوت شغّال.
active_tracks() {
  adb shell dumpsys media.audio_flinger 2>/dev/null | grep -acE "^\s*[0-9]+ +[0-9]+ +[0-9]+ +.*(A|active)" || true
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
  adb shell am start-foreground-service -n "$SVC" --es sound haram --es variant long >/dev/null 2>&1
  sleep 5
  echo "tracks after start: $(active_tracks)  notif: $(notif_posted)"
}

echo "######## 0) تهيئة ########"
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true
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
  echo "MISSING: adhan notification body in the shade"
fi
sleep 3
shot 4103-after-tap
svc_log 4103
echo "tracks after tap: $(active_tracks)  notif: $(notif_posted)"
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
if tap_text "إيقاف الأذان"; then
  echo "TAP: stop action"
else
  echo "MISSING: stop action in the notification"
fi
sleep 3
shot 4105-after-action
svc_log 4105
echo "tracks after action: $(active_tracks)  notif: $(notif_posted)"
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
