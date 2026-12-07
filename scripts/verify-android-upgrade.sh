#!/usr/bin/env bash
set -euo pipefail

apk=$1
previous_apk=$2
package=xyz.wupard.ryven
activity="$package/.MainActivity"
fixture="files/ryven-upgrade-fixture"
marker="ryven-0.4.5-upgrade-$(date +%s)"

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

test "$(adb shell getprop ro.build.version.sdk)" = 35
adb install "$apk"
verify_version 4006 0.4.6
verify_launch
adb uninstall "$package"

adb install "$previous_apk"
verify_version 4005 0.4.5
verify_launch
adb shell am force-stop "$package"
adb root
adb wait-for-device

app_dir="/data/user/0/$package"
app_uid="$(adb shell stat -c %u "$app_dir")"
adb shell "mkdir -p '$app_dir/files' && printf '%s' '$marker' > '$app_dir/$fixture' && chown '$app_uid' '$app_dir/$fixture'"
adb shell "test -d '$app_dir/app_webview'"
adb install -r "$apk"
verify_version 4006 0.4.6
test "$(adb shell stat -c %u "$app_dir")" = "$app_uid"
test "$(adb shell cat "$app_dir/$fixture")" = "$marker"
adb shell "test -d '$app_dir/app_webview'"
verify_launch
test "$(adb shell cat "$app_dir/$fixture")" = "$marker"
