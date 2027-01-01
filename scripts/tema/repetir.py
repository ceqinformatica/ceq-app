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

def ancho(im, y0, y1):
    """De la P a la Q: cuánto ocupa el título, en puntos de la pantalla de prueba."""
    b = np.median(im[y0 - 20:y0 - 5, 4:60]); c = np.where((np.abs(im[y0:y1] - b) > 45).any(0))[0]
    return int(c[-1] - c[0]) if len(c) > 60 else 0
def titulo_en_carga(f):
    a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-vsync', '0', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], capture_output=True).stdout, np.uint8).reshape(-1, 1200, 540).astype(int)
    v = [ancho(im, 640, 705) for im in a if im[200:215, 8:30].std() < 3 and im[900:1000, 4:536].std() < 4 and abs(im[205, 10] - im[950, 10]) < 6]
    v = [x for x in v if 300 < x < 400]; return v[-1] if v else 0
for sesion in ('con sesión', 'sin sesión'):
    if sesion == 'sin sesión':
        perfil(); tocar('^Cerrar sesi.n$', 10); x = [b for t, d, b in nodos(pantalla()) if re.search('^Cerrar sesi.n$', t or d)]
        b = x[-1]; tap(((b[0] + b[2]) // 2, (b[1] + b[3]) // 2)); time.sleep(4)
    filas = []
    for k in range(12):
        cerrar(); g = subprocess.Popen(['adb', 'shell', 'screenrecord', '--bit-rate', '12000000', '--time-limit', '9', '/sdcard/v.mp4']); time.sleep(1.2); lanzar(); time.sleep(5); sh('pkill -2 screenrecord'); g.wait(timeout=30); time.sleep(.5)
        subprocess.run(['adb', 'pull', '/sdcard/v.mp4', '/tmp/v.mp4'], capture_output=True); s = mira('/tmp/v.mp4'); l = 0
        if sesion == 'sin sesión':
            foto('login-rep'); l = ancho(np.array(Image.open(f'salida/{API}-login-rep.png').convert('L')).astype(int), 478, 545)
        t = [x for x, e in s if e == 'L']; u = [x for x, e in s if e == 'A']
        filas.append((titulo_en_carga('/tmp/v.mp4'), l, round(u[-1] - t[0], 2) if t and u else None))
    print(f'TITULO {APK} api {API} {sesion}: carga {[x[0] for x in filas]} login {[x[1] for x in filas]} de la primera imagen a la carga {[x[2] for x in filas]}', flush=True)
