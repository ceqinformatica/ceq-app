import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { BarraSuperior, Boton, Campo, Cargando, EstadoVacio, Fila, Hoja, Insignia, Mensaje, Pantalla, s, Seccion, Segmentado, Tarjeta } from '../../components/ui';
import { useTema } from '../../context/TemaProvider';
import { cargarParaModerar, cargarReportes, moderarTutoria, type FiltroModeracion } from '../../datos/tutorias';
import { usarDatos } from '../../datos/usarDatos';
import { vetarCuenta } from '../../datos/vetos';
import { confirmarAccion } from '../../lib/confirmar';
import { textoError } from '../../lib/errores';
import { haceCuanto } from '../../lib/hace-cuanto';
import { TEXTO_MODALIDAD, TEXTO_MOTIVO, telefonoLegible, type MotivoReporte } from '../../lib/tutorias';
import type { ReporteTutoria, TutoriaParaModerar } from '../../lib/tipos-db';
import { historialDeReportes, MAX_MOTIVO, problemaMotivo } from '../../lib/vetos';
import { colores, espacio, fondos } from '../../tema';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/admin'));

/** Panel del CEQ: revisar lo reportado, sacar publicaciones y volver a publicar las que se sacaron por error. */
export default function TutoriasAdmin() {
  useTema();
  const [filtro, setFiltro] = useState<FiltroModeracion>('revisar');
  const { datos: cargado, cargando, error, refrescando, recargar } = usarDatos(async () => ({ filtro, lista: await cargarParaModerar(filtro) }), [filtro]);
  // Al cambiar de pestaña no se muestra lo de la anterior mientras carga.
  const datos = cargado?.filtro === filtro ? cargado.lista : null;
  const [abierta, setAbierta] = useState<TutoriaParaModerar | null>(null);

  return (
    <Pantalla refrescando={refrescando} onRefrescar={recargar}>
      <BarraSuperior titulo="Tutorías" onVolver={volver} />
      <Segmentado
        opciones={[{ valor: 'revisar', texto: 'Por revisar' }, { valor: 'publicadas', texto: 'Publicadas' }, { valor: 'quitadas', texto: 'Quitadas' }]}
        valor={filtro}
        onCambio={setFiltro}
      />
      <View style={{ height: espacio.m }} />
      <Mensaje texto={error && datos ? error : null} />
      {(cargando || (!error && !datos)) && !datos ? (
        <Cargando />
      ) : !datos?.length ? (
        <EstadoVacio icono="school-outline" titulo={error ? 'No pudimos cargar las tutorías' : 'Nada por acá'} texto={error ?? (filtro === 'revisar' ? 'No hay publicaciones reportadas ni pendientes.' : undefined)} />
      ) : (
        datos.map((t) => (
          <Tarjeta key={t.id} onPress={() => setAbierta(t)} etiqueta={`Abrir la publicación de ${t.nombre}`}>
            <View style={{ flexDirection: 'row', gap: espacio.s, marginBottom: espacio.s, flexWrap: 'wrap', alignItems: 'center' }}>
              <Text style={[s.filaTitulo, { flex: 1 }]} numberOfLines={1}>{t.nombre}</Text>
              {t.es_mia ? <Insignia texto="Es la tuya" /> : null}
              {t.reportes ? <Insignia texto={`${t.reportes} ${t.reportes === 1 ? 'reporte' : 'reportes'}`} color={colores.rojo} fondo={fondos.rojoFondo} /> : null}
              {t.moderacion === 'pendiente' && !t.reportes ? <Insignia texto="Pendiente" color={colores.amarillo} fondo={fondos.amarilloFondo} /> : null}
            </View>
            <Text style={s.filaDetalle} numberOfLines={2}>{t.materias.join(', ')} - {TEXTO_MODALIDAD[t.modalidad]} - {haceCuanto(t.created_at)}</Text>
          </Tarjeta>
        ))
      )}
      {abierta && <Detalle tutoria={abierta} onCerrar={() => setAbierta(null)} onListo={() => { setAbierta(null); recargar(); }} />}
    </Pantalla>
  );
}

function Detalle({ tutoria: t, onCerrar, onListo }: { tutoria: TutoriaParaModerar; onCerrar: () => void; onListo: () => void }) {
  const [motivo, setMotivo] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elegido, setElegido] = useState<ReporteTutoria | null>(null);
  const reportes = usarDatos(() => cargarReportes(t.id), [t.id]);
  // Se vetó a alguien: al cerrar se recarga la lista, para no mostrar algo viejo.
  const [cambio, setCambio] = useState(false);
  const cerrar = () => (cambio ? onListo() : onCerrar());

  const decidir = async (decision: 'aprobar' | 'quitar') => {
    setError(null);
    setTrabajando(true);
    try {
      await moderarTutoria(t.id, decision, motivo);
      onListo();
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setTrabajando(false);
    }
  };

  if (elegido) {
    return (
      <Hoja visible titulo="Quién reportó" onCerrar={cerrar}>
        <Reportero reporte={elegido} onVolver={() => setElegido(null)} onVetada={() => { setElegido(null); setCambio(true); reportes.recargar(); }} />
      </Hoja>
    );
  }

  return (
    <Hoja visible titulo={t.nombre} onCerrar={cerrar}>
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]} selectable>Cuenta: {t.cuenta_nombre?.trim() || 'sin nombre'}{t.cuenta_correo ? ` - ${t.cuenta_correo}` : ''}{t.cuenta_vetada ? ' - suspendida' : ''}</Text>
      {t.sacada_antes && t.moderacion === 'pendiente' ? <Mensaje tipo="info" texto="A esta persona el CEQ ya le había sacado una publicación. Por eso esta no salió directo: espera que la revisen." /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {t.materias.map((m) => <Insignia key={m} texto={m} icono="book-outline" />)}
      </View>
      <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>{TEXTO_MODALIDAD[t.modalidad]} - WhatsApp {telefonoLegible(t.whatsapp)}{t.pausada ? ' - en pausa' : ''}</Text>
      {t.descripcion ? <Text style={[s.cuerpo, { marginBottom: espacio.m }]} selectable>{t.descripcion}</Text> : null}
      {t.es_mia ? <Mensaje tipo="info" texto={textoPropia(t)} /> : null}
      {reportes.datos?.length ? (
        <>
          <Seccion>Reportes</Seccion>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            {reportes.datos.map((r, i, todos) => (
              <Fila
                key={r.id}
                icono="flag-outline"
                titulo={`${TEXTO_MOTIVO[r.motivo as MotivoReporte] ?? r.motivo}${r.detalle ? `: "${r.detalle}"` : ''}`}
                detalle={`${nombreReportero(r)}${r.cuenta_vetada ? ' (suspendida)' : ''} - ${haceCuanto(r.created_at)}${r.resultado ? ` - ${TEXTO_RESULTADO[r.resultado]}` : ''}`}
                onPress={() => setElegido(r)}
                ultima={i === todos.length - 1}
              />
            ))}
          </Tarjeta>
        </>
      ) : reportes.error ? (
        <Mensaje texto={`No pudimos cargar quién reportó. ${reportes.error}`} />
      ) : null}
      {t.moderacion !== 'quitada' && !t.es_mia ? <Campo etiqueta="Motivo (se lo mostramos a quien publicó)" value={motivo} onChangeText={setMotivo} maxLength={300} placeholder="Solo si la sacás" /> : null}
      <Mensaje texto={error} />
      {!t.es_mia && (t.moderacion !== 'aprobada' || t.reportes) ? <Boton texto={t.moderacion === 'aprobada' ? 'Mantener publicada' : 'Aprobar y publicar'} icono="checkmark" onPress={() => decidir('aprobar')} cargando={trabajando} /> : null}
      {t.moderacion !== 'quitada' && !t.es_mia ? <Boton texto="Sacar la publicación" icono="trash-outline" variante="peligro" onPress={() => decidir('quitar')} deshabilitado={trabajando} estilo={{ marginTop: espacio.s }} /> : null}
    </Hoja>
  );
}

/** La propia la revisa otra persona. Si no hay otra, se dice qué hacer (los reportes nunca se le muestran). */
const textoPropia = (t: TutoriaParaModerar) =>
  !t.sin_revisor
    ? 'Es tu publicación. Si hay algo que revisar, lo hace otra persona del CEQ.'
    : `Es tu publicación${t.reportes ? ' y está reportada' : ''}. No la podés revisar, y ahora nadie más del CEQ tiene administración. Invitá a otra persona desde "Admins", en el panel.`;

const TEXTO_RESULTADO = { mantenida: 'se mantuvo la publicación', quitada: 'se sacó la publicación' } as const;
const nombreReportero = (r: ReporteTutoria) => r.cuenta_nombre?.trim() || r.cuenta_correo || 'Cuenta eliminada';

/** Quién hizo un reporte y, si fue falso, el veto. Lo decide siempre una persona, con motivo. */
function Reportero({ reporte: r, onVolver, onVetada }: { reporte: ReporteTutoria; onVolver: () => void; onVetada: () => void }) {
  const [vetando, setVetando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nombre = nombreReportero(r);

  const vetar = () => {
    const problema = problemaMotivo(motivo);
    if (problema || !r.cuenta_id) return setError(problema);
    const cuenta = r.cuenta_id;
    setError(null);
    confirmarAccion(`¿Suspender a ${nombre}?`, 'Deja de poder usar la app. Va a ver el motivo y puede apelar. Se puede levantar desde "Cuentas suspendidas".', 'Suspender', async () => {
      setTrabajando(true);
      try {
        await vetarCuenta(cuenta, motivo, r.id);
        onVetada();
      } catch (e) {
        setError(textoError(e, 'No se pudo suspender.'));
        setTrabajando(false);
      }
    });
  };

  return (
    <>
      <Text style={s.filaTitulo}>{nombre}</Text>
      {r.cuenta_correo && r.cuenta_correo !== nombre ? <Text style={s.filaDetalle} selectable>{r.cuenta_correo}</Text> : null}
      <Text style={[s.cuerpo, { marginTop: espacio.m }]}>Reportó: {TEXTO_MOTIVO[r.motivo as MotivoReporte] ?? r.motivo}{r.detalle ? `. "${r.detalle}"` : '.'}</Text>
      <Text style={[s.filaDetalle, { marginTop: espacio.xs, marginBottom: espacio.m }]}>{haceCuanto(r.created_at)}{r.resultado ? ` - ${TEXTO_RESULTADO[r.resultado]}` : ' - sin resolver'}</Text>
      {!r.cuenta_id ? (
        <Mensaje tipo="info" texto="Esta persona eliminó su cuenta: el reporte queda sin su nombre." />
      ) : (
        <>
          <Mensaje tipo="info" texto={historialDeReportes(r.hechos, r.desestimados)} />
          {r.cuenta_vetada ? (
            <Mensaje tipo="info" texto={'Esta cuenta está suspendida. Se levanta desde "Cuentas suspendidas", en el panel.'} />
          ) : r.cuenta_admin ? (
            <Text style={s.filaDetalle}>Es una cuenta de administración: no se puede suspender.</Text>
          ) : vetando ? (
            <>
              <Campo etiqueta="Motivo (lo lee la persona suspendida)" value={motivo} onChangeText={setMotivo} multiline maxLength={MAX_MOTIVO} placeholder="Por ejemplo: reportó en falso a propósito" ayuda="No nombres a la persona reportada" />
              <Mensaje texto={error} />
              <Boton texto="Suspender" icono="ban-outline" variante="peligro" onPress={vetar} cargando={trabajando} deshabilitado={!motivo.trim()} />
            </>
          ) : (
            <Boton texto="Suspender la cuenta" icono="ban-outline" variante="peligro" onPress={() => setVetando(true)} />
          )}
        </>
      )}
      <Boton texto="Volver a la publicación" icono="arrow-back" variante="fantasma" onPress={onVolver} deshabilitado={trabajando} />
    </>
  );
}
