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
print('--- abrir materias', flush=True)
def nodos():
    sh('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml'); return [(html.unescape(a or b), (int(x1) + int(x2)) // 2, (int(y1) + int(y2)) // 2) for a, b, x1, y1, x2, y2 in re.findall(r'text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', sh('cat /sdcard/u.xml'))]
def donde():
    n = [t for t, _, _ in nodos()]; return ('materia: ' + next((t for t in n if re.match(r'(Qu|Mat|F.s|Bio|Est|Sem)', t)), '?')) if any('Parciales y firma' in t for t in n) else 'Mi carrera' if any(t.startswith('Mis materias') or 'nivel' in t for t in n) else 'otra: ' + '|'.join(n[:4])
ir(1); sh(desl(270, 900, 0, -330, 300)); time.sleep(1.5)
filas = [f for f in nodos() if re.match(r'^(Qu.mica|Matem|F.sica|Biolog|Estad).*,', f[0]) and 300 < f[2] < 1000]
print([f[0][:30] for f in filas], flush=True)

def toque(x, y):
    a = E(3, 0x2f, 0) + E(3, 0x39, 7) + E(3, 0x35, int(x / 540 * tope)) + E(3, 0x36, int(y / 1200 * tope)) + E(3, 0x3a, 600) + E(0, 0, 0); b = E(3, 0x39, -1) + E(0, 0, 0)
    return f"print -n '{oct_(a)}' >&3; sleep .04; print -n '{oct_(b)}' >&3\n"
MS = 'n=$EPOCHREALTIME; echo $(( (${n%.*}-${a%.*})*1000 + (1${n#*.} - 1${a#*.})/1000 ))\n'
if len(filas) >= 2:
    a, b = filas[0], filas[1]
    for s1, s2 in [('.12', '.03'), ('.2', '.1'), ('.3', '.1'), ('.3', '.2'), ('.6', '.1'), ('.6', '.25')]:
        for v in range(4):
            open('/tmp/g.sh', 'w').write(f'exec 3>{dev}\n' + toque(a[1], a[2]) + 'a=$EPOCHREALTIME\n' + f'sleep {s1}; input keyevent 4\n' + MS + f'sleep {s2}\n' + MS + toque(b[1], b[2]))
            subprocess.run(['adb', 'push', '/tmp/g.sh', '/data/local/tmp/g.sh'], capture_output=True)
            ms = sh('sh /data/local/tmp/g.sh 2>&1').split(); time.sleep(1.6)
            print('entrar, volver y tocar otra enseguida; Atrás y toque a los ms', ms, donde()[:30], '| tenía que abrir', b[0][:12], flush=True)
            for _ in range(3):
                if donde() == 'Mi carrera': break
                sh('input keyevent 4'); time.sleep(1.2)
subprocess.run('mkdir -p salida; adb exec-out screencap -p > salida/gesto-final.png', shell=True)
json.dump([], open('salida/gesto.json', 'w'), ensure_ascii=False)
print('CERRÓ' if not sh('pidof ' + P).strip() else 'sigue abierta')
