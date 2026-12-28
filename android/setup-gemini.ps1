param([string]$Serial)

$ErrorActionPreference = 'Stop'
$adb = if ($env:ANDROID_HOME) {
    Join-Path $env:ANDROID_HOME 'platform-tools/adb.exe'
} else {
    (Get-Command adb).Source
}

if (!$Serial) {
    $phones = @(& $adb devices | ForEach-Object {
        if ($_ -match '^(?!emulator-)(\S+)\s+device$') { $Matches[1] }
    })
    if ($phones.Count -ne 1) {
        throw 'Connect one phone and authorize USB debugging, or specify -Serial from adb devices.'
    }
    $Serial = $phones[0]
}

function Invoke-RupiyaAdb {
    & $adb -s $Serial @args
    if ($LASTEXITCODE -ne 0) { throw "ADB failed on $Serial." }
}

& "$PSScriptRoot/gradlew.bat" -p $PSScriptRoot assembleDebug
if ($LASTEXITCODE -ne 0) { throw 'Android build failed.' }
$userId = (Invoke-RupiyaAdb shell am get-current-user).Trim()
if ($userId -notmatch '^\d+$') { throw 'Could not identify the active Android profile.' }
Invoke-RupiyaAdb install --user $userId -r "$PSScriptRoot/build/outputs/apk/debug/RupiyaVoice-debug.apk"
$launcher = Invoke-RupiyaAdb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p in.rupiya.voice
if (!($launcher -match 'in\.rupiya\.voice/.*ExpenseActivity')) {
    throw 'Android could not find the Rupiya voice launcher.'
}
# Gemini can run inside the Google app without a standalone Gemini package.
$assistant = Invoke-RupiyaAdb shell settings --user $userId get secure assistant
if ($assistant -notmatch '^com\.google\.android\.googlequicksearchbox/') {
    Write-Warning 'Check that Gemini is the active assistant on this device.'
}
Write-Output 'Rupiya is installed. You can disconnect USB. Say "Hey Google, open Rupiya" and wait for the microphone.'
