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
| Sender name | `Portal CEQ` |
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
| Confirm signup | Confirmá tu cuenta del Portal CEQ | `confirmar-cuenta.html` |
| Reset password | Tu contraseña nueva del Portal CEQ | `restablecer-contrasena.html` |
| Magic link | Recuperá tu PIN del Portal CEQ | `enlace-magico.html` |

El "Magic link" solo lo usa "¿Olvidaste tu PIN?" (la app no inicia sesión
con enlace), por eso habla del PIN.

## 4. Correo de invitación para ser admin (API de Brevo)

Desde el panel (Admins) un admin invita a otra persona por correo. Ese correo
no es de Supabase Auth: lo manda la base por la **API de Brevo** (con pg_net,
como las notificaciones), así que necesita una **clave de API** de Brevo
(SMTP & API → API Keys; no es la clave SMTP) y un remitente verificado.
Se guardan una sola vez en Supabase Vault, desde el SQL Editor:

```sql
select vault.create_secret('xkeysib-…', 'brevo_api_key');
select vault.create_secret('remitente@verificado.en.brevo', 'correo_remitente');
```

Para cambiarlas después: `select vault.update_secret(id, 'nuevo valor') from vault.secrets where name = 'brevo_api_key';`.
Sin esas dos, la invitación igual se crea (la persona la ve en Inicio y, si ya
tiene cuenta, le llega una notificación), pero el panel muestra "El correo no
salió: falta la clave de Brevo en Supabase".

El botón del correo lleva a `abrir.html?ruta=invitacion-admin` (en
ceqinformatica.github.io), que abre la app en la invitación. **Antes de cargar la
clave de Brevo hay que publicar ese cambio de `abrir.html`** (PR
ceqinformatica.github.io#4): con la página vieja, el link se abre como una
confirmación de correo y no lleva a la invitación.

La invitación solo se puede aceptar con una cuenta que tenga **ese correo
confirmado**, así que en Authentication hay que dejar activo **Confirm email**
(Sign In / Providers → Email) y no habilitar proveedores de acceso (OAuth) que
no verifiquen el correo: con cualquiera de las dos cosas, alguien podría crear
una cuenta con el correo de otra persona y aceptar su invitación.

Antes de correr la migración en producción, conviene confirmar que `anon` y
`authenticated` no tienen permisos sobre el esquema `net` (si los tuvieran,
podrían usar pg_net para mandar pedidos HTTP). En el SQL Editor tiene que dar
todo `false`:

```sql
select r, has_schema_privilege(r, 'net', 'USAGE') as usa_net,
       has_function_privilege(r, 'net.http_post(text, jsonb, jsonb, jsonb, integer)', 'EXECUTE') as manda_pedidos
  from unnest(array['anon', 'authenticated']) r;
```
