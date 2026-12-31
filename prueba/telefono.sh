set -x
for x in 8080 54321 54324; do adb reverse tcp:$x tcp:$x; done
adb shell settings put global stay_on_while_plugged_in 3
adb shell pm list packages | grep -iE 'chrome|gms|vending'
export MOTOR=android
DIR=fotos/2-avisos timeout 1100 node prueba/avisos.mjs
DIR=fotos/3-pantallas timeout 1300 node prueba/pantallas.mjs
DIR=fotos/4-oscuro timeout 700 node prueba/pantallas.mjs oscuro
adb logcat -d | grep -iE 'chromium|FCM|GCM' | tail -40 > logcat.txt
true
