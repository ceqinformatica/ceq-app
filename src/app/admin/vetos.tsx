import { useState } from 'react';
import { Text, View } from 'react-native';
import { BarraSuperior, Boton, Campo, Cargando, EstadoVacio, Hoja, Insignia, Mensaje, Pantalla, s, Segmentado, Tarjeta } from '../../components/ui';
import { useTema } from '../../context/TemaProvider';
import { usarDatos } from '../../datos/usarDatos';
import { cargarVetos, resolverVeto, type FiltroVetos } from '../../datos/vetos';
import { confirmarAccion } from '../../lib/confirmar';
import { textoError } from '../../lib/errores';
import { haceCuanto } from '../../lib/hace-cuanto';
import { diaLargo, esperaRespuesta, MAX_RESPUESTA, nombreVetado, type VetoPanel } from '../../lib/vetos';
import { colores, espacio, fondos } from '../../tema';
import { useCuenta } from '../../components/useCuenta';
import { volverA } from '../../components/Transformacion';
import { Cambia } from '../../components/cambio';

const volver = () => volverA('/admin');

/** Panel del CEQ: cuentas vetadas, sus apelaciones y los vetos que ya se levantaron. */
export default function VetosAdmin() {
  useTema();
  const [filtro, setFiltro] = useState<FiltroVetos>('activos');
  const { datos: cargado, cargando, error, refrescando, recargar } = usarDatos(async () => ({ filtro, lista: await cargarVetos(filtro) }), [filtro]);
  const datos = cargado?.filtro === filtro ? cargado.lista : null;
  const [abierto, setAbierto] = useState<VetoPanel | null>(null);

  return (
    <Pantalla refrescando={refrescando} onRefrescar={recargar}>
      <BarraSuperior titulo="Cuentas suspendidas" onVolver={volver} />
      <Segmentado opciones={[{ valor: 'activos', texto: 'Suspendidas' }, { valor: 'levantados', texto: 'Levantadas' }]} valor={filtro} onCambio={setFiltro} />
      <View style={{ height: espacio.m }} />
      <Mensaje texto={error && datos ? error : null} />
      <Cambia clave={filtro}>
      {(cargando || (!error && !datos)) && !datos ? (
        <Cargando />
      ) : !datos?.length ? (
        <EstadoVacio
          icono="ban-outline"
          titulo={error ? 'No pudimos cargar las suspensiones' : 'Nada por acá'}
          texto={error ?? (filtro === 'activos' ? 'No hay cuentas suspendidas. Se suspende desde Tutorías, en este panel.' : 'Todavía no se levantó ninguna suspensión.')}
          accion={error ? { texto: 'Reintentar', onPress: recargar } : undefined}
        />
      ) : (
        datos.map((v) => (
          <Tarjeta key={v.id} onPress={() => setAbierto(v)} etiqueta={`Abrir la suspensión de ${nombreVetado(v)}`}>
            <View style={{ flexDirection: 'row', gap: espacio.s, marginBottom: espacio.s, alignItems: 'center' }}>
              <Text style={[s.filaTitulo, { flex: 1 }]} numberOfLines={1}>{nombreVetado(v)}</Text>
              {esperaRespuesta(v) ? <Insignia texto="Apeló" color={colores.azul} fondo={fondos.cielo} /> : null}
            </View>
            <Text style={s.filaDetalle} numberOfLines={2}>{v.motivo}</Text>
            <Text style={s.filaDetalle}>{!v.levantado_en ? `Hasta el ${diaLargo(v.hasta)}` : v.terminado ? `Terminó el ${diaLargo(v.hasta)}` : `Levantada: ${haceCuanto(v.levantado_en).toLowerCase()}`}</Text>
          </Tarjeta>
        ))
      )}
      </Cambia>
      {abierto && <Detalle veto={abierto} onCerrar={() => setAbierto(null)} onListo={() => { setAbierto(null); recargar(); }} />}
    </Pantalla>
  );
}

const quien = (nombre: string | null) => nombre?.trim() || 'una cuenta que ya no está';

function Detalle({ veto: v, onCerrar, onListo }: { veto: VetoPanel; onCerrar: () => void; onListo: () => void }) {
  const miCuenta = useCuenta();
  const [respuesta, setRespuesta] = useState('');
  const [trabajando, setTrabajando] = useState<'levantar' | 'mantener' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pendiente = esperaRespuesta(v);

  const resolver = async (levantar: boolean) => {
    if (!levantar && respuesta.trim().length < 5) return setError('Escribí la respuesta: la va a leer la persona suspendida.');
    setError(null);
    setTrabajando(levantar ? 'levantar' : 'mantener');
    try {
      await resolverVeto(miCuenta, v.id, levantar, respuesta);
      onListo();
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setTrabajando(null);
    }
  };
  const levantar = () => confirmarAccion(`¿Levantar la suspensión de ${nombreVetado(v)}?`, v.nombre || v.correo ? 'Vuelve a usar la app con todos sus datos.' : 'Podrá volver a registrarse con el mismo correo.', 'Levantar', () => void resolver(true));

  return (
    <Hoja visible titulo={nombreVetado(v)} onCerrar={onCerrar}>
      {v.correo ? <Text style={[s.filaDetalle, { marginBottom: espacio.m }]} selectable>{v.correo}</Text> : null}
      <Text style={s.etiqueta}>Motivo</Text>
      <Text style={s.cuerpo} selectable>{v.motivo}</Text>
      <Text style={[s.filaDetalle, { marginTop: espacio.xs, marginBottom: espacio.m }]}>Suspendida por {quien(v.vetado_por)} - {haceCuanto(v.created_at)}{v.terminado ? `. Terminó el ${diaLargo(v.hasta)}` : v.levantado_en ? '' : `. Hasta el ${diaLargo(v.hasta)}`}</Text>
      {v.apelada_en ? (
        <>
          <Text style={s.etiqueta}>Apelación</Text>
          <Text style={s.cuerpo} selectable>{v.apelacion ?? 'El texto se borró con la cuenta.'}</Text>
          <Text style={[s.filaDetalle, { marginTop: espacio.xs, marginBottom: espacio.m }]}>{haceCuanto(v.apelada_en)}</Text>
        </>
      ) : null}
      {v.respuesta ? (
        <>
          <Text style={s.etiqueta}>Respuesta del CEQ</Text>
          <Text style={s.cuerpo} selectable>{v.respuesta}</Text>
          {v.respondida_en ? <Text style={[s.filaDetalle, { marginTop: espacio.xs }]}>{quien(v.respondida_por)} - {haceCuanto(v.respondida_en)}</Text> : null}
          <View style={{ height: espacio.m }} />
        </>
      ) : null}
      {v.terminado ? null : v.levantado_en ? (
        <Mensaje tipo="info" texto={`Levantó la suspensión ${quien(v.levantado_por)} - ${haceCuanto(v.levantado_en).toLowerCase()}`} />
      ) : (
        <>
          {pendiente ? <Campo etiqueta="Respuesta (la lee la persona suspendida)" value={respuesta} onChangeText={setRespuesta} multiline maxLength={MAX_RESPUESTA} placeholder="Obligatoria si mantenés la suspensión" /> : null}
          <Mensaje texto={error} />
          {pendiente ? <Boton texto="Responder y mantener" icono="send" variante="secundario" onPress={() => void resolver(false)} cargando={trabajando === 'mantener'} deshabilitado={trabajando != null} /> : null}
          <Boton texto="Levantar la suspensión" icono="lock-open-outline" onPress={levantar} cargando={trabajando === 'levantar'} deshabilitado={trabajando != null} estilo={{ marginTop: espacio.s }} />
        </>
      )}
      <View style={{ height: espacio.l }} />
    </Hoja>
  );
}
