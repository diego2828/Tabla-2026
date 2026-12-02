# Puesta a punto de Supabase

El proyecto es: https://supabase.com/dashboard/project/ijbzetgsoehpbunulmrc

---

> ⚠️ **Los SQL viejos reabren permisos.** Si ya corriste `supabase-roles.sql`
> (sección "Login obligatorio, procurador y grupo"), correr de nuevo
> `supabase-seguridad.sql`, `supabase-temporadas.sql`, `supabase-fotos.sql` o
> `supabase-schema*.sql` vuelve a dejar leer sin sesión y/o escribir a
> cualquier cuenta. Si lo hacés, **corré `supabase-roles.sql` otra vez**
> enseguida. Las secciones A, B, temporadas y fotos son historia: ya están
> hechas.

## A. Cerrar la escritura al escribano (hacelo una sola vez)

Hasta ahora cualquiera que abriera la página podía escribir en las tablas:
la clave anónima viaja al navegador de todo el mundo (eso es normal y está
bien), pero las políticas de la base decían "dejá escribir a cualquiera".
El PIN solo escondía los botones.

Estos dos pasos lo cierran de verdad. **Hacelos en este orden**: si creás el
usuario pero no corrés el SQL, sigue abierto; si corrés el SQL pero no creás
el usuario, no vas a poder entrar.

### Paso 1 — Crear el usuario escribano

1. Panel de Supabase → **Authentication** → **Users**
2. Botón **Add user** → **Create new user**
3. Completá:
   - **Email**: `escribano@tablacavani.app`
     (tiene que ser exactamente este: es el que busca `script.js`)
   - **Password**: una clave nueva, larga (no uses el PIN viejo)
   - **Auto Confirm User**: ✅ **tildado** (si no, Supabase espera que
     confirmes un mail que nunca va a llegar a esa dirección)
4. **Create user**

> La clave queda guardada solo acá, cifrada. No está en el código, ni en
> GitHub, ni la sabe nadie más. Si la perdés: Authentication → Users → los
> tres puntos del usuario → **Reset password**.
>
> Elegí una clave nueva. La anterior quedó en el historial público de
> GitHub y hay que darla por quemada.

### Paso 2 — Correr las políticas nuevas

1. Panel de Supabase → **SQL Editor** → **New query**
2. Pegá todo el contenido de **`supabase-seguridad.sql`**
3. **Run**
4. Al final te va a listar 12 políticas. Mirá la columna `roles`:
   - las 3 de `SELECT` deben decir `{public}` (todos pueden mirar la tabla)
   - las 9 de `INSERT` / `UPDATE` / `DELETE` deben decir `{authenticated}`

Si alguna de escritura todavía dice `{public}`, quedó una política vieja con
otro nombre: borrala desde Authentication → Policies y volvé a correr el SQL.

### Paso 3 — Comprobar que quedó cerrado de verdad

Pegá esto en la Terminal. Intenta escribir sin sesión, con un dato inválido
a propósito, así **no crea nada pase lo que pase**:

```bash
curl -s -X POST "https://ijbzetgsoehpbunulmrc.supabase.co/rest/v1/participants" \
  -H "apikey: $(grep -o 'eyJ[A-Za-z0-9._-]*' supabase-config.js | head -1)" \
  -H "Authorization: Bearer $(grep -o 'eyJ[A-Za-z0-9._-]*' supabase-config.js | head -1)" \
  -H "Content-Type: application/json" -d '{"starting_points":0}'
```

| Respuesta | Significa |
|---|---|
| `"code":"42501"` · *violates row-level security policy* | ✅ **Cerrado.** Sin sesión no se puede escribir |
| `"code":"23502"` · *null value in column "name"* | ❌ **Abierto todavía.** El SQL no corrió, o quedaron políticas viejas |

Antes de aplicar el arreglo esto daba `23502`. Tiene que dar `42501`.

### Paso 4 — Probar la aplicación

1. Abrí `index.html`
2. Sin entrar **no se ve la tabla** (solo la portada): es lo esperado desde
   `supabase-roles.sql`, que exige login para leer
3. En la portada, entrá como escribano con una clave equivocada → "Esa no es.
   Probá de nuevo o preguntale al escribano."
4. Entrá con tu clave real → se habilitan Participante, Exportar y Nueva juntada
5. Cargá algo y verificá en Table Editor que se guardó
6. **Salir** → volvés a la portada

---

## B. Si alguna vez tenés que recrear las tablas desde cero

1. SQL Editor → pegá `supabase-schema.sql` → Run (crea las tablas con
   políticas abiertas)
2. Después, en este orden: `supabase-temporadas.sql` → `supabase-fotos.sql` →
   **`supabase-roles.sql`, siempre el último**. `supabase-roles.sql` es el que
   cierra todo; cualquier SQL viejo que corras después lo vuelve a abrir.
   (`supabase-seguridad.sql` ya no hace falta: `supabase-roles.sql` lo
   reemplaza.)

---

## Si algo falla

Abrí la consola del navegador (F12 → Console).

| Lo que ves | Qué pasa |
|---|---|
| `Supabase inicializado correctamente` | La conexión está bien |
| "Esa no es…" con la clave buena | El usuario no existe, el email no es exactamente el de la cuenta, o quedó sin **Auto Confirm** |
| Guardar falla con error de *row-level security* | Entraste bien pero la sesión venció: salí y volvé a entrar |
| La tabla se ve vacía sin entrar | Es lo esperado: sin sesión no se ve nada (ver "Login obligatorio, procurador y grupo") |
| La tabla se ve vacía habiendo entrado | La cuenta no está en `app_roles`: volvé a correr `supabase-roles.sql` |

## Varias tablas y la tabla global

La web ya sabe mostrar varias tablas (una por temporada) y una global que las
suma, pero la base tiene que tener las tablas nuevas. Hasta que se corra el
SQL, la web sigue mostrando la Tabla 2026 como siempre.

1. Supabase → SQL Editor → New query.
2. Pegá todo `supabase-temporadas.sql` y dale Run. No borra nada. **Si ya
   corriste `supabase-roles.sql`, después de esto corrélo otra vez** (este
   reabre la lectura sin sesión).
3. La verificación del final tiene que mostrar «Tabla 2026» con todas las
   juntadas y los participantes, y `juntadas_sin_tabla = 0`.

Después, entrando como escribano, aparecen «Nueva tabla» y «Editar tabla»
arriba, al lado de las pestañas. Para cargar un año viejo sin el detalle de
cada juntada: creá la tabla y cargá a cada uno con «Participante» poniendo su
puntaje final como puntos iniciales.

Orden importante: subí primero esta versión de la web y después corré el
SQL. El SQL hace obligatoria la tabla de cada juntada, y la versión vieja de
la web no la manda.

## Fotos de los participantes

1. Supabase → SQL Editor → New query → pegá todo `supabase-fotos.sql` → Run.
   Agrega la columna `photo_url` y crea la carpeta pública `fotos` en Storage
   (mirar es público; subir, cambiar y borrar exige la sesión del escribano).
   **Si ya corriste `supabase-roles.sql`, después de esto corrélo otra vez**
   (este deja subir y borrar fotos a cualquier cuenta).
2. Entrando como escribano, tocá a alguien en la tabla: en su panel aparecen
   «Cambiar foto» y «Quitar foto». La web recorta la foto al cuadrado y la
   achica a 320px antes de subirla.

Hasta que se corra el SQL, cada uno se ve con su inicial en su color.

## Login obligatorio, procurador y grupo

Con esto la tabla deja de ser pública: sin entrar no se ve nada (solo la
portada con las caras). Hay tres cuentas:

| Cuenta | Quién la usa | Qué puede |
|---|---|---|
| `escribano@tablacavani.app` | vos | todo: cargar, editar, borrar, fotos, aprobar o rechazar propuestas |
| `procurador@tablacavani.app` | el amigo procurador | mirar todo y **proponer** juntadas nuevas (con puntajes) y participantes nuevos; no se aplican hasta que el escribano las aprueba |
| `grupo@tablacavani.app` | los 7, clave compartida | solo mirar |

Además marca a Franco como expulsado (desde el 2 de diciembre de 2026,
"Mexicano"). Sus puntos no se tocan.

### Paso 1 — Crear las dos cuentas nuevas

Igual que la del escribano: **Authentication** → **Users** → **Add user** →
**Create new user**, una vez para cada una:

- **Email**: `procurador@tablacavani.app` (y después `grupo@tablacavani.app`),
  exactamente así
- **Password**: la clave que le vas a pasar a cada uno. Claves **nuevas**,
  que no se parezcan al PIN viejo ni a la del escribano. La del grupo la
  comparten los 7: **no se la pasen a Franco**.
- **Auto Confirm User**: ✅ **tildado** (si no, Supabase espera que confirmen
  un mail que nunca llega)

### Paso 2 — Apagar los registros nuevos

**Authentication** → **Sign In / Providers** (en algunos paneles:
**Providers** → **Email**) → **Allow new users to sign up** → **apagado** →
**Save**.

Por qué: la clave anónima viaja en la página, y con los registros prendidos
cualquiera podría crearse una cuenta propia desde la consola del navegador.
Esa cuenta igual no vería nada (los permisos salen de la lista de tres
cuentas, no de "tener sesión"), pero así ni siquiera puede existir. Las
cuentas se crean solo a mano, desde el panel.

Dejá también prendido **Secure email change** (viene prendido): así nadie
puede cambiarle el mail a una cuenta sin confirmarlo.

### Paso 3 — Correr el SQL, subir la web y esperar

El orden completo es: **crear las cuentas (paso 1) → apagar los registros
(paso 2) → correr el SQL → subir la web → esperar a que GitHub Pages la
publique**.

1. **SQL Editor** → **New query** → pegá todo **`supabase-roles.sql`** → **Run**.
   Va en una transacción: si algo falla, no queda nada a medias. Se puede
   correr más de una vez.
2. Enseguida, subí la versión nueva de la web (push a GitHub).
3. Esperá **1 a 10 minutos** a que GitHub Pages la publique (y recargá la
   página).

**Avisale al grupo antes:** en ese rato, quien tenga abierta la web vieja ve
la tabla **vacía**. **No se borró nada**: es que ahora sin entrar no se lee.
Apenas la web nueva esté publicada aparece la portada para entrar.

### Paso 4 — Mirar la verificación del final del SQL

El SQL Editor muestra solo el último resultado, así que la verificación es
**una sola fila**:

- `resultado` tiene que decir **OK**. Si dice **REVISAR**, mirá las demás
  columnas:
  - `roles`: las 3 cuentas con su rol
  - `franco`: `Franco (2026-12-02, Mexicano)`. Si dice `NO ENCONTRADO`, el
    participante no se llama "Franco" en la tabla (en **Messages** también
    aparece un WARNING): corregí el nombre y volvé a correr el SQL
  - `politicas_tablas` = 20, `politicas_propuestas` = 3, `politicas_fotos` = 4
  - `politicas_abiertas` = 0 (si no, quedó alguna política sin
    `app_role()`, por ejemplo una de fotos creada a mano: borrala en
    Authentication → Policies y volvé a correr el SQL)
  - `anon_landing`, `auth_app_role`, `auth_approve` en `true`;
    `anon_approve`, `anon_reject` en `false`

### Paso 5 — Comprobar con curl que sin sesión ya no se lee

Desde la carpeta del proyecto, en la Terminal:

```bash
KEY=$(grep -o 'eyJ[A-Za-z0-9._-]*' supabase-config.js | head -1)
URL=https://ijbzetgsoehpbunulmrc.supabase.co

# 1. Leer participantes sin sesión
curl -s "$URL/rest/v1/participants?select=name" -H "apikey: $KEY" -H "Authorization: Bearer $KEY"

# 2. Las caras de la portada sin sesión
curl -s -X POST "$URL/rest/v1/rpc/landing_faces" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" -d '{}'
```

| Comando | Respuesta correcta | Si sale otra cosa |
|---|---|---|
| 1 | `[]` (lista vacía) | ❌ Si salen los nombres, la lectura sigue pública: el SQL no corrió o quedó una política vieja |
| 2 | los 8 con `name`, `photo_url` y `expelled` (`true` solo Franco), **sin puntos** | ❌ Si da error `PGRST202`, el SQL no corrió |

### Paso 6 — Probar las tres cuentas en la web

1. Sin entrar: solo la portada.
2. Con `grupo@`: se ve todo, no aparece ningún botón para cargar.
3. Con `procurador@`: se ve todo y se puede proponer una juntada o un
   participante; no se puede cargar ni editar directo.
4. Con `escribano@`: aparece el panel de propuestas; aprobá una y fijate que
   la juntada aparece en la tabla.

### Si algo falla

| Lo que ves | Qué pasa |
|---|---|
| Entrás bien pero la tabla está vacía | La cuenta no está en la lista de roles: el mail tiene que ser exactamente uno de los tres. Volvé a correr `supabase-roles.sql` |
| "Solo el escribano puede aprobar propuestas" | Estás con la cuenta del procurador o del grupo |
| La clave del grupo dejó de andar | Cualquiera que tenga la clave del grupo puede cambiarla desde la consola del navegador (`supabase.auth.updateUser`); no se puede impedir sin un servidor propio. Si pasa: **Authentication** → **Users** → `grupo@tablacavani.app` → **Reset password** / cambiar la clave, y pasales la nueva a los 7 |
| "Ya tenés 20 propuestas pendientes…" | El procurador tiene 20 sin revisar: aprobá o rechazá algunas |
| "La propuesta ya fue aprobada" | Alguien (o un doble clic) ya la aprobó: no se duplica nada |
| Aprobar falla con un mensaje sobre un participante o una fecha | Algo cambió desde que se propuso (por ejemplo, se expulsó a alguien). Rechazala con una nota y que la vuelva a cargar |

Para agregar o cambiar una cuenta más adelante, en el SQL Editor:

```sql
INSERT INTO public.app_roles (email, role) VALUES ('nuevo@tablacavani.app', 'grupo')
ON CONFLICT (email) DO UPDATE SET role = EXCLUDED.role;
```
