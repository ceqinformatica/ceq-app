import { useEffect, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { Confirmacion } from '../components/Confirmacion';
import { EnlacesLegales } from '../components/EnlacesLegales';
import { Boton, CabeceraMarca, Campo, Cargando, EstadoVacio, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../components/ui';
import { useSesion } from '../context/SesionProvider';
import { useTema } from '../context/TemaProvider';
import { usarDatos } from '../datos/usarDatos';
import { apelarVeto, cargarMiVeto } from '../datos/vetos';
import { eliminarCuenta, salir } from '../lib/auth';
import { textoError } from '../lib/errores';
import { haceCuanto } from '../lib/hace-cuanto';
import { CONTACTO_VETO, diaLargo, estadoApelacion, MAX_APELACION, problemaApelacion } from '../lib/vetos';
import { espacio } from '../tema';
import { useCuenta } from '../components/useCuenta';

/**
 * Lo único que ve una cuenta vetada por el CEQ (además de la política y los términos): el motivo, la apelación,
 * cerrar sesión y eliminar la cuenta. La base ya le cortó todo lo demás.
 */
export default function Vetada() {
  const miCuenta = useCuenta();
  useTema();
  const { recargarPerfil } = useSesion();
  const { datos, cargando, error, refrescando, recargar } = usarDatos(async () => ({ veto: await cargarMiVeto() }), []);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null);
  const [pregunta, setPregunta] = useState<'salir' | 'borrar' | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const enCurso = useRef(false);

  // Se levantó o llegó la fecha: el perfil ya no trae la marca y la app se abre sola.
  const levantado = datos != null && datos.veto == null;
  useEffect(() => {
    if (levantado) void recargarPerfil();
  }, [levantado, recargarPerfil]);
  // Al volver a la app se mira de nuevo, por si el CEQ ya respondió.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') recargar();
    });
    return () => sub.remove();
  }, [recargar]);

  const apelar = async () => {
    const problema = problemaApelacion(texto);
    if (problema) return setAviso({ tipo: 'error', texto: problema });
    if (enCurso.current) return;
    enCurso.current = true;
    setEnviando(true);
    setAviso(null);
    try {
      await apelarVeto(miCuenta, texto);
      setTexto('');
      setAviso({ tipo: 'exito', texto: 'Tu apelación le llegó al CEQ.' });
      recargar();
    } catch (e) {
      setAviso({ tipo: 'error', texto: textoError(e, 'No se pudo enviar. Probá de nuevo.') });
    } finally {
      enCurso.current = false;
      setEnviando(false);
    }
  };

  const confirmar = async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setTrabajando(true);
    let problema: string | null;
    try {
      problema = pregunta === 'borrar' ? await eliminarCuenta(miCuenta) : await salir(miCuenta);
    } catch (e) {
      problema = textoError(e, 'No se pudo hacer. Probá de nuevo.');
    }
    enCurso.current = false;
    setTrabajando(false);
    setPregunta(null);
    if (problema) setAviso({ tipo: 'error', texto: problema });
  };

  const veto = datos?.veto ?? null;
  const estado = veto ? estadoApelacion(veto) : null;

  return (
    <Pantalla cabecera={<CabeceraMarca titulo="Tu cuenta está suspendida" sub={veto ? `Hasta el ${diaLargo(veto.hasta)}. Ese día podés volver a entrar.` : 'Por ahora no podés usar Portal FCQ'} compacta sinPerfil />} refrescando={refrescando} onRefrescar={recargar}>
      <Mensaje texto={aviso?.texto ?? null} tipo={aviso?.tipo} />
      {!veto ? (
        cargando || levantado ? <Cargando /> : <EstadoVacio icono="cloud-offline-outline" titulo="No pudimos cargar el motivo" texto={error ?? undefined} accion={{ texto: 'Reintentar', onPress: recargar }} />
      ) : (
        <>
          <Tarjeta>
            <Text style={s.etiqueta}>Motivo</Text>
            <Text style={s.cuerpo} selectable>{veto.motivo}</Text>
            <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>{haceCuanto(veto.desde)}</Text>
          </Tarjeta>
          {estado === 'puede_apelar' ? (
            <>
              <Seccion>Apelar</Seccion>
              <Text style={[s.cuerpo, { marginBottom: espacio.m }]}>Si creés que es un error, contanos qué pasó. Lo lee una persona del CEQ y te responde en esta pantalla. Se puede apelar una sola vez.</Text>
              <Campo etiqueta="Tu apelación" value={texto} onChangeText={setTexto} multiline maxLength={MAX_APELACION} ayuda={`${texto.length}/${MAX_APELACION}`} />
              <Boton texto="Enviar apelación" icono="send" onPress={apelar} cargando={enviando} deshabilitado={!texto.trim()} />
            </>
          ) : (
            <>
              <Seccion>Tu apelación</Seccion>
              <Tarjeta>
                {veto.apelacion ? <Text style={s.cuerpo} selectable>{veto.apelacion}</Text> : null}
                {veto.apelada_en ? <Text style={[s.filaDetalle, veto.apelacion ? { marginTop: espacio.s } : null]}>Enviada: {haceCuanto(veto.apelada_en).toLowerCase()}</Text> : null}
              </Tarjeta>
              {estado === 'respondida' ? (
                <Mensaje tipo="info" titulo="El CEQ respondió y mantiene la suspensión" texto={veto.respuesta} />
              ) : (
                <Mensaje tipo="info" titulo="En revisión" texto="El CEQ todavía no respondió. Cuando lo haga, lo vas a ver acá." />
              )}
            </>
          )}
          <Text style={[s.filaDetalle, { marginTop: espacio.l }]}>{CONTACTO_VETO}</Text>
        </>
      )}
      <View style={{ height: espacio.l }} />
      <Boton texto="Cerrar sesión" icono="log-out-outline" variante="secundario" onPress={() => setPregunta('salir')} />
      <Boton texto="Eliminar mi cuenta" icono="trash-outline" variante="fantasma" onPress={() => setPregunta('borrar')} />
      <EnlacesLegales />
      <Confirmacion
        visible={pregunta != null}
        icono={pregunta === 'borrar' ? 'trash-outline' : 'log-out-outline'}
        tono={pregunta === 'borrar' ? 'peligro' : 'normal'}
        titulo={pregunta === 'borrar' ? '¿Eliminar tu cuenta?' : '¿Cerrar sesión?'}
        detalle={pregunta === 'borrar' ? 'Se borran tu perfil, tus materias, parciales, notas, finales y agenda. No se puede deshacer. Si volvés a registrarte con el mismo correo, la suspensión sigue hasta la misma fecha.' : 'Para ver la respuesta del CEQ vas a tener que volver a entrar.'}
        textoBoton={pregunta === 'borrar' ? 'Eliminar' : 'Cerrar sesión'}
        cargando={trabajando}
        onCancelar={() => setPregunta(null)}
        onConfirmar={confirmar}
      />
    </Pantalla>
  );
}
