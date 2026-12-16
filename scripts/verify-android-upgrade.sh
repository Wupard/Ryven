#!/usr/bin/env bash
set -euo pipefail

apk=$1
previous_apk=$2
package=xyz.wupard.ryven
activity="$package/.MainActivity"
fixture="files/ryven-upgrade-fixture"
marker="ryven-upgrade-$(date +%s)"

verify_launch() {
  adb logcat -c
  adb shell am start -W -n "$activity" | tee /tmp/ryven-launch.txt
  grep -q 'Status: ok' /tmp/ryven-launch.txt
  sleep 5
  adb shell pidof "$package"
  adb logcat -b crash -d > /tmp/ryven-crash-log.txt
  if grep -Fq "$package" /tmp/ryven-crash-log.txt; then
    cat /tmp/ryven-crash-log.txt
    return 1
  fi
}

verify_version() {
  local metadata
  metadata="$(adb shell dumpsys package "$package")"
  grep -Fq "versionCode=$1 " <<< "$metadata"
  grep -Fq "versionName=$2" <<< "$metadata"
}

metadata() {
  "$ANDROID_HOME/build-tools/36.0.0/aapt" dump badging "$1" | sed -n "s/^package: name='xyz.wupard.ryven' versionCode='\([0-9]*\)' versionName='\([^']*\)'.*/\1 \2/p"
}
read -r current_code current_name <<< "$(metadata "$apk")"
read -r previous_code previous_name <<< "$(metadata "$previous_apk")"
test "$current_code" -gt "$previous_code"
test "$(adb shell getprop ro.build.version.sdk)" = 35
adb install "$apk"
verify_version "$current_code" "$current_name"
verify_launch
# Confirm the target declares the install permission and Android can revoke/grant it.
adb shell dumpsys package "$package" > /tmp/ryven-package.txt
grep -Fq android.permission.REQUEST_INSTALL_PACKAGES /tmp/ryven-package.txt
for mode in deny allow default; do
  adb shell cmd appops set "$package" REQUEST_INSTALL_PACKAGES "$mode"
  if [[ "$mode" != default ]]; then
    ops="$(adb shell cmd appops get "$package" REQUEST_INSTALL_PACKAGES)"
    grep -Fq "REQUEST_INSTALL_PACKAGES: $mode" <<< "$ops"
  fi
done
adb uninstall "$package"

adb install "$previous_apk"
verify_version "$previous_code" "$previous_name"
verify_launch
adb shell am force-stop "$package"
adb root
adb wait-for-device

app_dir="/data/user/0/$package"
app_uid="$(adb shell stat -c %u "$app_dir")"
adb shell "mkdir -p '$app_dir/files' && printf '%s' '$marker' > '$app_dir/$fixture' && chown '$app_uid' '$app_dir/$fixture'"
adb shell "test -d '$app_dir/app_webview'"
adb install -r "$apk"
verify_version "$current_code" "$current_name"
test "$(adb shell stat -c %u "$app_dir")" = "$app_uid"
test "$(adb shell cat "$app_dir/$fixture")" = "$marker"
adb shell "test -d '$app_dir/app_webview'"
verify_launch
test "$(adb shell cat "$app_dir/$fixture")" = "$marker"

# Signed-out emulator. Taps must reach the native inbox queue before login,
# including a cold start and subsequent singleTask deliveries.
adb shell pm grant "$package" android.permission.POST_NOTIFICATIONS
adb shell am force-stop "$package"
verify_inbox() {
  local extra="$1" id="$2" expected="$3"
  adb shell am start -W -n "$activity" --es "$extra" "$id"
  for attempt in {1..20}; do
    if adb shell cat "$app_dir/shared_prefs/notificationRoute.xml" 2>/dev/null | grep -Fq ">$expected</string>"; then
      return 0
    fi
    sleep 1
  done
  echo "Missing queued inbox route for $id" >&2
  return 1
}
verify_inbox ryvenNotice "android-v$current_name" "android-v$current_name"
verify_inbox ryvenNotice issue-42 issue-42
adb shell input keyevent KEYCODE_HOME
verify_inbox ryvenNotice update-session update-session
verify_inbox LocalNotficationObject '{}' local
