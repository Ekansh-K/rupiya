#!/usr/bin/env bash
set -euo pipefail

export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}"
export ANDROID_HOME="$ANDROID_SDK_ROOT"
export PATH="$ANDROID_SDK_ROOT/platform-tools:$PATH"

MODE="${1:-otp}"
API_BASE="${RUPIYA_API_URL:-http://localhost:3000}"

case "$MODE" in
  otp)
    SENDER="VM-HDFCBK"
    ADB_SENDER="5676712"
    SMS_BODY="482913 is your OTP for Rs. 14,999.00 on HDFC Credit Card XX4821 at Myntra Flash Sale. Valid for 5 mins. Do NOT share with anyone."
    ;;
  autopay)
    SENDER="AX-HDFCBK"
    ADB_SENDER="5676712"
    SMS_BODY="Alert: Rs. 499.00 debited from A/c XX4821 via UPI AutoPay Mandate UMRN HDF0009182736 to CultFit Pro Renewal (cultfit@okaxis). Ref 436182910442."
    ;;
  failed_upi)
    SENDER="VM-ICICIB"
    ADB_SENDER="5676766"
    SMS_BODY="ICICI Bank: Rs. 2,450.00 debited from A/c XX9014 for UPI txn to IRCTC Rail Connect (UTR 436199281745) which FAILED at merchant end. Auto-reversal pending."
    ;;
  routine)
    SENDER="JX-SBIUPI"
    ADB_SENDER="9223766"
    SMS_BODY="Dear UPI user A/C X3319 debited by Rs. 120.00 on 26Dec26 transfer to BMRCL Namma Metro Ref No 436177102938 -SBI"
    ;;
  *)
    echo "Usage: $0 [otp|autopay|failed_upi|routine]" >&2
    exit 1
    ;;
esac

echo "=== Rupiya Android SMS Simulator ($MODE) ==="
echo "Sender : $SENDER"
echo "SMS    : $SMS_BODY"

# Step 1: Send simulated SMS to running Rupiya_Pixel Android emulator if connected
if command -v adb >/dev/null 2>&1; then
  EMU_SERIAL="$(adb devices | awk '/^emulator-[0-9]+[[:space:]]+device$/ {print $1; exit}')"
  if [ -n "$EMU_SERIAL" ]; then
    echo "Sending SMS to Android emulator ($EMU_SERIAL)..."
    if adb -s "$EMU_SERIAL" emu sms send "$ADB_SENDER" "$SMS_BODY" >/dev/null 2>&1; then
      echo "Delivered SMS into emulator $EMU_SERIAL."
    else
      echo "Warning: adb emu sms send failed on $EMU_SERIAL; continuing with webhook." >&2
    fi
  else
    echo "No running Android emulator detected — skipping adb emu sms send."
  fi
else
  echo "adb not found in PATH — skipping emulator SMS injection."
fi

# Step 2: POST exact SMS payload to Rupiya live ingestion API
PAYLOAD="$(node -e 'process.stdout.write(JSON.stringify({ sms: process.argv[1], sender: process.argv[2] }))' "$SMS_BODY" "$SENDER")"

echo "Posting to ${API_BASE}/api/ingest/sms ..."
RESPONSE="$(curl -sS -X POST "${API_BASE}/api/ingest/sms" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD")"

echo "$RESPONSE" | node -e '
  const fs = require("node:fs");
  const raw = fs.readFileSync(0, "utf8");
  try {
    console.log(JSON.stringify(JSON.parse(raw), null, 2));
  } catch {
    console.log(raw);
  }
'
