mkdir -p fotos; adb shell getprop ro.build.type
(for i in 1 2 3 4 5 6 7 8; do sleep 10; adb exec-out screencap -p > fotos/a$i.png; done) &
DEBUG='pw:android*,pw:error' timeout 90 node prueba/mini.mjs 2>&1 | cut -c1-300 | tail -60
adb shell cat /data/local/tmp/chrome-command-line; adb shell 'cat /proc/net/unix | grep -i devtools'
wait
adb shell am force-stop com.android.chrome; adb shell am start -a android.intent.action.VIEW -d about:blank com.android.chrome; sleep 8; adb exec-out screencap -p > fotos/b1.png
adb shell 'cat /proc/net/unix | grep -i devtools'; adb forward tcp:9222 localabstract:chrome_devtools_remote; curl -s -m 5 localhost:9222/json/version
timeout 40 node prueba/mini2.mjs; adb exec-out screencap -p > fotos/b2.png; adb logcat -d | grep -iE 'command-line|devtools|chromium' | tail -20; true
