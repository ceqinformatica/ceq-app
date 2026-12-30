"""Recorre la app de demostración por adb y graba cada transición por separado."""
import re, subprocess, time, json, sys
P = 'com.ceqinformatica.app'
def sh(*a, t=60):
    return subprocess.run(['adb', 'shell', *a], capture_output=True, text=True, timeout=t).stdout
def pantalla():
    for _ in range(5):
        sh('uiautomator dump /sdcard/u.xml')
        x = sh('cat /sdcard/u.xml')
        if '<node' in x: return x
        time.sleep(1)
    return ''
def nodos(x):
    for m in re.finditer(r'<node [^>]*>', x):
        n = m.group(0); g = lambda k: (re.search(k + r'="([^"]*)"', n) or [None, ''])[1]
        b = list(map(int, re.findall(r'\d+', g('bounds'))))
        if len(b) == 4 and b[2] > b[0] and b[3] > b[1]: yield g('text'), g('content-desc'), b
def buscar(patron, x=None, ultimo=False):
    x = x or pantalla(); r = [n for n in nodos(x) if re.search(patron, n[0]) or re.search(patron, n[1])]
    if not r: return None
    b = r[-1 if ultimo else 0][2]; return (b[0] + b[2]) // 2, (b[1] + b[3]) // 2
datos = []
def grabar(nombre, accion, dur=2.6):
    """Graba, ejecuta la acción a los 0,8 s y guarda video y cuadros medidos."""
    sh('dumpsys gfxinfo ' + P + ' reset')
    g = subprocess.Popen(['adb', 'shell', 'screenrecord', '--bit-rate', '12000000', '--time-limit', '6', f'/sdcard/{nombre}.mp4'])
    time.sleep(1.5); accion(); time.sleep(dur)
    sh('pkill -2 screenrecord'); g.wait(timeout=20); time.sleep(.6)
    subprocess.run(['adb', 'pull', f'/sdcard/{nombre}.mp4', f'salida/{nombre}.mp4'], capture_output=True)
    i = sh('dumpsys gfxinfo ' + P); open(f'salida/{nombre}.txt', 'w').write(sh('dumpsys gfxinfo ' + P + ' framestats'))
    m = lambda k: (re.search(k + r': ([\d.]+)', i) or [None, '?'])[1]
    d = dict(nombre=nombre, cuadros=m('Total frames rendered'), lentos=m('Janky frames'), p50=m('50th percentile'), p90=m('90th percentile'), p99=m('99th percentile'))
    datos.append(d); print(d, flush=True)
def toque(p): return lambda: sh(f'input tap {p[0]} {p[1]}')
def ir(nombre, patron, dur=2.6, ultimo=False, espera=1.5, llave=False):
    p = None
    for _ in range(6):
        x = pantalla(); p = buscar(patron, x, ultimo or llave)
        # Que no quede debajo de la barra de abajo ni a medio salir.
        if p and (ultimo or 90 < p[1] < 1010): break
        p = None
        if ultimo: time.sleep(1); continue
        sh('input swipe 270 800 270 450 400'); time.sleep(1.2)
    if not p:
        print('NO ESTÁ', patron, [(a or b)[:30] for a, b, _ in nodos(x) if len(a or b) > 1][-45:], flush=True); foto('falta-' + nombre); return False
    grabar(nombre, toque(p), dur); time.sleep(espera); return True
def foto(n):
    open(f'salida/{n}.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
    open(f'salida/{n}.xml', 'w').write(pantalla())
atras = lambda: sh('input keyevent 4')
sh(f'monkey -p {P} -c android.intent.category.LAUNCHER 1'); time.sleep(25)
for _ in range(4):
    p = buscar(r'^(Saltar el recorrido|Cerrar|Don.t allow|No permitir)$')
    if not p: break
    toque(p)(); time.sleep(3)
foto('inicio')
def tab(nombre, patron): return ir(nombre, patron, ultimo=True)
def volver(nombre):
    grabar(nombre, atras); time.sleep(1.5)
tab('01-tab-inicio-carrera', r'^Mi carrera$'); foto('carrera')
if ir('02-abrir-materia', r'^Qu.mica Anal.tica I,'):
    foto('materia'); ir('03-volver-boton', r'^Volver$', ultimo=True)
    if ir('04-abrir-materia-otra-vez', r'^Qu.mica Anal.tica I,'): volver('05-volver-gesto')
tab('06-tab-carrera-mas', r'^M.s$'); foto('mas')
tab('07-tab-mas-inicio', r'^Inicio$')
tab('08-tab-agenda', r'^Agenda$'); foto('agenda')
if ir('09-abrir-hoja', r'^Agregar clase$', ultimo=True): foto('hoja'); volver('10-cerrar-hoja')
if ir('11-abrir-perfil', r'^Abrir mi perfil$', ultimo=True): foto('perfil'); volver('12-volver-perfil')
tab('13-tab-firma', r'^Firma$'); foto('firma')
if ir('14-abrir-parciales', r'Fisicoqu.mica I'): foto('parciales'); volver('15-volver-parciales')
grabar('16-deslizar-pestana', lambda: sh('input swipe 460 600 90 600 450')); time.sleep(1.5)
tab('17-tab-mas', r'^M.s$')
if ir('18-abrir-tramites', r'^Tr.mites|Ver todo'): foto('tramites'); volver('19-volver-tramites')
if ir('20-perfil', r'^Abrir mi perfil$', ultimo=True) and ir('21-tema-oscuro', r'^Modo oscuro', llave=True): foto('oscuro'); ir('22-tema-claro', r'^Modo oscuro', llave=True)
json.dump(datos, open('salida/datos.json', 'w'), indent=1, ensure_ascii=False)
open('salida/log.txt', 'w').write(sh('logcat -d -s ReactNativeJS AndroidRuntime'))
print(open('salida/log.txt').read()[-1500:])
