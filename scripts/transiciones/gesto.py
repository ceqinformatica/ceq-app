"""Cuenta cuántos deslizamientos de costado cambian de pestaña, con distintos recorridos, tiempos y puntos de partida."""
import subprocess, time, json, re, html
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
def ir(i):
    for _ in range(3):
        v = sorted(pestana()[1])
        if v[0] < 520 and v[1] > 600: break
        print('   (quedó abierto lo que se tocó: vuelvo)', flush=True); sh('input keyevent 4'); time.sleep(1.2)
    sh(f'input tap {CX[i]} 1127'); time.sleep(1.1)
def desl(x, y, dx, dy, ms): return f'input swipe {round(x)} {round(y)} {round(x + dx * D)} {round(y + dy * D)} {ms}'
sh(f'monkey -p {P} -c android.intent.category.LAUNCHER 1'); time.sleep(25)
import re
for _ in range(4):
    sh('uiautomator dump /sdcard/u.xml'); x = sh('cat /sdcard/u.xml')
    m = re.search(r'(?:text|content-desc)="(?:Saltar el recorrido|Cerrar|Don.t allow|No permitir|Saltar)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x)
    if not m: break
    a, b, c, d = map(int, m.groups()); sh(f'input tap {(a + c) // 2} {(b + d) // 2}'); time.sleep(3)

import struct
subprocess.run(['adb', 'root'], capture_output=True); time.sleep(5); subprocess.run(['adb', 'wait-for-device'], timeout=40)
dev = None; tope = 32767
for b in sh('getevent -p').split('add device')[1:]:
    if re.search(r'name:\s+"virtio_input_multi_touch_1"', b): dev = re.search(r'(/dev/input/event\d+)', b).group(1)
E = lambda t, c, v: struct.pack('<qqHHi', 0, 0, t, c, v)
oct_ = lambda e: ''.join('\\0%03o' % x for x in e)
def dedo(puntos, ms):
    """Escribe en la pantalla táctil como un dedo de verdad: un punto cada ms/n. Devuelve cuánto duró, medido adentro."""
    paso = ms / (len(puntos) - 1); g = [f'exec 3>{dev}', 'a=$EPOCHREALTIME']
    for k, (x, y) in enumerate(puntos):
        e = (E(3, 0x2f, 0) + E(3, 0x39, 7) if not k else b'') + E(3, 0x35, int(x / 540 * tope)) + E(3, 0x36, int(y / 1200 * tope)) + (E(3, 0x3a, 600) if not k else b'') + E(0, 0, 0)
        if k: g.append(f'while :; do n=$EPOCHREALTIME; t=$(( (${{n%.*}}-${{a%.*}})*1000000 + 1${{n#*.}} - 1${{a#*.}} )); [ $t -ge {int(k * paso * 1000)} ] && break; done')
        g.append(f"print -n '{oct_(e)}' >&3")
    g += [f"print -n '{oct_(E(3, 0x39, -1) + E(0, 0, 0))}' >&3", 'n=$EPOCHREALTIME; echo $(( (${n%.*}-${a%.*})*1000 + (1${n#*.} - 1${a#*.})/1000 ))']
    open('/tmp/g.sh', 'w').write('\n'.join(g) + '\n'); subprocess.run(['adb', 'push', '/tmp/g.sh', '/data/local/tmp/g.sh'], capture_output=True)
    s = sh('sh /data/local/tmp/g.sh 2>&1').strip(); return int(s) if s.isdigit() else s[:120]
def golpe(x, y, dx, dy, ms):
    n = max(3, round(ms / 9)); return dedo([(x + dx * D * k / n, y + dy * D * k / n) for k in range(n + 1)], ms)
print('pantalla táctil', dev, flush=True)
for i in range(5): ir(i); print('pestaña', i, pestana(), flush=True)
CASOS = [('golpe corto 40 en 50 ms', 40, 0, 50), ('golpe corto 40 en 50 ms, algo torcido', 40, 14, 50), ('golpe 70 en 70 ms', 70, 0, 70), ('golpe 70 en 70 ms, algo torcido', 70, 25, 70),
         ('golpe 120 en 100 ms, torcido', 120, 50, 100), ('normal 100 en 200 ms, algo torcido', 100, 25, 200), ('lento 60 en 500 ms', 60, 0, 500), ('lento 120 en 600 ms, algo torcido', 120, 30, 600)]
LUGARES = {'una tarjeta de la lista': 620, 'un botón': 392}
res = []; N = 3
for nombre, dx, dy, ms in CASOS:
    for lugar, y in LUGARES.items():
        ok = tot = 0; dur = []
        for r in range(N):
            for sentido, x in ((-1, 400), (1, 140)):
                ir(2)
                dur.append(golpe(x, y, sentido * dx, (dy if r % 2 else -dy), ms)); time.sleep(.9)
                p = pestana()[0]; tot += 1; ok += p == 2 - sentido
        res.append((nombre, lugar, ok, tot)); print(f'{ok}/{tot}  {nombre}, sobre {lugar}  {dur}', flush=True)
print('--- no tienen que cambiar')
for nombre, dx, dy, ms in [('vertical 200 en 150 ms', 0, -200, 150), ('vertical torcido 60x160 en 120 ms', 60, -160, 120), ('vertical torcido 60x160 lento', 60, -160, 500), ('roce 7 en 40 ms', 7, 0, 40)]:
    ok = tot = 0
    for r in range(N):
        for s, x in ((-1, 400), (1, 140)):
            ir(2); golpe(x, 800, s * dx, dy, ms); time.sleep(.9); tot += 1; ok += pestana()[0] == 2
    res.append((nombre, 'quedarse', ok, tot)); print(f'{ok}/{tot}  {nombre}: se queda', flush=True)
print('--- seguidos y zonas')
ok = 0
for _ in range(4):
    ir(0)
    for _ in range(3): golpe(420, 700, -90, 0, 80); time.sleep(.35)
    time.sleep(1); p = pestana()[0]; ok += p == 3
    print('tres golpes seguidos desde Inicio: llegó a', p, flush=True)

print('--- toques que resbalan: no tienen que cambiar', flush=True)
for nombre, dx, dy, ms in [('toque que resbala 12 en 25 ms', 12, 0, 25), ('toque que resbala 16 en 30 ms', 16, 3, 30), ('toque que resbala 12 en 80 ms', 12, 0, 80)]:
    ok = tot = 0
    for r in range(N):
        for s, x in ((-1, 400), (1, 140)):
            ir(2); golpe(x, 620, s * dx, dy, ms); time.sleep(.9); v = pestana(); q = v[0]; tot += 1; ok += q == 2 or sorted(v[1])[1] < 600 or min(v[1]) > 520
    res.append((nombre, 'quedarse', ok, tot)); print(f'{ok}/{tot}  {nombre}: se queda', flush=True)

print('--- dedo en arco, escrito directo en la pantalla', flush=True)
def camino(x, y, s, forma, n=14):
    """Arranca de costado y después sube en arco, en puntos."""
    r = []
    for k in range(n + 1):
        u = k / n
        r.append((x + s * forma[0] * D * min(1, u * 1.0 if forma[1] == 0 else (0.30 * min(1, u / .15) + 0.70 * max(0, u - .15) / .85)), y + forma[1] * D * (max(0, u - .15) / .85)))
    return r
if dev:
    for nombre, forma, ms, espera in [('derecho 60, control', (60, 0), 80, 'cambia'), ('arco 75 de costado y 250 para arriba', (75, -250), 180, 'queda'), ('arco 45 de costado y 90 para arriba', (45, -90), 100, 'queda'), ('arco 75 y 250, lento', (75, -250), 450, 'queda'), ('torcido 70 de costado y 40 para arriba', (70, -40), 90, 'cambia')]:
        ok = tot = 0; dur = []
        for r in range(N):
            for s, x in ((-1, 400), (1, 140)):
                ir(2); dur.append(dedo(camino(x, 900, s, forma), ms)); time.sleep(.9); q = pestana()[0]; tot += 1; ok += (q == 2 - s) if espera == 'cambia' else q == 2
        res.append((nombre, espera, ok, tot)); print(f'{ok}/{tot}  {nombre}: {espera}  (ms {dur})', flush=True)

print('--- abrir materias', flush=True)
def nodos():
    sh('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml'); return [(html.unescape(a or b), (int(x1) + int(x2)) // 2, (int(y1) + int(y2)) // 2) for a, b, x1, y1, x2, y2 in re.findall(r'text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', sh('cat /sdcard/u.xml'))]
def donde():
    n = [t for t, _, _ in nodos()]; return ('materia: ' + next((t for t in n if re.match(r'(Qu|Mat|F.s|Bio|Est|Sem)', t)), '?')) if any('Parciales y firma' in t for t in n) else 'Mi carrera' if any(t.startswith('Mis materias') or 'nivel' in t for t in n) else 'otra: ' + '|'.join(n[:4])
ir(1); sh(desl(270, 900, 0, -330, 300)); time.sleep(1.5)
filas = [f for f in nodos() if re.match(r'^(Qu.mica|Matem|F.sica|Biolog|Estad).*,', f[0]) and 300 < f[2] < 1000]
print([f[0][:30] for f in filas], flush=True)
if len(filas) >= 2:
    a, b = filas[0], filas[1]
    for _ in range(3):
        sh(f'input tap {a[1]} {a[2]}; sleep .12; input keyevent 4; sleep .03; input tap {b[1]} {b[2]}'); time.sleep(2); print('entrar, volver y tocar otra enseguida:', donde(), '| tenía que abrir', b[0][:24], flush=True)
        for _ in range(3):
            if donde() == 'Mi carrera': break
            sh('input keyevent 4'); time.sleep(1.2)
    for _ in range(4):
        sh(f'input tap {a[1]} {a[2]} & sleep .11; input tap {a[1]} {a[2]}; wait'); time.sleep(2); d = donde(); sh('input keyevent 4'); time.sleep(1.3); print('doble toque:', d, '| después de un Atrás:', donde(), flush=True)
        for _ in range(3):
            if donde() == 'Mi carrera': break
            sh('input keyevent 4'); time.sleep(1.2)
    sh('date 010203042025.00'); time.sleep(1); print('hora para atrás:', sh('date').strip(), flush=True)
    sh(f'input tap {a[1]} {a[2]}'); time.sleep(2); print('con la hora atrasada abre:', donde(), flush=True)
subprocess.run('mkdir -p salida; adb exec-out screencap -p > salida/gesto-final.png', shell=True)
json.dump(res, open('salida/gesto.json', 'w'), ensure_ascii=False)
print('CERRÓ' if not sh('pidof ' + P).strip() else 'sigue abierta')
