@echo off
setlocal
set "ADB=adb.exe"
if defined ANDROID_HOME set "ADB=%ANDROID_HOME%\platform-tools\adb.exe"
if not defined ANDROID_HOME if exist "%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe" set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
if not "%~1"=="" set "ADB=%~1"
set "APK=%~dp0app\build\outputs\apk\debug\app-debug.apk"
if not exist "%APK%" (
  echo Build the APK first with gradlew.bat assembleDebug.
  exit /b 1
)
"%ADB%" -d get-state >nul
if errorlevel 1 (
  echo Connect one Android phone, enable USB debugging and approve this computer on the phone.
  exit /b 1
)
"%ADB%" -d install -r "%APK%"
if errorlevel 1 exit /b 1
"%ADB%" -d shell am start -W -n dev.mlteam.baekseokcampus.debug/dev.mlteam.baekseokcampus.CampusActivity
exit /b %errorlevel%
