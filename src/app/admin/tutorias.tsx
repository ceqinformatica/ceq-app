import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { BarraSuperior, Boton, Campo, Cargando, EstadoVacio, Hoja, Insignia, Mensaje, Pantalla, s, Segmentado, Tarjeta } from '../../components/ui';
import { useTema } from '../../context/TemaProvider';
import { cargarParaModerar, moderarTutoria, type FiltroModeracion } from '../../datos/tutorias';
import { usarDatos } from '../../datos/usarDatos';
import { textoError } from '../../lib/errores';
import { haceCuanto } from '../../lib/hace-cuanto';
import { TEXTO_MODALIDAD, TEXTO_MOTIVO, telefonoLegible, type MotivoReporte } from '../../lib/tutorias';
import type { TutoriaParaModerar } from '../../lib/tipos-db';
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

  return (
    <Hoja visible titulo={t.nombre} onCerrar={onCerrar}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {t.materias.map((m) => <Insignia key={m} texto={m} icono="book-outline" />)}
      </View>
      <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>{TEXTO_MODALIDAD[t.modalidad]} - WhatsApp {telefonoLegible(t.whatsapp)}{t.pausada ? ' - en pausa' : ''}</Text>
      {t.descripcion ? <Text style={[s.cuerpo, { marginBottom: espacio.m }]} selectable>{t.descripcion}</Text> : null}
      {t.reportes ? (
        <Mensaje
          titulo={`${t.reportes} ${t.reportes === 1 ? 'reporte sin resolver' : 'reportes sin resolver'}`}
          texto={[...new Set(t.motivos.map((m) => TEXTO_MOTIVO[m as MotivoReporte] ?? m))].join(', ') + (t.detalles.length ? `\n\n${t.detalles.map((d) => `"${d}"`).join('\n')}` : '')}
          tipo="info"
        />
      ) : null}
      <Campo etiqueta="Motivo (se lo mostramos a quien publicó)" value={motivo} onChangeText={setMotivo} maxLength={300} placeholder="Solo si la sacás" />
      <Mensaje texto={error} />
      {t.moderacion !== 'aprobada' || t.reportes ? <Boton texto={t.moderacion === 'aprobada' ? 'Mantener publicada' : 'Aprobar y publicar'} icono="checkmark" onPress={() => decidir('aprobar')} cargando={trabajando} /> : null}
      {t.moderacion !== 'quitada' ? <Boton texto="Sacar la publicación" icono="trash-outline" variante="peligro" onPress={() => decidir('quitar')} deshabilitado={trabajando} estilo={{ marginTop: espacio.s }} /> : null}
    </Hoja>
  );
}
