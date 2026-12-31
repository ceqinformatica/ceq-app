set -x
adb shell settings put global hide_error_dialogs 1; sleep 30; adb shell getprop persist.sys.locale; adb shell ping -c 1 -W 5 mtalk.google.com
for x in 8080 54321 54324; do adb reverse tcp:$x tcp:$x; done
adb shell settings put global stay_on_while_plugged_in 3; adb shell input keyevent 82
adb shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS
mkdir -p fotos; adb exec-out screencap -p > fotos/telefono.png
export MOTOR=android
if [ "$1" = avisos ]; then DIR=fotos/2-avisos timeout 2100 node prueba/avisos.mjs
else DIR=fotos/3-pantallas timeout 1500 node prueba/pantallas.mjs; DIR=fotos/4-oscuro timeout 800 node prueba/pantallas.mjs oscuro; fi
adb logcat -d | grep -iE 'chromium|FCM|GCM' | tail -40 > logcat.txt
true
