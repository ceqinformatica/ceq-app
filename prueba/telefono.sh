set -x
adb root; sleep 3; adb wait-for-device
adb shell setprop persist.sys.locale es-US; adb shell setprop persist.sys.timezone America/Asuncion
adb shell setprop sys.boot_completed 0; adb shell stop; sleep 2; adb shell start
for i in $(seq 1 60); do [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ] && break; sleep 2; done; sleep 8
for x in 8080 54321 54324; do adb reverse tcp:$x tcp:$x; done
adb shell settings put global stay_on_while_plugged_in 3; adb shell input keyevent 82
adb shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS
mkdir -p fotos; adb exec-out screencap -p > fotos/telefono.png
export MOTOR=android
if [ "$1" = avisos ]; then DIR=fotos/2-avisos timeout 1500 node prueba/avisos.mjs
else DIR=fotos/3-pantallas timeout 1500 node prueba/pantallas.mjs; DIR=fotos/4-oscuro timeout 800 node prueba/pantallas.mjs oscuro; fi
adb logcat -d | grep -iE 'chromium|FCM|GCM' | tail -40 > logcat.txt
true
