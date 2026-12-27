#!/usr/bin/env bash
set -euo pipefail

export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/jdk-17}"
export ANDROID_SDK_ROOT="$HOME/Android/Sdk"
export ANDROID_HOME="$ANDROID_SDK_ROOT"
export PATH="$JAVA_HOME/bin:$ANDROID_SDK_ROOT/emulator:$ANDROID_SDK_ROOT/platform-tools:$ANDROID_SDK_ROOT/cmdline-tools/latest/bin:$PATH"
export DISPLAY="${DISPLAY:-:1}"

AVD_NAME="Rupiya_Pixel"
TARGET_URL="${1:-http://10.0.2.2:3000}"
LOG_FILE="/tmp/rupiya-android-emulator.log"

if ! command -v emulator >/dev/null 2>&1 || ! command -v adb >/dev/null 2>&1; then
  echo "Error: Android SDK tools not found under $ANDROID_SDK_ROOT" >&2
  exit 1
fi

if ! emulator -list-avds | grep -qx "$AVD_NAME"; then
  echo "Error: AVD '$AVD_NAME' not found. Available AVDs:" >&2
  emulator -list-avds >&2
  exit 1
fi

# Check if an emulator is already running and connected
RUNNING_EMU="$(adb devices | awk '/^emulator-[0-9]+[[:space:]]+(device|offline)/ {print $1; exit}')"

if [ -n "$RUNNING_EMU" ]; then
  echo "Android emulator already running ($RUNNING_EMU)."
else
  EMU_ARGS=(-avd "$AVD_NAME" -gpu auto -no-snapshot-save)

  if [ -r /dev/kvm ] && [ -w /dev/kvm ]; then
    echo "Starting $AVD_NAME with KVM hardware acceleration..."
  else
    echo "Warning: /dev/kvm is not readable/writable; falling back to -no-accel (software emulation)." >&2
    EMU_ARGS+=(-no-accel)
  fi

  nohup emulator "${EMU_ARGS[@]}" >"$LOG_FILE" 2>&1 &
  EMU_PID=$!
  echo "Emulator launched (PID $EMU_PID). Logs: $LOG_FILE"
fi

echo "Waiting for Android device to connect..."
adb wait-for-device

echo "Waiting for Android OS boot to complete..."
until [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ]; do
  sleep 2
done

# Give SystemUI / PackageManager a brief moment on cold boot
sleep 2

echo "Opening $TARGET_URL on $AVD_NAME..."
adb shell am start -a android.intent.action.VIEW -d "$TARGET_URL"

echo "Done! Rupiya should now be open in Android Chrome on $AVD_NAME."
