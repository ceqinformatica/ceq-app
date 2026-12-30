#!/bin/bash
# prueba-emulador.sh CORRIDA_VIEJA CORRIDA_NUEVA
set -u
mkdir -p v n; gh run download "$1" -D v; gh run download "$2" -D n
V=$(find v -name '*.apk'); N=$(find n -name '*.apk'); BT=$(ls -d "$ANDROID_HOME"/build-tools/*/ | sort -V | tail -1)
for a in "$V" "$N"; do
  echo "== $a"; ls -l "$a" | awk '{print $5}'; sha256sum "$a" | cut -c1-64
  "${BT}aapt2" dump badging "$a" | grep -E "^package:|native-code|sdkVersion|targetSdk"
  "${BT}apksigner" verify --print-certs "$a" | grep -E "DN|SHA-256"
  "${BT}aapt2" dump permissions "$a" | sort
done > datos.txt; cat datos.txt
c(){ "${BT}apksigner" verify --print-certs "$1" | grep 'certificate SHA-256'; }
[ "$(c "$V")" = "$(c "$N")" ] && echo "RESULTADO firma: igual" || echo "RESULTADO firma: DISTINTA"
mkdir -p dex && unzip -qo "$N" 'classes*.dex' 'assets/index.android.bundle' -d dex
for p in expo/modules/clipboard expo/modules/intentlauncher; do grep -aql "$p" dex/classes*.dex && echo "RESULTADO $p: está" || echo "RESULTADO $p: FALTA"; done
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm.rules >/dev/null; sudo udevadm control --reload-rules; sudo udevadm trigger --name-match=kvm; ls -l /dev/kvm
SM=$(ls "$ANDROID_HOME"/cmdline-tools/*/bin/sdkmanager | tail -1); AM=$(dirname "$SM")/avdmanager; I="system-images;android-34;google_apis;x86_64"
"$SM" --install emulator platform-tools "$I" </dev/null 2>&1 | tail -3
export ANDROID_AVD_HOME=$HOME/.android/avd; mkdir -p "$ANDROID_AVD_HOME"; echo no | "$AM" create avd -n p -k "$I" -d pixel_6 --force 2>&1 | tail -1
A="$ANDROID_HOME/platform-tools/adb"; "$ANDROID_HOME/emulator/emulator" -avd p -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 4096 > emu.log 2>&1 &
timeout 420 "$A" wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done' && echo "RESULTADO emulador: arrancó" || { echo "RESULTADO emulador: NO arrancó"; tail -20 emu.log; exit 0; }
P=com.ceqinformatica.app
ver(){ "$A" shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; "$A" shell cat /sdcard/u.xml | grep -oE '(text|content-desc)="[^"]+"' | sort -u | head -40; }
abrir(){ "$A" logcat -c; "$A" shell monkey -p $P -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 30; echo "-- pantalla $1"; ver; echo "-- proceso: $("$A" shell pidof $P)"; "$A" logcat -d | grep -E "FATAL EXCEPTION|ReactNativeJS.*(Error|TypeError)|AndroidRuntime: |Unable to load|Cannot find native module" | head -20; "$A" shell pidof $P >/dev/null && ! "$A" logcat -d | grep -q "FATAL EXCEPTION" && echo "RESULTADO abre $1: sí" || echo "RESULTADO abre $1: NO"; }
echo "instala la anterior: $("$A" install "$V" 2>&1 | tail -1)"; abrir vieja; "$A" shell am force-stop $P
"$A" shell dumpsys package $P | grep -E "versionName|versionCode|firstInstallTime|lastUpdateTime"
r=$("$A" install -r "$N" 2>&1 | tail -1); echo "RESULTADO instala encima: $r"
"$A" shell dumpsys package $P | grep -E "versionName|versionCode|firstInstallTime|lastUpdateTime"
abrir nueva; "$A" shell am force-stop $P; abrir nueva-segunda-vez
"$A" logcat -d | grep ReactNativeJS | head -20
