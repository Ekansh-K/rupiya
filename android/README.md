# Rupiya for Android

The APK contains the exported Next.js screens, fonts and images. Android WebView serves them from the package. The ledger and preferences live in the app’s own storage, separate from Chrome. Uninstalling the app clears its local data.

The UI works without a laptop. Voice recognition depends on Android’s installed recognizer. Expense processing, Firewall, scans and other API features need internet access to https://rupiya-pi.vercel.app. Keep Sarvam credentials on the server.

## Install

Use JDK 17, Android SDK 35, Node.js and the repository’s npm dependencies. From the project root, run the following with one USB debugging device connected.

```powershell
npm ci
./android/setup-gemini.ps1
```

Use `-Serial` with the ID from `adb devices` to select a specific device. The script builds and installs the debug APK without port forwarding. Disconnect USB after installation. A normal app launch opens onboarding or resumes the last screen.

To build without installing, run `android\gradlew.bat -p android assembleDebug lintDebug`. The APK is in `android/build/outputs/apk/debug/`. Gradle exports the UI to `out/` before packaging. Run the web and Android builds separately because Next.js uses the same build cache.

## Voice expenses

Set Gemini as the phone’s assistant and enable Hey Google and Voice Match. From the unlocked home screen, say “Hey Google, open Rupiya.” Wait for the microphone, then say “I spent 80 rupees on tea.” The Log expense widget and launcher shortcut also start dictation.

Rupiya opens Family. A clear purchase with one numeric amount that matches the server result saves under Self. Undo removes the entry and restores the note for editing. Multiple amounts, missing amounts and mismatches stay editable. If the network fails, retry from the open form. An external text intent only opens a draft.

## Smoke test

1. Open the launcher icon and complete or skip onboarding. Check Home, X-Ray, Firewall and Family.
2. Launch through Gemini and dictate a sample. Verify the receipt and one feed entry. Tap Undo and check that the draft returns.
3. Say “I bought 2 teas for 80 rupees.” Check that the app asks for review. Cancel another dictation and verify that no entry appears.
4. Save a sample, reopen the app and verify the entry appears once. Test with USB unplugged.

Gemini’s [open app command](https://support.google.com/android/answer/15235441?hl=en) does not need Play Console registration. The optional custom Assistant phrases in shortcuts.xml require separate Google configuration.
