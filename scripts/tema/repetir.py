"""Abre la app muchas veces y cuenta en cuántas la pantalla de carga se ve, se va y vuelve (un cuadro de la app sola en el medio)."""
import os, re, subprocess, sys, time
import numpy as np
os.environ['PARTE'] = 'nada'; sys.argv = [sys.argv[0], sys.argv[1], sys.argv[2]]
APK = sys.argv[2]; src = open('scripts/tema/probar.py').read().split("N, V = 'apk")[0]; exec(src)
def mira(f):
    a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-vsync', '0', '-vf', 'scale=270:600', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], capture_output=True).stdout, np.uint8).reshape(-1, 600, 270).astype(int)
    i = subprocess.run(['ffmpeg', '-i', f, '-vsync', '0', '-vf', 'showinfo', '-f', 'null', '-'], capture_output=True, text=True).stderr
    ts = [float(x) for x in re.findall(r'pts_time:([\d.]+)', i)]; s = []
    for t, im in zip(ts, a):
        b = np.median(im[500:520])
        if im[90:110, 4:16].std() > 4 or im[480:520, 4:16].std() > 4 or abs(im[90:110, 4:16].mean() - b) > 6: continue
        arriba = (abs(im[228:256, 105:165] - b) > 40).sum() > 20; logo = (abs(im[225:330, 95:175] - b) > 40).sum() > 60
        e = 'A' if arriba else 'L' if logo else '-'
        if not s or s[-1][1] != e: s.append((t, e))
    return s
instalar(f'apk/{APK}/demo.apk'); celular('claro'); lanzar(); time.sleep(9); tocar('Iniciar sesi'); tocar('Continuar con Google'); time.sleep(4); avisos()
for modo in ('tres botones', 'gestos'):
    sh('cmd overlay enable com.android.internal.systemui.navbar.' + ('threebutton' if modo == 'tres botones' else 'gestural')); time.sleep(4); n = 0; v = []
    for k in range(10):
        cerrar(); g = subprocess.Popen(['adb', 'shell', 'screenrecord', '--bit-rate', '12000000', '--time-limit', '9', '/sdcard/v.mp4']); time.sleep(1.2); lanzar(); time.sleep(4.5); sh('pkill -2 screenrecord'); g.wait(timeout=30); time.sleep(.5)
        subprocess.run(['adb', 'pull', '/sdcard/v.mp4', '/tmp/v.mp4'], capture_output=True); s = mira('/tmp/v.mp4'); c = ''.join(e for _, e in s)
        mal = re.search('A[L-]+A', c); n += bool(mal); v.append(' '.join(f'{t:.2f}{e}' for t, e in s))
    print(f'REPETIR {APK} api {API} {modo}: {n} de 10', flush=True); [print('   ', x, flush=True) for x in v]
