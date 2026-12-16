import { PantallaLegal } from '../components/DocumentoLegal';
import { TERMINOS } from '../lib/legal';

/** Términos y condiciones, dentro de la app (con o sin sesión). */
export default function Terminos() {
  return <PantallaLegal documento={TERMINOS} />;
}
