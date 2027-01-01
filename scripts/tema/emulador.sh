#!/bin/bash
# emulador.sh API: prueba en un emulador con qué modo abre la app, cuadro por cuadro.
set -u
API=$1; mkdir -p salida
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm.rules >/dev/null; sudo udevadm control --reload-rules; sudo udevadm trigger --name-match=kvm
SM=$(ls "$ANDROID_HOME"/cmdline-tools/*/bin/sdkmanager | tail -1); AM=$(dirname "$SM")/avdmanager; I="system-images;android-$API;google_apis;x86_64"
(sudo apt-get install -yq ffmpeg; pip install pillow numpy) >/tmp/apt.log 2>&1 &
APT=$!
"$SM" --install emulator platform-tools "$I" </dev/null 2>&1 | tail -2
export ANDROID_AVD_HOME=$HOME/.android/avd; mkdir -p "$ANDROID_AVD_HOME"; echo no | "$AM" create avd -n p -k "$I" -d pixel_6 --force 2>&1 | tail -1
sed -i 's/^hw.lcd.width=.*/hw.lcd.width=540/;s/^hw.lcd.height=.*/hw.lcd.height=1200/;s/^hw.lcd.density=.*/hw.lcd.density=210/' "$ANDROID_AVD_HOME/p.avd/config.ini"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
"$ANDROID_HOME/emulator/emulator" -avd p -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 4096 -cores 4 > /tmp/emulador.log 2>&1 &
timeout 420 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done' || { echo "no arrancó"; tail -20 /tmp/emulador.log; exit 1; }
adb shell settings put global heads_up_notifications_enabled 0
wait $APT; tail -2 /tmp/apt.log
if [ -n "${REPETIR:-}" ]; then python3 scripts/tema/repetir.py "$API" "$REPETIR"; else python3 scripts/tema/probar.py "$API"; fi
