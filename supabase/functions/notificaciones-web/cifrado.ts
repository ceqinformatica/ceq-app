// Cómo se le habla al servicio de notificaciones de un navegador: el mensaje cifrado para ese navegador (RFC 8291 y
// 8188) y la firma del que manda (VAPID, RFC 8292). Google, Apple o Mozilla lo entregan sin poder leerlo.
// Solo con lo que trae cualquier entorno (crypto.subtle), para probarlo con node --test.

type Bytes = Uint8Array<ArrayBuffer>;
const texto = (t: string): Bytes => new TextEncoder().encode(t) as Bytes;
const juntar = (...partes: Uint8Array[]): Bytes => {
  const r = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) { r.set(p, i); i += p.length; }
  return r;
};
export const aBase64Url = (b: Uint8Array): string => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
export const deBase64Url = (t: string): Bytes => Uint8Array.from(atob(t.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

const P256 = { name: 'ECDH', namedCurve: 'P-256' } as const;

async function derivar(sal: Bytes, material: Bytes, info: Bytes, largo: number): Promise<Bytes> {
  const clave = await crypto.subtle.importKey('raw', material, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sal, info }, clave, largo * 8));
}

/** El mensaje, para un solo navegador. `par` y `sal` son nuevos en cada envío; se pasan solo para probarlo con el ejemplo de la norma. */
export async function cifrar(
  mensaje: string,
  destino: { p256dh: string; auth: string },
  par?: CryptoKeyPair,
  sal: Bytes = crypto.getRandomValues(new Uint8Array(16)),
): Promise<Bytes> {
  const deEl = deBase64Url(destino.p256dh);
  const mio = par ?? ((await crypto.subtle.generateKey(P256, true, ['deriveBits'])) as CryptoKeyPair);
  const miPublica = new Uint8Array(await crypto.subtle.exportKey('raw', mio.publicKey));
  const suya = await crypto.subtle.importKey('raw', deEl, P256, false, []);
  const compartido = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: suya }, mio.privateKey, 256));
  const material = await derivar(deBase64Url(destino.auth), compartido, juntar(texto('WebPush: info\0'), deEl, miPublica), 32);
  const clave = await derivar(sal, material, texto('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await derivar(sal, material, texto('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', clave, 'AES-GCM', false, ['encrypt']);
  // El 2 del final dice que es el último pedazo: los mensajes son cortos y van en uno solo.
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, juntar(texto(mensaje), new Uint8Array([2]))));
  return juntar(sal, new Uint8Array([0, 0, 16, 0, miPublica.length]), miPublica, cifrado);
}

/** Un par nuevo para firmar los envíos: la parte pública va a los navegadores y la privada, a Vault. */
export async function crearClave(): Promise<{ publica: string; privada: string }> {
  const par = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', par.privateKey);
  return {
    publica: aBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey))),
    privada: JSON.stringify({ kty, crv, x, y, d }),
  };
}

/** La firma para un servicio. Vale 12 horas (la norma no deja más de 24) y sirve para todos los envíos a ese servicio. */
export async function firmar(clave: { publica: string; privada: string }, endpoint: string, contacto: string, ahora = Date.now()): Promise<string> {
  const privada = await crypto.subtle.importKey('jwk', JSON.parse(clave.privada), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const parte = (o: unknown) => aBase64Url(texto(JSON.stringify(o)));
  const datos = `${parte({ typ: 'JWT', alg: 'ES256' })}.${parte({ aud: new URL(endpoint).origin, exp: Math.floor(ahora / 1000) + 12 * 3600, sub: contacto })}`;
  const firma = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privada, texto(datos));
  return `vapid t=${datos}.${aBase64Url(new Uint8Array(firma))}, k=${clave.publica}`;
}

/** Solo los servicios de los navegadores. La base ya lo controla al anotar uno; acá se mira de nuevo antes de hacer el pedido. */
export function esServicioDeNavegador(endpoint: string): boolean {
  let u: URL;
  try { u = new URL(endpoint); } catch { return false; }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return false;
  return u.hostname === 'fcm.googleapis.com' || /(^|\.)(push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(u.hostname);
}

export type Resultado = 'enviado' | 'no_existe' | 'despues' | 'error';
/** Qué hacer según lo que contestó el servicio. Solo 404 y 410 dicen que ese navegador ya no está: con otro error no se borra a nadie. */
export function resultadoDe(estado: number): Resultado {
  if (estado >= 200 && estado < 300) return 'enviado';
  if (estado === 404 || estado === 410) return 'no_existe';
  if (estado === 429 || estado >= 500) return 'despues';
  return 'error';
}
