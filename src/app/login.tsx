import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Easing, Keyboard, LayoutAnimation, PixelRatio, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BotonProveedor } from '../components/BotonProveedor';
import { EnlacesLegales } from '../components/EnlacesLegales';
import { Aparecer, movimientoReducido } from '../components/movimiento';
import { Resorte, Sacudir } from '../components/AnimacionesAcceso';
import { TextosArranque } from '../components/Arranque';
import { OndasBorde } from '../components/CabeceraOndas';
import { LogoAcceso } from '../components/LogoAcceso';
import { Boton, Campo, EvitaTeclado, Mensaje, s, useBarraEstado } from '../components/ui';
import { NOMBRE_PROVEEDOR, problemaRegistro, type ModoAcceso, type Proveedor } from '../lib/acceso';
import { entrarConCorreo, entrarConGoogle, entrarConMicrosoft, pedirRecuperarClave, proveedoresDisponibles, reenviarConfirmacion, registrarseConCorreo } from '../lib/auth';
import { CORREO_SIN_CONFIRMAR } from '../lib/errores-acceso';
import { CLAVE_MINIMA, correoValido } from '../lib/recuperacion';
import { supabaseConfigurado } from '../lib/supabase';
import { colores, crearEstilos, espacio, fondos, fuentes } from '../tema';
import { useTema } from '../context/TemaProvider';

const ENTRAR_CON: Record<Proveedor, () => Promise<string | null>> = { google: entrarConGoogle, microsoft: entrarConMicrosoft };

/**
 * Acceso. Siempre empieza en la portada (Iniciar sesión / Crear cuenta). Es un solo escenario que se
 * transforma: el fondo del arranque se encoge hasta ser la cabecera de ondas, el logo viaja y cambia de
 * tamaño, y el título de la portada pasa a ser el del formulario. En cada formulario, abajo, las cuentas
 * habilitadas (Google; Microsoft si se activa).
 */
export default function Login() {
  useTema();
  // Íconos oscuros: arriba hay una cabecera celeste muy clara con ondas.
  useBarraEstado('dark');
  const insets = useSafeAreaInsets();
  const [modo, setModo] = useState<ModoAcceso>('portada');
  // Modo real al instante (el estado llega un dibujo después): las respuestas tardías lo consultan.
  const modoRef = useRef<ModoAcceso>('portada');
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [tecladoAbierto, setTecladoAbierto] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setTecladoAbierto(true));
    const b = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setTecladoAbierto(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  // Un solo "escenario" continuo, sin cortes entre pantallas: 0 = cuadro del arranque, 1 = portada,
  // 2 = formulario. El fondo del arranque se encoge hasta ser la cabecera de ondas, el logo viaja y cambia
  // de tamaño, y el título de la portada pasa a ser el del formulario. Todo sale de interpolar este valor.
  const esc = useRef(new Animated.Value(0)).current;
  /** La portada ya terminó de armarse: recién ahí se pueden tocar sus botones. */
  const [portadaLista, setPortadaLista] = useState(false);
  /** Último formulario abierto: sigue en pantalla mientras la hoja se va al volver a la portada. */
  const [modoForm, setModoForm] = useState<Exclude<ModoAcceso, 'portada'>>('entrar');
  // true mientras se transforma el escenario: un segundo toque no corta la animación a la mitad.
  const animando = useRef(false);
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
      esc.stopAnimation();
    };
  }, [esc]);
  const { height: alto, width: ancho } = useWindowDimensions();
  // Alto donde el arranque dibuja el logo (bloque centrado: logo + textos).
  const logo0 = alto / 2 - 96;
  // Del cuadro del arranque (idéntico al que se estaba viendo) a la portada.
  useEffect(() => {
    if (movimientoReducido()) {
      esc.setValue(1);
      setPortadaLista(true);
      return;
    }
    const t = setTimeout(() => {
      Animated.timing(esc, { toValue: 1, duration: 900, easing: Easing.bezier(0.32, 0.72, 0, 1), useNativeDriver: Platform.OS !== 'web' }).start(() => {
        if (vivo.current) setPortadaLista(true);
      });
    }, 250);
    return () => clearTimeout(t);
  }, [esc]);
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [repetida, setRepetida] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [cargando, setCargando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  /** Creó la cuenta y falta abrir el enlace del correo. */
  const [porConfirmar, setPorConfirmar] = useState(false);
  /** Segundos que faltan para poder reenviar el correo de confirmación (0 = ya se puede). */
  const [esperaReenvio, setEsperaReenvio] = useState(0);
  useEffect(() => {
    if (esperaReenvio <= 0) return;
    const t = setTimeout(() => setEsperaReenvio((n) => Math.max(0, n - 1)), 1000);
    return () => clearTimeout(t);
  }, [esperaReenvio]);
  /** Igual para el enlace de recuperar la contraseña: se muestra cuánto falta para pedir otro. */
  const [esperaRecuperar, setEsperaRecuperar] = useState(0);
  /** A qué correo se pidió el último enlace y si salió: la espera y "Pedir otro enlace" son de ese correo. */
  const [pedidoRecuperar, setPedidoRecuperar] = useState<{ correo: string; enviado: boolean } | null>(null);
  useEffect(() => {
    if (esperaRecuperar <= 0) return;
    const t = setTimeout(() => setEsperaRecuperar((n) => Math.max(0, n - 1)), 1000);
    return () => clearTimeout(t);
  }, [esperaRecuperar]);
  const normalizarCorreo = (c: string) => c.trim().toLowerCase();
  const esMismoPedido = pedidoRecuperar?.correo === normalizarCorreo(correo);
  const esperaVisible = esMismoPedido ? esperaRecuperar : 0;
  const yaPidioEnlace = esMismoPedido && pedidoRecuperar!.enviado;
  const reenviar = async () => {
    // Un minuto entre envíos: Supabase limita los correos y así no se gasta el cupo con toques repetidos.
    setEsperaReenvio(60);
    await ejecutar('reenviar', () => reenviarConfirmacion(correo), `Te volvimos a mandar el correo a ${correo.trim()}. Abrí el enlace desde este celular. Revisá también la carpeta de spam.`);
  };
  // Otro correo: lo de confirmar era para el anterior.
  useEffect(() => {
    setPorConfirmar(false);
    setError((e) => (e === CORREO_SIN_CONFIRMAR ? null : e));
  }, [correo]);
  const [proveedores, setProveedores] = useState<Proveedor[]>(['google']);
  // Solo se nombran las cuentas que de verdad tienen botón (Microsoft está pendiente).
  const conOtras = proveedores.map((p) => NOMBRE_PROVEEDOR[p]).join(' o ');

  useEffect(() => {
    let activo = true;
    proveedoresDisponibles().then((p) => activo && setProveedores(p));
    return () => {
      activo = false;
    };
  }, []);

  /** Cuenta los fallos reales (no el tecleo): hace sacudir el formulario. */
  const [intentosError, setIntentosError] = useState(0);

  const ejecutar = async (clave: string, accion: () => Promise<string | null>, exito?: string) => {
    setCargando(clave);
    setError(null);
    setInfo(null);
    const e = await accion().catch(() => 'No se pudo completar. Probá de nuevo.');
    setCargando(null);
    if (e) {
      setError(e);
      setIntentosError((n) => n + 1);
    } else if (exito) setInfo(exito);
  };

  /** `aviso`: mensaje que debe quedar en la pantalla nueva (se aplica al cambiar, no antes). */
  const cambiarModo = (m: ModoAcceso, aviso?: string) => {
    const actual = modoRef.current;
    if (m === actual || animando.current || !portadaLista) return;
    Keyboard.dismiss();
    const destino = m === 'portada' ? 1 : 2;
    const sube = (actual === 'portada') !== (m === 'portada');
    modoRef.current = m;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    // Entre formularios los campos que sobran o faltan se abren y cierran suave.
    if (!sube && !movimientoReducido()) LayoutAnimation.configureNext(LayoutAnimation.create(280, 'easeInEaseOut', 'opacity'));
    if (m !== 'portada') setModoForm(m);
    setModo(m);
    setIntentosError(0);
    setError(null);
    setInfo(aviso ?? null);
    setPorConfirmar(false);
    setVerClave(false);
    // Las contraseñas no pasan de un formulario a otro (registro ↔ ingreso).
    setClave('');
    setRepetida('');
    if (!sube) return;
    if (movimientoReducido()) {
      esc.setValue(destino);
      return;
    }
    animando.current = true;
    Animated.timing(esc, { toValue: destino, duration: 700, easing: Easing.bezier(0.32, 0.72, 0, 1), useNativeDriver: Platform.OS !== 'web' }).start(() => {
      animando.current = false;
    });
  };

  // Botón Atrás de Android: vuelve a la pantalla anterior del acceso en vez de cerrar la app.
  // Solo mientras el acceso está a la vista: con la política o los términos abiertos encima,
  // Atrás los cierra a ellos y no cambia el formulario que quedó debajo.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        // Mientras se transforma el escenario, Atrás no hace nada (ni sale de la app).
        if (animando.current) return true;
        const actual = modoRef.current;
        if (actual === 'portada') return false;
        cambiarModo(actual === 'recuperar' ? 'entrar' : 'portada');
        return true;
      });
      return () => sub.remove();
      // cambiarModo cambia en cada dibujo; lo que importa es el modo actual.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [portadaLista]),
  );

  const problema = problemaRegistro({ nombre, apellido, correoOk: correoValido(correo), clave, repetida }, CLAVE_MINIMA);
  // La diferencia entre las dos contraseñas ya se avisa debajo del campo.
  const noCoinciden = !!repetida && repetida !== clave;

  const crearCuenta = async () => {
    if (problema) {
      setIntentosError((n) => n + 1);
      return setError(noCoinciden ? null : problema);
    }
    setCargando('correo');
    setError(null);
    setInfo(null);
    const completo = `${nombre.trim()} ${apellido.trim()}`;
    const r = await registrarseConCorreo(correo, clave, completo).catch(() => ({ error: 'No se pudo crear la cuenta. Probá de nuevo.' }));
    setCargando(null);
    if ('error' in r) {
      setIntentosError((n) => n + 1);
      return setError(r.error);
    }
    // 'adentro': la sesión ya cambió y la app pasa sola a la pantalla principal.
    if (r.resultado === 'confirmar') {
      setPorConfirmar(true);
      setInfo(`¡Listo! Te mandamos un correo a ${correo.trim()}. Abrí el enlace desde este celular para entrar. Revisá también la carpeta de spam.`);
    }
    if (r.resultado === 'ya-existe' && modoRef.current === 'registro') {
      cambiarModo('entrar', `Ese correo ya tiene una cuenta. Iniciá sesión con tu contraseña${conOtras ? `, o con ${conOtras} si la creaste así` : ''}.`);
    }
  };

  const ocupado = cargando != null;
  const avisoConfig = !supabaseConfigurado && <Mensaje texto="Falta configurar Supabase. Copiá .env.example a .env y completá la URL y la clave pública." />;

  const partesFormulario = (m: Exclude<ModoAcceso, 'portada'>) => {

  /** Google y Microsoft, debajo del formulario. */
  const otrasCuentas = proveedores.length === 0 ? null : (
    <>
      <View style={est.separador}>
        <View style={est.linea} />
        <Text style={[s.filaDetalle, { color: colores.marinoOscuro }]}>o</Text>
        <View style={est.linea} />
      </View>
      {proveedores.map((p) => (
        <BotonProveedor key={p} proveedor={p} cargando={cargando === p} deshabilitado={ocupado} onPress={() => ejecutar(p, ENTRAR_CON[p])} />
      ))}
    </>
  );

  const ojo = (
    <Pressable onPress={() => setVerClave((v) => !v)} accessibilityRole="button" accessibilityLabel={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'} style={est.ojo} hitSlop={8}>
      <Ionicons name={verClave ? 'eye-off-outline' : 'eye-outline'} size={20} color={colores.textoSuave} />
    </Pressable>
  );

  const campoCorreo = (
    <Campo etiqueta="Correo" value={correo} onChangeText={setCorreo} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" placeholder="nombre@ejemplo.com" />
  );

  // Recién creada sin confirmar, o "Confirmá tu correo" al entrar: se ofrece mandar el correo de nuevo.
  const ofrecerReenvio = correoValido(correo) && (porConfirmar || error === CORREO_SIN_CONFIRMAR);
  const mensajes = (
    <>
      {/* Correo enviado (confirmar cuenta o recuperar): el sobre entra con resorte, como en la referencia. */}
      {info && (porConfirmar || (m === 'recuperar' && yaPidioEnlace)) && (
        <Resorte estilo={{ alignItems: 'center', marginVertical: espacio.m }}>
          <View style={est.sobre}>
            <Ionicons name="mail-open-outline" size={34} color={colores.marino} />
          </View>
        </Resorte>
      )}
      <Mensaje texto={error} />
      <Mensaje texto={info} tipo="exito" />
      {ofrecerReenvio && (
        <Boton
          texto={esperaReenvio > 0 ? `Reenviar el correo (en ${esperaReenvio} s)` : 'Reenviar el correo de confirmación'}
          variante="fantasma"
          compacto
          icono="mail-outline"
          cargando={cargando === 'reenviar'}
          deshabilitado={esperaReenvio > 0 || (cargando != null && cargando !== 'reenviar')}
          onPress={reenviar}
        />
      )}
    </>
  );

  let titulo: string;
  let sub: string;
  let volverA: ModoAcceso;
  let cuerpo: ReactNode;

  if (m === 'recuperar') {
    titulo = 'Recuperá tu contraseña';
    sub = 'Te enviaremos un enlace al correo de tu cuenta.';
    volverA = 'entrar';
    cuerpo = (
      <>
        {campoCorreo}
        {correo.trim() !== '' && !correoValido(correo) && (
          <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Escribí tu correo completo, por ejemplo nombre@gmail.com.</Text>
        )}
        <Boton
          texto={esperaVisible > 0 ? `Pedir otro enlace (en ${esperaVisible} s)` : yaPidioEnlace ? 'Pedir otro enlace' : 'Enviar enlace'}
          etiquetaLector={esperaVisible > 0 || yaPidioEnlace ? 'Pedir otro enlace' : 'Enviar enlace'}
          icono="send-outline"
          cargando={cargando === 'recuperar'}
          deshabilitado={!correoValido(correo) || esperaVisible > 0}
          onPress={() => {
            // Supabase deja pedir otro enlace al mismo correo recién al minuto: se muestra la cuenta regresiva.
            const pedido = normalizarCorreo(correo);
            setPedidoRecuperar({ correo: pedido, enviado: false });
            setEsperaRecuperar(60);
            ejecutar(
              'recuperar',
              async () => {
                let e: string | null;
                try {
                  e = await pedirRecuperarClave(correo);
                } catch (err) {
                  setEsperaRecuperar(0);
                  throw err;
                }
                // Si falló por otra cosa (por ejemplo, sin conexión) se puede reintentar enseguida.
                if (e && !e.startsWith('Ya pediste un correo')) setEsperaRecuperar(0);
                // "Pedir otro enlace" solo después de un envío que salió, y para ese mismo correo.
                else setPedidoRecuperar((p) => (p?.correo === pedido ? { correo: pedido, enviado: true } : p));
                return e;
              },
              `Si existe una cuenta con ${correo.trim()}, te mandamos un correo con el enlace. Abrilo desde este mismo celular: en otro dispositivo no sirve. Si no aparece en unos minutos, revisá la carpeta de spam o pedí otro cuando termine la espera.`,
            );
          }}
        />
        {conOtras ? <Text style={[s.filaDetalle, { marginTop: espacio.m, color: colores.marinoOscuro }]}>Si entrás con {conOtras}, recuperá tu contraseña desde esa cuenta.</Text> : null}
        {mensajes}
      </>
    );
  } else if (m === 'entrar') {
    titulo = 'Iniciar sesión';
    sub = 'Tu malla, tus firmas y tu agenda en la FCQ.';
    volverA = 'portada';
    cuerpo = (
      <>
        {campoCorreo}
        <View>
          <Campo etiqueta="Contraseña" value={clave} onChangeText={setClave} secureTextEntry={!verClave} autoComplete="current-password" textContentType="password" />
          {ojo}
        </View>
        <Boton
          texto="Entrar"
          cargando={cargando === 'correo'}
          deshabilitado={!correoValido(correo) || !clave || ocupado}
          onPress={() => ejecutar('correo', () => entrarConCorreo(correo, clave))}
        />
        <Boton texto="¿Olvidaste tu contraseña?" icono="key-outline" variante="suave" compacto estilo={{ alignSelf: 'center', marginTop: espacio.m }} onPress={() => cambiarModo('recuperar')} />
        {mensajes}
        {otrasCuentas}
        {conOtras ? (
          <Text style={[s.filaDetalle, { color: colores.marinoOscuro, marginTop: espacio.m, textAlign: 'center' }]}>
            Si es tu primera vez con {conOtras}, al continuar se crea tu cuenta y aceptás los Términos y condiciones y la Política de privacidad. Los podés leer abajo.
          </Text>
        ) : null}
      </>
    );
  } else {
    titulo = 'Creá tu cuenta';
    sub = 'Te mandamos un correo para confirmar tu cuenta.';
    volverA = 'portada';
    cuerpo = (
      <>
        <View style={{ flexDirection: 'row', gap: espacio.m }}>
          <Campo estilo={{ flex: 1 }} etiqueta="Nombre" value={nombre} onChangeText={setNombre} autoComplete="given-name" textContentType="givenName" autoCapitalize="words" />
          <Campo estilo={{ flex: 1 }} etiqueta="Apellido" value={apellido} onChangeText={setApellido} autoComplete="family-name" textContentType="familyName" autoCapitalize="words" />
        </View>
        {campoCorreo}
        <View>
          <Campo
            etiqueta="Contraseña"
            value={clave}
            onChangeText={setClave}
            secureTextEntry={!verClave}
            autoComplete="new-password"
            textContentType="newPassword"
            ayuda={`Mínimo ${CLAVE_MINIMA} caracteres.`}
          />
          {ojo}
        </View>
        <Campo
          etiqueta="Verificar contraseña"
          value={repetida}
          onChangeText={setRepetida}
          secureTextEntry={!verClave}
          autoComplete="new-password"
          textContentType="newPassword"
          ayuda={noCoinciden ? 'Las dos contraseñas no coinciden.' : undefined}
        />
        <Text style={[s.filaDetalle, { color: colores.marinoOscuro, marginBottom: espacio.s }]}>
          Al crear tu cuenta aceptás los Términos y condiciones y la Política de privacidad. Los podés leer abajo.
        </Text>
        {/* Activo aunque falten datos: al tocarlo dice qué falta. */}
        <Boton texto="Crear cuenta" cargando={cargando === 'correo'} deshabilitado={ocupado} onPress={crearCuenta} />
        {mensajes}
        {otrasCuentas}
      </>
    );
  }

  return { titulo, sub, volverA, cuerpo };
  };

  const { titulo, sub, volverA, cuerpo } = partesFormulario(modoForm);
  const enHoja = modo !== 'portada';
  const letra = Math.min(1.6, Math.max(1, PixelRatio.getFontScale()));
  const Hp = Math.round(Math.max(340, alto * 0.47)); // alto de la cabecera en la portada
  const Hf = insets.top + Math.round(188 * letra); // alto de la cabecera con el formulario
  // Con el teclado abierto la cabecera se esconde hacia arriba para dejar lugar a los campos.
  const K = enHoja && tecladoAbierto ? Hf - insets.top - 56 : 0;
  const BORDE = 190; // alto de la franja de ondas
  const centroLogoPortada = Math.max(Hp * 0.27, insets.top + 70);
  const E = (rango: number[], salida: number[]) => esc.interpolate({ inputRange: rango, outputRange: salida, extrapolate: 'clamp' });
  // Cabecera: pantalla entera (arranque) → portada → formulario. Es un solo bloque que sube.
  const cabeceraY = E([0, 1, 2], [0, Hp - alto, Hf - alto - K]);
  const ondasY = E([0, 0.8, 1], [BORDE + 40, BORDE + 40, 0]);
  // Logo: del centro del arranque (72 px) a la portada (grande) y al rincón del formulario (chico).
  const logoY = E([0, 1, 2], [logo0, centroLogoPortada - 36, insets.top + 10]);
  const logoX = E([0, 1, 2], [0, 0, ancho / 2 - 24 - 36]);
  const logoEscala = E([0, 1, 2], [1, 1.7, 0.8]);
  const topTitulo = centroLogoPortada + 61 + 8;

  return (
    <EvitaTeclado estilo={{ backgroundColor: fondos.superficieBlanca }}>
      <View style={{ flex: 1, overflow: 'hidden', backgroundColor: fondos.superficieBlanca }}>
        {/* Hoja del formulario: queda quieta debajo de la cabecera, que al subir la va descubriendo. */}
        <Animated.View
          importantForAccessibility={enHoja ? 'auto' : 'no-hide-descendants'}
          accessibilityElementsHidden={!enHoja}
          style={{ position: 'absolute', left: 0, right: 0, top: Hf - K, bottom: 0, opacity: E([1.4, 2], [0, 1]), transform: [{ translateY: E([1, 2], [36, 0]) }] }}
          pointerEvents={enHoja ? 'auto' : 'none'}
        >
          <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={{ paddingHorizontal: espacio.xl, paddingTop: espacio.m, paddingBottom: insets.bottom + espacio.xl }}>
            <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center' }}>
              {avisoConfig}
              <Aparecer key={modoForm} retraso={80} distancia={20}>
                <Sacudir disparo={intentosError}>{cuerpo}</Sacudir>
              </Aparecer>
              <EnlacesLegales />
            </View>
          </ScrollView>
        </Animated.View>

        {/* Cabecera: empieza llenando la pantalla (el fondo del arranque) y se encoge hasta el borde de ondas. */}
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: alto, backgroundColor: '#EAF4FA', overflow: 'hidden', transform: [{ translateY: cabeceraY }] }}>
          <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, transform: [{ translateY: ondasY }] }}>
            <OndasBorde alto={BORDE} />
          </Animated.View>
        </Animated.View>

        {/* Textos del arranque ("Portal CEQ", barrita, "Cargando…"): se desvanecen al armarse la portada. */}
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: logo0 + 72, alignItems: 'center', opacity: E([0, 0.4], [1, 0]), transform: [{ translateY: E([0, 0.4], [0, 14]) }] }}>
          {!portadaLista && <TextosArranque />}
        </Animated.View>

        {/* Título de la portada: aparece bajo el logo y se va al abrir el formulario. */}
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: topTitulo, alignItems: 'center', opacity: E([0.5, 1, 1.4], [0, 1, 0]), transform: [{ translateY: E([0.5, 1, 1.5], [18, 0, -30]) }] }}>
          <Text style={est.marca} accessibilityRole="header">Portal CEQ</Text>
          <Text style={est.nombre}>Centro de Estudiantes de Química</Text>
        </Animated.View>

        {/* Título del formulario: llega desde abajo al abrirse y se desliza al cambiar de formulario. */}
        <Animated.View
          importantForAccessibility={enHoja ? 'auto' : 'no-hide-descendants'}
          pointerEvents={enHoja ? 'box-none' : 'none'}
          style={{ position: 'absolute', left: 0, right: 0, top: insets.top + 6, paddingHorizontal: espacio.xl, opacity: E([1.5, 2], [0, 1]), transform: [{ translateY: E([1.5, 2], [22, 0]) }] }}
        >
          <Pressable onPress={() => cambiarModo(volverA)} accessibilityRole="button" accessibilityLabel="Volver" hitSlop={10} style={{ alignSelf: 'flex-start', paddingVertical: espacio.xs }}>
            <Ionicons name="arrow-back" size={24} color="#0F5F94" />
          </Pressable>
          <View key={modoForm} pointerEvents="none" style={{ paddingRight: 70, opacity: K ? 0 : 1 }}>
            <Aparecer retraso={40} distancia={16}><Text style={est.titulo} accessibilityRole="header" maxFontSizeMultiplier={1.6}>{titulo}</Text></Aparecer>
            <Aparecer retraso={90} distancia={16}><Text style={est.sub} maxFontSizeMultiplier={1.6}>{sub}</Text></Aparecer>
          </View>
        </Animated.View>

        {/* Logo: el mismo del arranque; viaja y cambia de tamaño. */}
        <Animated.View
          pointerEvents="none"
          style={{ position: 'absolute', left: (ancho - 72) / 2, top: 0, width: 72, height: 72, opacity: K ? 0 : 1, transform: [{ translateY: logoY }, { translateX: logoX }, { scale: logoEscala }] }}
        >
          <LogoAcceso tamano={72} />
        </Animated.View>

        {/* Botones de la portada: suben desde abajo y se van al abrir el formulario. */}
        <Animated.View
          importantForAccessibility={enHoja ? 'no-hide-descendants' : 'auto'}
          pointerEvents={!enHoja && portadaLista ? 'auto' : 'none'}
          style={{
            position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: espacio.xl, paddingBottom: insets.bottom + espacio.xl,
            opacity: E([0.6, 1, 1.35], [0, 1, 0]), transform: [{ translateY: E([0.6, 1, 1.4], [50, 0, 30]) }],
          }}
        >
          <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: espacio.s }}>
            {avisoConfig}
            <Text style={est.lema}>Tu vida académica en la FCQ, en un solo lugar.</Text>
            <Boton texto="Iniciar sesión" onPress={() => cambiarModo('entrar')} />
            <Boton texto="Crear cuenta" variante="secundario" onPress={() => cambiarModo('registro')} />
            <EnlacesLegales />
          </View>
        </Animated.View>
      </View>
    </EvitaTeclado>
  );
}

const est = crearEstilos(() => ({
  sobre: { width: 72, height: 72, borderRadius: 36, backgroundColor: fondos.relleno, alignItems: 'center', justifyContent: 'center' },
  marca: { fontFamily: fuentes.bold, fontSize: 38, color: '#0F5F94', letterSpacing: -0.8, textAlign: 'center', marginTop: espacio.l },
  nombre: { fontFamily: fuentes.semibold, fontSize: 15, color: '#0A4A75', textAlign: 'center', marginTop: 2 },
  lema: { fontFamily: fuentes.regular, fontSize: 14, color: colores.marinoOscuro, marginTop: espacio.l, textAlign: 'center' },
  pie: {
    flexGrow: 1, backgroundColor: fondos.superficieBlanca,
    paddingHorizontal: espacio.xl, paddingTop: espacio.l,
  },
  titulo: { fontFamily: fuentes.bold, fontSize: 28, color: '#0F5F94', letterSpacing: -0.6, marginTop: espacio.s },
  sub: { fontFamily: fuentes.regular, fontSize: 13.5, color: '#0A4A75', marginTop: espacio.xs },
  separador: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, marginVertical: espacio.l },
  linea: { flex: 1, height: 1, backgroundColor: colores.regla },
  ojo: { position: 'absolute', right: 14, top: 38 },
}));
