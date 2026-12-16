import { PantallaLegal } from '../components/DocumentoLegal';
import { PRIVACIDAD } from '../lib/legal';

/** Política de privacidad, dentro de la app (con o sin sesión). */
export default function Privacidad() {
  return <PantallaLegal documento={PRIVACIDAD} />;
}
