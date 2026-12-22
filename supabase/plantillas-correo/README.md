# Correos de Supabase (Brevo)

Los correos de acceso (confirmar cuenta, contraseña nueva y enlace para
recuperar el PIN) salen por el SMTP de **Brevo**, el mismo que usa la página
de reservas. Sin SMTP propio, Supabase solo entrega a los miembros del equipo
y unos pocos por hora.

## 1. SMTP de Brevo en Supabase

Supabase → Authentication → Emails → **SMTP Settings** → Enable custom SMTP:

| Campo | Valor |
| --- | --- |
| Sender email | un remitente verificado en Brevo (por ejemplo, el del CEQ) |
| Sender name | `Portal FCQ` |
| Host | `smtp-relay.brevo.com` |
| Port | `587` |
| Username | el "Login" SMTP que muestra Brevo (SMTP & API → SMTP) |
| Password | una **clave SMTP** de Brevo (SMTP & API → SMTP → Generate a new SMTP key) |

Después, en Authentication → Rate Limits, subir "emails per hour" (con SMTP
propio se puede; 30 alcanza).

## 2. Direcciones de retorno

Authentication → URL Configuration → Redirect URLs: tienen que estar
**`ceqapp://**`**, **`https://ceqinformatica.github.io/abrir.html**`** (la
página que reciben los enlaces de los correos con la app instalada: Gmail no
deja saltar solo a ceqapp:// y quedaba en blanco). **No** agregar `exp://**`
en producción: con ese comodín un enlace de acceso puede volver a cualquier
app abierta en Expo Go, también la de otra persona. Para probar con Expo Go,
usar un proyecto de Supabase de pruebas.
Tienen que ser con comodín: la app agrega `?sb_flow_id=…` a cada dirección de
retorno, y Supabase compara también esa parte, así que direcciones exactas
(`ceqapp://auth/pin`) dejarían de coincidir y fallarían el registro, la
contraseña nueva, Google/Microsoft por navegador y el enlace del PIN.

## 3. Plantillas en castellano

Authentication → Emails → Templates:

| Plantilla | Asunto | Archivo |
| --- | --- | --- |
| Confirm signup | Confirmá tu cuenta del Portal FCQ | `confirmar-cuenta.html` |
| Reset password | Tu contraseña nueva del Portal FCQ | `restablecer-contrasena.html` |
| Magic link | Recuperá tu PIN del Portal FCQ | `enlace-magico.html` |

El "Magic link" solo lo usa "¿Olvidaste tu PIN?" (la app no inicia sesión
con enlace), por eso habla del PIN.

## 4. Correo de invitación para ser admin (SMTP de Brevo)

Desde el panel (Admins) un admin invita a otra persona por correo. Ese correo
no es de Supabase Auth: lo manda la función de Supabase
`correo-invitacion-admin` (`supabase/functions/`) por el **SMTP de Brevo**.
Las claves SMTP de Brevo no tienen el bloqueo por IP de las claves de API, así
que no importa desde qué IP salga Supabase. La base no puede hablar SMTP, así
que solo le avisa a la función el id de la invitación, con un secreto compartido.

Pasos, una sola vez:

1. **Subir la función.** En Supabase → Edge Functions → Deploy a new function
   → Via Editor, nombre `correo-invitacion-admin`, pegar
   `supabase/functions/correo-invitacion-admin/index.ts` y desactivar
   **Verify JWT** (la llama la base, sin sesión). Con la consola:
   `supabase functions deploy correo-invitacion-admin --no-verify-jwt`.
2. **Secretos de la función** (Edge Functions → Secrets):
   - `BREVO_SMTP_USUARIO`: el "Login" SMTP que muestra Brevo (SMTP y API → SMTP).
   - `BREVO_SMTP_CLAVE`: una clave SMTP de Brevo (no la clave de API).
   - `CORREO_REMITENTE`: un remitente verificado en Brevo.
   - `CORREO_FUNCION_SECRETO`: un texto largo al azar (16 caracteres o más).
   Supabase no deja salir por los puertos 25 ni 587: la función usa el **465**
   de `smtp-relay.brevo.com`. Si alguna vez no conecta, se puede agregar
   `BREVO_SMTP_PUERTO` = `2525` (con STARTTLS). Otro puerto no se acepta.
   `supabase/config.toml` ya deja la función con Verify JWT apagado para la
   consola.
3. **Dos secretos en Vault** (SQL Editor), para que la base sepa adónde avisar:

```sql
select vault.create_secret('https://<proyecto>.supabase.co/functions/v1/correo-invitacion-admin', 'url_funcion_correo');
select vault.create_secret('<el mismo texto que CORREO_FUNCION_SECRETO>', 'secreto_funcion_correo');
```

Sin esos pasos, la invitación igual se crea (la persona la ve en Inicio y, si ya
tiene cuenta, le llega una notificación) y en el panel se puede **compartir** a
mano (WhatsApp u otra app) con el botón "Compartir invitación".

El botón del correo lleva a `abrir.html?ruta=invitacion-admin` (en
ceqinformatica.github.io), que abre la app en la invitación.

La invitación solo se puede aceptar con una cuenta que tenga **ese correo
confirmado**, así que en Authentication hay que dejar activo **Confirm email**
(Sign In / Providers → Email) y no habilitar proveedores de acceso (OAuth) que
no verifiquen el correo: con cualquiera de las dos cosas, alguien podría crear
una cuenta con el correo de otra persona y aceptar su invitación.

**Antes de aplicar la migración** hay que confirmar que `anon` y
`authenticated` no tienen permisos sobre el esquema `net`: si los tienen,
podrían usar pg_net para mandar pedidos HTTP desde la base. En el SQL Editor
tiene que dar todo `false`; si algo da `true`, primero hay que cerrarlo:

```sql
select r, has_schema_privilege(r, 'net', 'USAGE') as usa_net,
       has_function_privilege(r, 'net.http_post(text, jsonb, jsonb, jsonb, integer)', 'EXECUTE') as manda_pedidos
  from unnest(array['anon', 'authenticated']) r;
```

La versión anterior mandaba el correo por la API de Brevo (secretos de Vault
`brevo_api_key` y `correo_remitente`). Ya no se usan: se pueden borrar de Vault
(`delete from vault.secrets where name in ('brevo_api_key', 'correo_remitente');`),
y en Brevo la clave de API "Portal FCQ invitaciones admin" y la IP de Supabase
que se había autorizado.
