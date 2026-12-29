# Rupiya for Android

The APK contains the exported Next.js screens, fonts and images. Android WebView serves them from the package. The ledger and preferences live in the app’s own storage, separate from Chrome. Uninstalling the app clears its local data.

The UI works without a laptop. The widget and dashboard use the same microphone and transcription service. Voice transcription, expense processing, Firewall, scans and other API features need internet access to https://rupiya-pi.vercel.app. Keep Sarvam credentials on the server.

## Install

Use JDK 17, Android SDK 35, Node.js and the repository’s npm dependencies. From the project root, run the following with one USB debugging device connected.

```powershell
npm ci
./android/setup-gemini.ps1
```

Use `-Serial` with the ID from `adb devices` to select a specific device. The script builds and installs the debug APK without port forwarding. Disconnect USB after installation. A normal app launch opens onboarding or resumes the last screen.

To build without installing, run `android\gradlew.bat -p android assembleDebug lintDebug`. The APK is in `android/build/outputs/apk/debug/`. Gradle exports the UI to `out/` before packaging. Run the web and Android builds separately because Next.js uses the same build cache.

## Voice expenses

On an unlocked phone with Voice Match enabled, try “Hey Google, open Rupiya.” If the assistant identifies itself to Android, Rupiya opens Expenses. Tap Dictate to start. Otherwise use the Add expense microphone or launcher shortcut. Say “I spent 80 rupees on tea.”

Review the amount, description, category and person in Expenses. Tap Save expense to record it or Cancel to discard it. Voice and external text requests always require confirmation.

In Expenses, tap Add home screen widget and confirm placement in the launcher. The widget starts the same recorder as the dashboard. Speak when the timer starts, then tap Stop and review the draft. Choose Type instead if offline. Saving or cancelling returns to the launcher.

## Smoke test

1. Open the launcher icon and complete or skip onboarding. Check Home, Scanner, Firewall and Expenses.
2. Launch through Gemini and dictate a sample. Confirm the draft and verify one feed entry. Tap Undo and check that the draft returns.
3. Say “I bought 2 teas for 80 rupees.” Check that the app asks for review. Cancel another dictation and verify that no entry appears.
4. Save a sample, reopen the app and verify the entry appears once. Test with USB unplugged.

Gemini’s [open app command](https://support.google.com/android/answer/15235441?hl=en) does not need Play Console registration. The optional custom Assistant phrases in shortcuts.xml require separate Google configuration.
