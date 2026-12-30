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
CASOS = [('golpe corto 40 en 50 ms', 40, 0, 50), ('golpe corto 40 en 50 ms, algo torcido', 40, 14, 50), ('golpe 70 en 70 ms', 70, 0, 70), ('golpe 70 en 70 ms, algo torcido', 70, 25, 70),
         ('golpe 120 en 100 ms, torcido', 120, 50, 100), ('normal 100 en 200 ms, algo torcido', 100, 25, 200), ('lento 60 en 500 ms', 60, 0, 500), ('lento 120 en 600 ms, algo torcido', 120, 30, 600)]
LUGARES = {'una tarjeta de la lista': 620, 'un botón': 392}
res = []; N = 3
for nombre, dx, dy, ms in CASOS:
    for lugar, y in LUGARES.items():
        ok = tot = 0
        for r in range(N):
            for sentido, x in ((-1, 400), (1, 140)):
                ir(2)
                sh(desl(x, y, sentido * dx, (dy if r % 2 else -dy), ms)); time.sleep(.9)
                p = pestana()[0]; tot += 1; ok += p == 2 - sentido
        res.append((nombre, lugar, ok, tot)); print(f'{ok}/{tot}  {nombre}, sobre {lugar}', flush=True)
print('--- no tienen que cambiar')
for nombre, dx, dy, ms in [('vertical 200 en 150 ms', 0, -200, 150), ('vertical torcido 60x160 en 120 ms', 60, -160, 120), ('vertical torcido 60x160 lento', 60, -160, 500), ('roce 7 en 40 ms', 7, 0, 40)]:
    ok = tot = 0
    for r in range(N):
        for s, x in ((-1, 400), (1, 140)):
            ir(2); sh(desl(x, 800, s * dx, dy, ms)); time.sleep(.9); tot += 1; ok += pestana()[0] == 2
    res.append((nombre, 'quedarse', ok, tot)); print(f'{ok}/{tot}  {nombre}: se queda', flush=True)
print('--- seguidos y zonas')
ok = 0
for _ in range(4):
    ir(0)
    for _ in range(3): sh(desl(420, 700, -90, 0, 80)); time.sleep(.35)
    time.sleep(1); p = pestana()[0]; ok += p == 3
    print('tres golpes seguidos desde Inicio: llegó a', p, flush=True)
ir(3); sh(desl(300, 640 - 150, -120, 0, 150)); time.sleep(1); print('sobre los días de la Agenda:', pestana()[0], '(3 es quedarse)')
ir(1); sh('input tap 400 283'); time.sleep(3)
for _ in range(2):
    sh('uiautomator dump /sdcard/u.xml'); m = re.search(r'text="Saltar"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', sh('cat /sdcard/u.xml'))
    if m: a, b, c, d = map(int, m.groups()); sh(f'input tap {(a + c) // 2} {(b + d) // 2}'); time.sleep(2)
sh(desl(400, 800, -150, 0, 150)); time.sleep(1); print('sobre el Diagrama:', pestana()[0], '(1 es quedarse)')
subprocess.run('mkdir -p salida; adb exec-out screencap -p > salida/gesto-final.png', shell=True)
json.dump(res, open('salida/gesto.json', 'w'), ensure_ascii=False)
print('CERRÓ' if not sh('pidof ' + P).strip() else 'sigue abierta')
