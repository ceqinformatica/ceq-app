import { Switch, Text, View } from 'react-native';
import { Campo, Segmentado, s } from './ui';
import type { FormularioRegla } from '../lib/catalogo-admin';
import { colores, espacio, fondos } from '../tema';

/** Formulario de una regla de firma (la del plan o la propia de una materia). */
export function FormRegla({ f, onCambio, conLab }: { f: FormularioRegla; onCambio: (f: FormularioRegla) => void; conLab: boolean }) {
  const c = (k: keyof FormularioRegla) => (v: string) => onCambio({ ...f, [k]: v });
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: espacio.m }}>
        <Campo etiqueta="Teoría mínima (%)" value={f.minimoTeoria} onChangeText={c('minimoTeoria')} keyboardType="decimal-pad" estilo={{ flex: 1 }} />
        <Campo etiqueta="Asistencia mínima (%)" value={f.minimoAsistencia} onChangeText={c('minimoAsistencia')} keyboardType="decimal-pad" estilo={{ flex: 1 }} />
      </View>
      {conLab && (
        <>
          <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>Cómo cuenta el laboratorio</Text>
          <Segmentado
            opciones={[{ valor: 'separado', texto: 'Aparte' }, { valor: 'combinado', texto: 'Junto con la teoría' }]}
            valor={f.modo}
            onCambio={(modo) => onCambio({ ...f, modo })}
            estilo={{ marginBottom: espacio.m }}
          />
          <View style={{ flexDirection: 'row', gap: espacio.m }}>
            {f.modo === 'separado' ? (
              <Campo key="minimoLab" etiqueta="Laboratorio mínimo (%)" value={f.minimoLab} onChangeText={c('minimoLab')} keyboardType="decimal-pad" estilo={{ flex: 1 }} />
            ) : (
              <Campo key="pesoLab" etiqueta="Peso del lab. en el total (%)" value={f.pesoLab} onChangeText={c('pesoLab')} keyboardType="decimal-pad" estilo={{ flex: 1 }} />
            )}
            <Campo etiqueta="Asistencia al lab. (%)" value={f.minimoAsistenciaLab} onChangeText={c('minimoAsistenciaLab')} keyboardType="decimal-pad" estilo={{ flex: 1 }} />
          </View>
          <Campo
            etiqueta="Peso del lab. en el promedio de firma (%)"
            ayuda="Vacío = 50: el promedio es (teoría + laboratorio) / 2. Ponele otro número si la cátedra cuenta distinto."
            value={f.pesoLabPromedio}
            onChangeText={c('pesoLabPromedio')}
            keyboardType="decimal-pad"
          />
        </>
      )}
      <Campo etiqueta="Aclaración (opcional)" value={f.notas} onChangeText={c('notas')} multiline placeholder="Por ejemplo: la cátedra pidió otro cálculo." />
    </View>
  );
}

/** Interruptor con título y detalle, para los formularios del panel. */
export function Interruptor({ valor, onCambio, titulo, detalle }: { valor: boolean; onCambio: (v: boolean) => void; titulo: string; detalle?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.s }}>
      <View style={{ flex: 1 }}>
        <Text style={s.filaTitulo}>{titulo}</Text>
        {detalle ? <Text style={s.filaDetalle}>{detalle}</Text> : null}
      </View>
      <Switch value={valor} onValueChange={onCambio} accessibilityLabel={titulo} trackColor={{ true: fondos.marino, false: colores.linea }} thumbColor={colores.blanco} />
    </View>
  );
}
