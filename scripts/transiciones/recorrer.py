"""Recorre la app de demostración por adb y graba cada transición por separado."""
import os, re, subprocess, time, json, sys
PARCHE = os.environ.get("PARCHE") or ""
RITMO = 4 if PARCHE.endswith('lento') or PARCHE == 'acceso' else 1
P = 'com.ceqinformatica.app'
def sh(*a, t=60):
    return subprocess.run(['adb', 'shell', *a], capture_output=True, text=True, timeout=t).stdout
def pantalla():
    for _ in range(5):
        # Con el emblema de Curie moviéndose no hay volcado: que no quede el de la pantalla de antes.
        sh('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml')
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
    g = subprocess.Popen(['adb', 'shell', 'screenrecord', '--bit-rate', '12000000', '--time-limit', str(6 if RITMO == 1 else 14), f'/sdcard/{nombre}.mp4'])
    time.sleep(1.5); accion(); time.sleep(dur if RITMO == 1 else 7.5)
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
def foto(n, xml=True):
    open(f'salida/{n}.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
    if xml: open(f'salida/{n}.xml', 'w').write(pantalla())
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
if PARCHE == 'acceso':
    time.sleep(6); foto('portada')
    if ir('01-acceso-entrar', r'^Iniciar sesi.n$', ultimo=True): foto('formulario'); ir('02-acceso-volver', r'^Volver$', ultimo=True)
    if ir('03-acceso-crear', r'^Crear cuenta$', ultimo=True): foto('crear'); volver('04-acceso-volver-gesto')
else:
    pid = lambda: sh('pidof ' + P).strip()
    primero = pid()
    en_pestanas = lambda: buscar(r'^M.s$') and buscar(r'^Agenda$')
    def en(pestana):
        """Vuelve hasta ver las pestañas y va a esa, arriba de todo, sin grabar."""
        for _ in range(5):
            if en_pestanas(): break
            if buscar(r'^Google app$|^Chrome$'): sh(f'monkey -p {P} -c android.intent.category.LAUNCHER 1'); time.sleep(6); continue
            atras(); time.sleep(2.5)
        else: print('NO VOLVIÓ A LAS PESTAÑAS', flush=True); foto('perdida-%d' % len(datos))
        p = buscar(pestana, ultimo=True)
        if p: toque(p)(); time.sleep(3)
        for _ in range(3): sh('input swipe 270 400 270 1000 150')
        time.sleep(1)
    def ver(nombre, patron, *hijos, boton=False, ultimo=False, gesto=False, llave=False):
        """Abre, saca una foto, hace lo mismo con lo de adentro y vuelve (con el botón, o con Atrás)."""
        if not ir(nombre, patron, ultimo=ultimo, llave=llave): return
        foto(nombre)
        for h in hijos: h()
        if boton:
            b = buscar(r'^(Volver|Cerrar|Cerrar perfil)$', ultimo=True)
            if b: grabar(nombre + '-vuelta', toque(b)); time.sleep(1.5); return
        volver(nombre + '-vuelta')
    def solo(nombre, patron, ultimo=False, llave=False):
        """Toca algo que cambia dentro de la misma pantalla."""
        if ir(nombre, patron, ultimo=ultimo, llave=llave): foto(nombre)
    def y(f, *a, **k): return lambda: f(*a, **k)
    # Curie va por lugar en la pantalla: su emblema se mueve y no deja leerla.
    def cu(nombre, x, y, dur=2.6, espera=4):
        grabar(nombre, toque((x, y)), dur); time.sleep(espera); foto(nombre, xml=False)
    def preguntar(nombre, palabra):
        toque((230, 1136))(); time.sleep(3); foto(nombre + '-teclado', xml=False)
        sh('input text ' + palabra); time.sleep(1.5)
        grabar(nombre, lambda: sh('input keyevent 66'), 4.5)
        if 'mInputShown=true' in sh('dumpsys input_method'): atras(); time.sleep(2)
        foto(nombre, xml=False)
    def curie():
        cu('40-curie-pregunta', 270, 580, 4.5)
        preguntar('40b-curie-segunda', 'finales'); preguntar('40c-curie-tercera', 'parciales')
        cu('41-curie-nuevo', 420, 178)
        cu('42-curie-historial', 484, 178)
        p = buscar(r'clases tengo hoy.*\. ')
        print('EN EL HISTORIAL', p, flush=True)
        if p: cu('42b-curie-elegido', 200, p[1]); foto('42b-curie-elegido-despues', xml=False)
    INI, CAR, FIR, AGE, MAS = r'^Inicio$', r'^Mi carrera$', r'^Firma$', r'^Agenda$', r'^M.s$'
    parte = os.environ.get('PARTE', 'a')
    if parte == 'a':
        en(CAR); ver('03-ealu', r'^Importar EALU$', boton=True)
        en(CAR); solo('04-gestionar', r'^Gestionar$'); solo('05-gestionar-listo', r'^Listo$')
        en(CAR); solo('06-buscar', r'^Buscar$'); solo('07-buscar-cerrar', r'^Limpiar$')
        en(CAR); ver('08-estadisticas', r'^Ver promedio y estad', boton=True)
        A = r'^Asistencia\.'
        en(CAR); ver('10-materia', r'^Qu.mica Anal.tica I,', y(solo, '11-materia-final', r'^Final$'), y(solo, '12-materia-parciales', r'^Parciales y firma$'),
            y(solo, '13-asistencia', A), y(solo, '13b-asistencia-cierra', A), y(solo, '13c-asistencia-reabre', A), y(solo, '13d-asistencia-cierra', A), y(solo, '13e-asistencia-reabre', A),
            y(solo, '14-requisitos-materia', r'^Prerrequisitos y qu'))
        en(CAR); ver('15-materia-general', r'^Qu.mica General I,', boton=True)
        en(CAR); ver('15b-materia-aprobada', r'^Biolog', boton=True)
        en(CAR); solo('01-diagrama', r'^Diagrama$')
        for _ in range(3):
            p = buscar(r'^(Cerrar tutorial|Saltar)$')
            if not p: break
            toque(p)(); time.sleep(3)
        solo('02-materias', r'^Materias$', ultimo=True); solo('02b-diagrama', r'^Diagrama$', ultimo=True); solo('02c-materias', r'^Materias$', ultimo=True)
    elif parte == 'b':
        en(FIR); solo('16-firma-requisitos', r'^Requisitos$'); solo('17-firma-requisitos-cerrar', r'^Requisitos$')
        en(FIR); ver('18-calculadora', r'(?i)calculadora', boton=True)
        en(FIR); ver('19-firma-materia', r'^Fisicoqu.mica I:', y(ver, '19b-ver-finales', r'^Ver finales de esta materia$', boton=True), boton=True)
        en(AGE); solo('20-fechas', r'^Fechas$'); solo('21-horario', r'^Horario$'); solo('22-semana', r'^Semana$'); solo('23-por-dia', r'^Por d.a$')
        ver('24-hoja-clase', r'^Agregar clase$', ultimo=True, boton=True)
        en(AGE); solo('25-fechas', r'^Fechas$')
        ver('26-finales-fechas', r'^Fechas de finales', y(solo, '27-toda-la-carrera', r'^Toda la carrera$'), boton=True)
        en(AGE); ver('29-calendario', r'^Calendario acad.mico', y(solo, '30-calendario-chip', r'^(Finales|Feriados|Ex.menes)$'), boton=True)
        en(MAS); ver('31-carnet', r'^Mostrar mi c.digo QR', boton=True)
        en(MAS); ver('32-avisos', r'^Avisos$', y(ver, '33-aviso', r'^Inscripciones a ex', boton=True), boton=True)
        en(MAS); ver('34-tramites', r'^Tr.mites$', y(ver, '35-tramite', r'^(Constancia|Certificado|Homologaci|Solicitud|Revisi)', boton=True), boton=True)
        en(MAS); ver('36-tutorias', r'^Tutor.as$', y(solo, '37-ofrezco', r'^Ofrezco clases$'), boton=True)
        en(MAS); ver('38-hoja-sugerencias', r'^Sugerencias$', boton=True)
        en(MAS); ver('38b-contactos', r'(?i)contactos', boton=True)
    elif parte == 'm':
        for v in ('1', '2') if RITMO == 1 else ('1',):
            en(CAR); ver('m%s-carrera' % v, r'^Qu.mica Anal.tica I,'); en(CAR); ver('m%s-aprobada' % v, r'^Biolog', boton=True)
            en(FIR); ver('m%s-firma' % v, r'^Fisicoqu.mica I:', boton=True)
    elif parte == 'p':
        en(MAS); ver('38b-contactos', r'^(Representantes|Representaci.n|Comisi.n|Facultad)', y(solo, '38c-contactos-abre', r'(?i)^(consejo|directiv|cr|labor)'), boton=True)
        en(FIR); ver('80-firmada', r'^F.sica II: con firma', y(solo, '81-final', r'^Final$'), y(ver, '82-registrar', r'^Registrar un final', boton=True), boton=True)
        en(MAS); ver('83-tutorias', r'^Tutor.as$', y(ver, '84-tutor', r'(?i)^(m.s opciones|opciones|reportar)', boton=True), boton=True)
        filas = ['Avisos', 'Notificaciones', 'Ventanas flotantes', 'Tutor.as', 'Encuestas', 'Sugerencias', 'Estudiantes registrados', 'Admins', 'Cuentas suspendidas', 'Socios y carnets', 'Revisar solicitudes', 'Consultar vigencia', 'Carreras y planes', 'Reglamento', 'Homologaciones', 'Materias por revisar', 'Horarios de clases', 'Horarios de finales', 'Calendario acad', 'Personalizar la app', 'Textos de la app', 'Contactos y buz', 'Gu.a de tr', 'Historial de cambios', 'Asistente de reg']
        en(INI); ver('90-perfil', r'^Abrir mi perfil$', y(ver, '91-panel', r'^Panel del CEQ', *[y(ver, '92-%02d' % i, '^' + f, boton=True) for i, f in enumerate(filas)], boton=True), boton=True)
    elif parte == 'd':
        en(FIR); ver('18-calculadora', r'^Calcular$', boton=True)
        en(MAS); ver('38b-contactos', r'(?i)representa|contacto', boton=True)
        PER = r'^Abrir mi perfil$'
        en(INI); ver('46c-perfil', PER, y(ver, '52-terminos', r'^T.rminos', boton=True), y(ver, '53-privacidad', r'^Pol.tica', boton=True), y(ver, '54-cerrar-sesion', r'^Cerrar sesi.n'),
            y(ver, '55-panel', r'^Panel del CEQ', y(ver, '55b-panel-avisos', r'^(Avisos|Socios|Tr.mites)', boton=True), boton=True), boton=True)
        en(CAR); ver('10b-materia', r'^Qu.mica Anal.tica I,', y(ver, '61-apunte-agregar', r'^. Agregar$|^Agregar$', boton=True), y(ver, '62-apuntes-todos', r'^Ver todos', boton=True),
            y(ver, '63-estado', r'^Cursando|^Estado', boton=True), y(ver, '64-parcial', r'^Segundo parcial', boton=True), y(ver, '65-agregar-evaluacion', r'^Agregar evaluaci', boton=True),
            y(solo, '66-final', r'^Final$'), y(ver, '67-registrar', r'(?i)^registrar', boton=True))
        en(AGE); ver('68-clase', r'^Qu.mica Anal.tica I', boton=True)
        en(AGE); solo('69-fechas', r'^Fechas$'); ver('70-evento', r'^Segundo parcial', boton=True)
        en(MAS); ver('71-tutorias', r'^Tutor.as$', y(solo, '72-virtual', r'^Virtual$'), y(ver, '73-tutor', r'^Luc.a', boton=True), boton=True)
        en(MAS); ver('77-carnet', r'^Mostrar mi c.digo QR', y(solo, '78-carnet-a-sugerencias', r'^Preguntar al CEQ$'), boton=True)
        en(INI); solo('74-pestana-carrera', r'^Mi carrera$', ultimo=True); solo('75-pestana-agenda', r'^Agenda$', ultimo=True); solo('76-pestana-inicio', r'^Inicio$', ultimo=True)
    else:
        en(INI)
        p = buscar(r'^Preguntale a Curie$')
        if p: cu('39-curie-abre', *p); curie(); volver('39-curie-vuelta')
        en(INI); ver('44-tutorias-inicio', r'^Tutor.as$', boton=True)
        en(INI); ver('45b-cargar-puntaje', r'^Cargar puntaje$', boton=True)
        PER = r'^Abrir mi perfil$'
        en(INI); ver('46-perfil', PER, y(ver, '47-agregar-carrera', r'^Agregar otra carrera', boton=True), y(ver, '48-cambiar-plan', r'^Cambiar carrera o plan', boton=True), y(ver, '49-progreso', r'^Mi progreso acad', boton=True), y(ver, '51-glosario', r'^Glosario', boton=True), y(ver, '52-terminos', r'^T.rminos', boton=True), y(ver, '53-privacidad', r'^Pol.tica|^Privacidad', boton=True), y(ver, '54-cerrar-sesion', r'^Cerrar sesi.n'), boton=True)
        en(INI); ver('46b-perfil', PER, y(ver, '50-pin', r'^PIN de la app$', boton=True, llave=True), boton=True)
        en(INI); ver('55-panel', r'(?i)^(panel del ceq|administrar)', boton=True)
        en(INI)
        if ir('56-perfil-para-oscuro', PER): solo('57-modo-oscuro', r'^Modo oscuro$', llave=True)
        en(CAR); ver('58-materia-oscuro', r'^Qu.mica Anal.tica I,', boton=True)
        en(AGE); ver('60-hoja-oscuro', r'^Agregar clase$', ultimo=True, boton=True)
    foto('final')
    print('¿SE COLGÓ?', 'no' if pid() == primero else 'SÍ', primero, pid(), flush=True)
json.dump(datos, open('salida/datos.json', 'w'), indent=1, ensure_ascii=False)
open('salida/log.txt', 'w').write(sh('logcat -d -s ReactNativeJS AndroidRuntime'))
print(open('salida/log.txt').read()[-1500:])
