"""Cuenta cuántos deslizamientos de costado cambian de pestaña, con distintos recorridos, tiempos y puntos de partida."""
import subprocess, time, json
P = 'com.ceqinformatica.app'; D = 210 / 160  # px por punto
CX = (78, 172, 270, 368, 461)
def sh(c): return subprocess.run(['adb', 'shell', c], capture_output=True, text=True, timeout=40).stdout
def pestana():
    r = subprocess.run(['adb', 'exec-out', 'screencap'], capture_output=True).stdout
    w, h = int.from_bytes(r[:4], 'little'), int.from_bytes(r[4:8], 'little'); o = len(r) - w * h * 4
    def luz(cx):
        s = n = 0
        for y in range(1108, 1146, 3):
            for x in range(cx - 26, cx + 26, 3):
                i = o + (y * w + x) * 4; s += r[i] + r[i + 1] + r[i + 2]; n += 1
        return s / n
    v = [luz(c) for c in CX]; return v.index(min(v)), [round(x) for x in v]
def ir(i): sh(f'input tap {CX[i]} 1127'); time.sleep(1.1)
def desl(x, y, dx, dy, ms): return f'input swipe {round(x)} {round(y)} {round(x + dx * D)} {round(y + dy * D)} {ms}'
sh(f'monkey -p {P} -c android.intent.category.LAUNCHER 1'); time.sleep(25)
import re
for _ in range(4):
    sh('uiautomator dump /sdcard/u.xml'); x = sh('cat /sdcard/u.xml')
    m = re.search(r'(?:text|content-desc)="(?:Saltar el recorrido|Cerrar|Don.t allow|No permitir|Saltar)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x)
    if not m: break
    a, b, c, d = map(int, m.groups()); sh(f'input tap {(a + c) // 2} {(b + d) // 2}'); time.sleep(3)
for i in range(5): ir(i); print('pestaña', i, pestana(), flush=True)
res = []
subprocess.run('mkdir -p salida', shell=True)
foto = lambda n: subprocess.run(f'adb exec-out screencap -p > salida/{n}.png', shell=True)
ir(1); sh('input tap 400 377'); time.sleep(3)
for _ in range(3):
    sh('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml'); m = re.search(r'(?:text|content-desc)="(?:Saltar|Cerrar tutorial)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', sh('cat /sdcard/u.xml'))
    if m: a, b, c, d = map(int, m.groups()); sh(f'input tap {(a + c) // 2} {(b + d) // 2}'); time.sleep(2)
time.sleep(2); foto('z1-diagrama')
for k, (x, y, dx, dy, ms) in enumerate([(400, 800, -120, 0, 90), (150, 800, 120, 0, 90), (400, 700, -150, 60, 300), (300, 900, 0, -150, 150)]):
    sh(desl(x, y, dx, dy, ms)); time.sleep(1); print('Diagrama, deslizar', dx, dy, 'en', ms, 'ms: pestaña', pestana()[0], '(1 es quedarse)', flush=True); foto('z2-diagrama-%d' % k)
sh(desl(400, 230, -60, 0, 60)); time.sleep(1.2); print('sobre el título, con el Diagrama abierto: pestaña', pestana()[0], '(2 es pasar)', flush=True)
ir(3); foto('z3-agenda')
for y in (420, 480):
    ir(3); sh(desl(400, y, -60, 0, 60)); time.sleep(1); print('Agenda, a la altura', y, ': pestaña', pestana()[0], flush=True); foto('z4-agenda-%d' % y)
ir(2); sh('input swipe 1 700 300 700 120'); time.sleep(1.5); print('Atrás desde el borde, en Firma: pestaña', pestana()[0], flush=True); foto('z5-borde')
subprocess.run('mkdir -p salida; adb exec-out screencap -p > salida/gesto-final.png', shell=True)
json.dump(res, open('salida/gesto.json', 'w'), ensure_ascii=False)
print('CERRÓ' if not sh('pidof ' + P).strip() else 'sigue abierta')
