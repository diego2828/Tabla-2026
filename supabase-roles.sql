-- ===================================================================
-- TABLA CAVANI - Login obligatorio, tres cuentas y propuestas
-- ===================================================================
--
-- QUÉ HACE
--   - Crea "app_roles": qué cuenta tiene qué rol.
--       escribano@tablacavani.app   -> escribano  (lee y escribe todo)
--       procurador@tablacavani.app  -> procurador (lee todo y propone)
--       grupo@tablacavani.app       -> grupo      (solo mira)
--   - Sin sesión ya NO se ve nada: leer exige entrar con una de esas tres
--     cuentas. Una cuenta cualquiera que no esté en app_roles tampoco ve nada.
--   - Escribir en las tablas y en la carpeta de fotos: solo el escribano.
--   - Agrega participants.expelled_at y participants.expelled_label y marca
--     a Franco como expulsado (2026-12-02, "Mexicano").
--   - Crea landing_faces(): lo único que se ve sin sesión (nombre, foto y si
--     está expulsado; nada de puntos ni juntadas). La carpeta de fotos sigue
--     siendo pública para mirar.
--   - Crea "proposals": el procurador propone juntadas nuevas (con puntajes)
--     o participantes nuevos; quedan pendientes hasta que el escribano las
--     aprueba (se aplican) o las rechaza, con approve_proposal() y
--     reject_proposal().
--
-- QUÉ NO HACE
--   - No borra ninguna tabla, columna, juntada, puntaje ni foto.
--
-- ORDEN DE DESPLIEGUE (el mismo que INSTRUCCIONES_SUPABASE.md, sección
-- "Login obligatorio, procurador y grupo")
--   1. Crear las cuentas procurador@ y grupo@ (Auto Confirm).
--   2. Apagar los registros nuevos (Allow new users to sign up = off).
--   3. Correr ESTE archivo.
--   4. Enseguida, subir la web nueva (push a GitHub).
--   5. Esperar 1 a 10 minutos a que GitHub Pages la publique.
--   Mientras tanto, quien tenga abierta la web vieja ve la tabla VACÍA.
--   No se borró nada: es que ahora leer exige entrar. Avisale al grupo.
--
-- ¡OJO CON LOS SQL VIEJOS! Si después de esto corrés supabase-seguridad.sql,
-- supabase-temporadas.sql, supabase-fotos.sql o supabase-schema*.sql, vuelven
-- a abrir los permisos. Si lo hacés, corré este archivo otra vez.
--
-- CÓMO CORRERLO
--   Panel de Supabase -> SQL Editor -> New query -> pegar todo -> Run.
--   Todo va dentro de una transacción: si algo falla, no queda nada a medias.
--   Es idempotente: se puede correr más de una vez sin romper ni duplicar.
--
-- Requiere haber corrido antes supabase-seguridad.sql,
-- supabase-temporadas.sql y supabase-fotos.sql.
-- ===================================================================

BEGIN;

-- ===================================================================
-- 1. Roles
-- ===================================================================
-- La tabla no se puede leer ni escribir desde la web (RLS activo, sin
-- políticas y sin permisos). Para saber el rol propio, la web llama a
-- rpc('app_role').

CREATE TABLE IF NOT EXISTS public.app_roles (
    email      TEXT PRIMARY KEY CHECK (email = lower(email)),
    role       TEXT NOT NULL CHECK (role IN ('escribano', 'procurador', 'grupo')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.app_roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_roles FROM PUBLIC, anon, authenticated;

INSERT INTO public.app_roles (email, role) VALUES
    ('escribano@tablacavani.app',  'escribano'),
    ('procurador@tablacavani.app', 'procurador'),
    ('grupo@tablacavani.app',      'grupo')
ON CONFLICT (email) DO UPDATE SET role = EXCLUDED.role;

-- El rol de quien hace el pedido, sacado del token que firma Supabase
-- (no se puede falsificar desde el navegador). NULL sin sesión o si la
-- cuenta no está en app_roles.
CREATE OR REPLACE FUNCTION public.app_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT r.role
    FROM public.app_roles r
    WHERE r.email = lower(auth.jwt() ->> 'email')
$$;

-- anon también la necesita: las políticas de lectura la evalúan y, sin
-- sesión, simplemente devuelve NULL.
REVOKE ALL ON FUNCTION public.app_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_role() TO anon, authenticated;

-- ===================================================================
-- 2. Expulsión
-- ===================================================================

ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS expelled_at    DATE;
ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS expelled_label TEXT;

-- Solo si todavía no está marcado: si el escribano después cambia la
-- fecha o el texto a mano, correr esto de nuevo no lo pisa.
-- Si no encuentra a nadie llamado Franco, avisa (WARNING en Messages y
-- "franco" = NO ENCONTRADO en la verificación del final).
DO $$
DECLARE
    v_marked INT;
BEGIN
    UPDATE public.participants
    SET expelled_at = DATE '2026-12-02',
        expelled_label = 'Mexicano'
    WHERE lower(btrim(name)) = 'franco'
      AND expelled_at IS NULL;
    GET DIAGNOSTICS v_marked = ROW_COUNT;

    IF v_marked = 0 AND NOT EXISTS (
        SELECT 1 FROM public.participants
        WHERE lower(btrim(name)) = 'franco' AND expelled_at IS NOT NULL
    ) THEN
        RAISE WARNING 'No hay ningún participante llamado Franco: no se marcó a nadie como expulsado. Revisá el nombre en la tabla participants.';
    END IF;
END
$$;

-- ===================================================================
-- 3. Políticas de las tablas: leer con rol, escribir solo el escribano
-- ===================================================================
-- (SELECT public.app_role()) entre paréntesis: Postgres la calcula una vez
-- por consulta y no una vez por fila.

ALTER TABLE public.participants        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_scores        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_participants ENABLE ROW LEVEL SECURITY;

-- 3a. Borrar las políticas viejas, por nombre.
--     De supabase-schema.sql / supabase-schema-clean.sql:
DROP POLICY IF EXISTS "Permitir lectura pública de participantes"  ON public.participants;
DROP POLICY IF EXISTS "Permitir inserción de participantes"        ON public.participants;
DROP POLICY IF EXISTS "Permitir actualización de participantes"    ON public.participants;
DROP POLICY IF EXISTS "Permitir eliminación de participantes"      ON public.participants;
DROP POLICY IF EXISTS "Permitir lectura pública de eventos"        ON public.events;
DROP POLICY IF EXISTS "Permitir inserción de eventos"              ON public.events;
DROP POLICY IF EXISTS "Permitir actualización de eventos"          ON public.events;
DROP POLICY IF EXISTS "Permitir eliminación de eventos"            ON public.events;
DROP POLICY IF EXISTS "Permitir lectura pública de puntajes"       ON public.event_scores;
DROP POLICY IF EXISTS "Permitir inserción de puntajes"             ON public.event_scores;
DROP POLICY IF EXISTS "Permitir actualización de puntajes"         ON public.event_scores;
DROP POLICY IF EXISTS "Permitir eliminación de puntajes"           ON public.event_scores;
--     De supabase-seguridad.sql (y las de escritura, que este archivo recrea):
DROP POLICY IF EXISTS "Lectura pública de participantes"   ON public.participants;
DROP POLICY IF EXISTS "Lectura pública de juntadas"        ON public.events;
DROP POLICY IF EXISTS "Lectura pública de puntajes"        ON public.event_scores;
DROP POLICY IF EXISTS "Escribano inserta participantes"    ON public.participants;
DROP POLICY IF EXISTS "Escribano actualiza participantes"  ON public.participants;
DROP POLICY IF EXISTS "Escribano borra participantes"      ON public.participants;
DROP POLICY IF EXISTS "Escribano inserta juntadas"         ON public.events;
DROP POLICY IF EXISTS "Escribano actualiza juntadas"       ON public.events;
DROP POLICY IF EXISTS "Escribano borra juntadas"           ON public.events;
DROP POLICY IF EXISTS "Escribano inserta puntajes"         ON public.event_scores;
DROP POLICY IF EXISTS "Escribano actualiza puntajes"       ON public.event_scores;
DROP POLICY IF EXISTS "Escribano borra puntajes"           ON public.event_scores;
--     De supabase-temporadas.sql:
DROP POLICY IF EXISTS "Lectura pública de tablas"      ON public.seasons;
DROP POLICY IF EXISTS "Escribano inserta tablas"       ON public.seasons;
DROP POLICY IF EXISTS "Escribano actualiza tablas"     ON public.seasons;
DROP POLICY IF EXISTS "Escribano borra tablas"         ON public.seasons;
DROP POLICY IF EXISTS "Lectura pública de planteles"   ON public.season_participants;
DROP POLICY IF EXISTS "Escribano inserta planteles"    ON public.season_participants;
DROP POLICY IF EXISTS "Escribano actualiza planteles"  ON public.season_participants;
DROP POLICY IF EXISTS "Escribano borra planteles"      ON public.season_participants;
--     Las de lectura de este archivo, por si se corre dos veces:
DROP POLICY IF EXISTS "Con rol lee participantes"  ON public.participants;
DROP POLICY IF EXISTS "Con rol lee juntadas"       ON public.events;
DROP POLICY IF EXISTS "Con rol lee puntajes"       ON public.event_scores;
DROP POLICY IF EXISTS "Con rol lee tablas"         ON public.seasons;
DROP POLICY IF EXISTS "Con rol lee planteles"      ON public.season_participants;

-- 3b. Red de seguridad: si quedó alguna política con otro nombre (por
--     ejemplo creada a mano desde el panel), también se borra. Si no,
--     una política vieja USING (true) dejaría la puerta abierta.
DO $$
DECLARE
    pol RECORD;
BEGIN
    FOR pol IN
        SELECT tablename, policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename IN ('participants', 'events', 'event_scores', 'seasons', 'season_participants')
    LOOP
        RAISE NOTICE 'Borrando política suelta "%" de %', pol.policyname, pol.tablename;
        EXECUTE format('DROP POLICY %I ON public.%I', pol.policyname, pol.tablename);
    END LOOP;
END
$$;

-- 3c. Las políticas nuevas.

-- Participantes
CREATE POLICY "Con rol lee participantes"
    ON public.participants FOR SELECT TO anon, authenticated
    USING ((SELECT public.app_role()) IS NOT NULL);
CREATE POLICY "Escribano inserta participantes"
    ON public.participants FOR INSERT TO authenticated
    WITH CHECK ((SELECT public.app_role()) = 'escribano');
CREATE POLICY "Escribano actualiza participantes"
    ON public.participants FOR UPDATE TO authenticated
    USING ((SELECT public.app_role()) = 'escribano')
    WITH CHECK ((SELECT public.app_role()) = 'escribano');
CREATE POLICY "Escribano borra participantes"
    ON public.participants FOR DELETE TO authenticated
    USING ((SELECT public.app_role()) = 'escribano');

-- Juntadas
CREATE POLICY "Con rol lee juntadas"
    ON public.events FOR SELECT TO anon, authenticated
    USING ((SELECT public.app_role()) IS NOT NULL);
CREATE POLICY "Escribano inserta juntadas"
    ON public.events FOR INSERT TO authenticated
    WITH CHECK ((SELECT public.app_role()) = 'escribano');
CREATE POLICY "Escribano actualiza juntadas"
    ON public.events FOR UPDATE TO authenticated
    USING ((SELECT public.app_role()) = 'escribano')
    WITH CHECK ((SELECT public.app_role()) = 'escribano');
CREATE POLICY "Escribano borra juntadas"
    ON public.events FOR DELETE TO authenticated
    USING ((SELECT public.app_role()) = 'escribano');

-- Puntajes
CREATE POLICY "Con rol lee puntajes"
    ON public.event_scores FOR SELECT TO anon, authenticated
    USING ((SELECT public.app_role()) IS NOT NULL);
CREATE POLICY "Escribano inserta puntajes"
    ON public.event_scores FOR INSERT TO authenticated
    WITH CHECK ((SELECT public.app_role()) = 'escribano');
CREATE POLICY "Escribano actualiza puntajes"
    ON public.event_scores FOR UPDATE TO authenticated
    USING ((SELECT public.app_role()) = 'escribano')
    WITH CHECK ((SELECT public.app_role()) = 'escribano');
CREATE POLICY "Escribano borra puntajes"
    ON public.event_scores FOR DELETE TO authenticated
    USING ((SELECT public.app_role()) = 'escribano');

-- Tablas (temporadas)
CREATE POLICY "Con rol lee tablas"
    ON public.seasons FOR SELECT TO anon, authenticated
    USING ((SELECT public.app_role()) IS NOT NULL);
CREATE POLICY "Escribano inserta tablas"
    ON public.seasons FOR INSERT TO authenticated
    WITH CHECK ((SELECT public.app_role()) = 'escribano');
CREATE POLICY "Escribano actualiza tablas"
    ON public.seasons FOR UPDATE TO authenticated
    USING ((SELECT public.app_role()) = 'escribano')
    WITH CHECK ((SELECT public.app_role()) = 'escribano');
CREATE POLICY "Escribano borra tablas"
    ON public.seasons FOR DELETE TO authenticated
    USING ((SELECT public.app_role()) = 'escribano');

-- Planteles (quién juega cada tabla)
CREATE POLICY "Con rol lee planteles"
    ON public.season_participants FOR SELECT TO anon, authenticated
    USING ((SELECT public.app_role()) IS NOT NULL);
CREATE POLICY "Escribano inserta planteles"
    ON public.season_participants FOR INSERT TO authenticated
    WITH CHECK ((SELECT public.app_role()) = 'escribano');
CREATE POLICY "Escribano actualiza planteles"
    ON public.season_participants FOR UPDATE TO authenticated
    USING ((SELECT public.app_role()) = 'escribano')
    WITH CHECK ((SELECT public.app_role()) = 'escribano');
CREATE POLICY "Escribano borra planteles"
    ON public.season_participants FOR DELETE TO authenticated
    USING ((SELECT public.app_role()) = 'escribano');

-- ===================================================================
-- 4. Carpeta de fotos: sigue pública para mirar, escribe solo el escribano
-- ===================================================================
-- Las fotos se ven por su dirección pública (la landing las necesita sin
-- sesión). Listar, subir, cambiar y borrar por la API: solo el escribano.

DROP POLICY IF EXISTS "Escribano lee fotos"     ON storage.objects;
DROP POLICY IF EXISTS "Escribano sube fotos"    ON storage.objects;
DROP POLICY IF EXISTS "Escribano cambia fotos"  ON storage.objects;
DROP POLICY IF EXISTS "Escribano borra fotos"   ON storage.objects;

CREATE POLICY "Escribano lee fotos"
    ON storage.objects FOR SELECT TO authenticated
    USING (bucket_id = 'fotos' AND (SELECT public.app_role()) = 'escribano');
CREATE POLICY "Escribano sube fotos"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'fotos' AND (SELECT public.app_role()) = 'escribano');
CREATE POLICY "Escribano cambia fotos"
    ON storage.objects FOR UPDATE TO authenticated
    USING (bucket_id = 'fotos' AND (SELECT public.app_role()) = 'escribano')
    WITH CHECK (bucket_id = 'fotos' AND (SELECT public.app_role()) = 'escribano');
CREATE POLICY "Escribano borra fotos"
    ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'fotos' AND (SELECT public.app_role()) = 'escribano');

-- ===================================================================
-- 5. Caras para la landing (lo único que se ve sin sesión)
-- ===================================================================

CREATE OR REPLACE FUNCTION public.landing_faces()
RETURNS TABLE (name TEXT, photo_url TEXT, expelled BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT p.name, p.photo_url,
           (p.expelled_at IS NOT NULL AND p.expelled_at <= current_date) AS expelled
    FROM public.participants p
    -- Mismo orden con que la web asigna colores; incluye expulsados.
    ORDER BY p.created_at, p.name
$$;

REVOKE ALL ON FUNCTION public.landing_faces() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.landing_faces() TO anon, authenticated;

-- ===================================================================
-- 6. Propuestas del procurador
-- ===================================================================

CREATE TABLE IF NOT EXISTS public.proposals (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kind        TEXT NOT NULL CHECK (kind IN ('event', 'participant')),
    payload     JSONB NOT NULL CHECK (jsonb_typeof(payload) = 'object'
                                      AND octet_length(payload::text) <= 20000),
    status      TEXT NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'approved', 'rejected')),
    created_by  UUID DEFAULT auth.uid(),
    created_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMP WITH TIME ZONE,
    reviewed_by UUID,
    review_note TEXT CHECK (review_note IS NULL OR char_length(review_note) <= 500),
    applied_id  UUID,
    -- Coherencia: pendiente = sin revisar; aprobada = aplicada; rechazada = sin aplicar
    CHECK (
        (status = 'pending'  AND reviewed_at IS NULL AND applied_id IS NULL AND review_note IS NULL)
     OR (status = 'approved' AND reviewed_at IS NOT NULL AND applied_id IS NOT NULL)
     OR (status = 'rejected' AND reviewed_at IS NOT NULL AND applied_id IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_proposals_status_created ON public.proposals (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_proposals_created_by     ON public.proposals (created_by, created_at DESC);

ALTER TABLE public.proposals ENABLE ROW LEVEL SECURITY;

-- Permisos: nadie de afuera actualiza ni borra (solo las funciones de abajo).
-- Al insertar, la web solo puede mandar id (opcional), kind y payload.
REVOKE ALL ON public.proposals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.proposals TO authenticated;
GRANT INSERT (id, kind, payload) ON public.proposals TO authenticated;

DROP POLICY IF EXISTS "Procurador propone"            ON public.proposals;
DROP POLICY IF EXISTS "Procurador ve las suyas"       ON public.proposals;
DROP POLICY IF EXISTS "Escribano ve todas"            ON public.proposals;

CREATE POLICY "Procurador propone"
    ON public.proposals FOR INSERT TO authenticated
    WITH CHECK ((SELECT public.app_role()) = 'procurador'
                AND created_by = (SELECT auth.uid())
                AND status = 'pending');
CREATE POLICY "Procurador ve las suyas"
    ON public.proposals FOR SELECT TO authenticated
    USING ((SELECT public.app_role()) = 'procurador' AND created_by = (SELECT auth.uid()));
CREATE POLICY "Escribano ve todas"
    ON public.proposals FOR SELECT TO authenticated
    USING ((SELECT public.app_role()) = 'escribano');

-- 6a. Validación del contenido de una propuesta. La usan el alta (para
--     avisar al procurador en el momento) y la aprobación (por si algo
--     cambió en el medio). Si algo no cuadra, corta con un mensaje claro.

-- ¿El valor JSON es un número entero entre lo y hi? (CASE garantiza que
-- solo se convierte a número si de verdad es un número.)
CREATE OR REPLACE FUNCTION public.jsonb_is_int_between(p_value JSONB, p_lo NUMERIC, p_hi NUMERIC)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT CASE
        WHEN jsonb_typeof(p_value) IS DISTINCT FROM 'number' THEN false
        ELSE (p_value::text::numeric = trunc(p_value::text::numeric)
              AND p_value::text::numeric BETWEEN p_lo AND p_hi)
    END
$$;

REVOKE ALL ON FUNCTION public.jsonb_is_int_between(JSONB, NUMERIC, NUMERIC) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.validate_proposal_payload(p_kind TEXT, p_payload JSONB)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    uuid_re CONSTANT TEXT := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
    v_key        TEXT;
    v_name       TEXT;
    v_date       DATE;
    v_season     public.seasons%ROWTYPE;
    v_score      JSONB;
    v_pid        UUID;
    v_part       public.participants%ROWTYPE;
    v_seen       UUID[] := '{}';
    v_i          INT := 0;
BEGIN
    IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
        RAISE EXCEPTION 'La propuesta tiene que traer un objeto JSON' USING ERRCODE = '22023';
    END IF;

    -- Comunes: nombre y tabla (opcional en participante)
    IF jsonb_typeof(p_payload -> 'name') IS DISTINCT FROM 'string'
       OR btrim(p_payload ->> 'name') = '' THEN
        RAISE EXCEPTION 'Falta el nombre' USING ERRCODE = '22023';
    END IF;
    v_name := btrim(p_payload ->> 'name');
    IF char_length(v_name) > 80 THEN
        RAISE EXCEPTION 'El nombre es demasiado largo (máximo 80 letras)' USING ERRCODE = '22023';
    END IF;
    -- Defensa en profundidad: nada de < > (HTML) ni caracteres invisibles
    -- (de control o de ancho cero) que permitan un "Fede" casi igual a otro.
    IF v_name ~ '[<>]' THEN
        RAISE EXCEPTION 'El nombre no puede tener los signos < ni >' USING ERRCODE = '22023';
    END IF;
    IF v_name ~ '[\x01-\x1F\x7F-\x9F\u00AD\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]' THEN
        RAISE EXCEPTION 'El nombre tiene caracteres invisibles o de control: escribilo de nuevo a mano' USING ERRCODE = '22023';
    END IF;

    IF p_payload ? 'season_id' AND jsonb_typeof(p_payload -> 'season_id') <> 'null' THEN
        IF jsonb_typeof(p_payload -> 'season_id') <> 'string'
           OR (p_payload ->> 'season_id') !~ uuid_re THEN
            RAISE EXCEPTION 'season_id no es un id válido' USING ERRCODE = '22023';
        END IF;
        SELECT * INTO v_season FROM public.seasons WHERE id = (p_payload ->> 'season_id')::uuid;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'La tabla elegida no existe' USING ERRCODE = '22023';
        END IF;
    END IF;

    IF p_kind = 'event' THEN
        FOR v_key IN SELECT jsonb_object_keys(p_payload) LOOP
            IF v_key NOT IN ('season_id', 'name', 'date', 'total_points_disputed', 'scores') THEN
                RAISE EXCEPTION 'Campo desconocido en la juntada: %', v_key USING ERRCODE = '22023';
            END IF;
        END LOOP;

        IF v_season.id IS NULL THEN
            RAISE EXCEPTION 'Falta la tabla (season_id) de la juntada' USING ERRCODE = '22023';
        END IF;

        IF jsonb_typeof(p_payload -> 'date') IS DISTINCT FROM 'string'
           OR (p_payload ->> 'date') !~ '^\d{4}-\d{2}-\d{2}$' THEN
            RAISE EXCEPTION 'La fecha tiene que venir como AAAA-MM-DD' USING ERRCODE = '22023';
        END IF;
        BEGIN
            v_date := (p_payload ->> 'date')::date;
        EXCEPTION WHEN others THEN
            RAISE EXCEPTION 'La fecha % no existe', p_payload ->> 'date' USING ERRCODE = '22023';
        END;
        IF v_date < v_season.start_date OR v_date > v_season.close_date THEN
            RAISE EXCEPTION 'La fecha % queda fuera de % (del % al %)',
                v_date, v_season.name, v_season.start_date, v_season.close_date
                USING ERRCODE = '22023';
        END IF;

        IF p_payload ? 'total_points_disputed' AND jsonb_typeof(p_payload -> 'total_points_disputed') <> 'null' THEN
            IF NOT public.jsonb_is_int_between(p_payload -> 'total_points_disputed', 0, 1000) THEN
                RAISE EXCEPTION 'Los puntos en disputa tienen que ser un número entero entre 0 y 1000' USING ERRCODE = '22023';
            END IF;
        END IF;

        IF jsonb_typeof(p_payload -> 'scores') IS DISTINCT FROM 'array' THEN
            RAISE EXCEPTION 'Faltan los puntajes (scores tiene que ser una lista, puede estar vacía)' USING ERRCODE = '22023';
        END IF;

        FOR v_score IN SELECT value FROM jsonb_array_elements(p_payload -> 'scores') LOOP
            v_i := v_i + 1;
            IF jsonb_typeof(v_score) <> 'object' THEN
                RAISE EXCEPTION 'El puntaje número % no tiene la forma correcta', v_i USING ERRCODE = '22023';
            END IF;
            FOR v_key IN SELECT jsonb_object_keys(v_score) LOOP
                IF v_key NOT IN ('participant_id', 'score', 'description') THEN
                    RAISE EXCEPTION 'Campo desconocido en el puntaje número %: %', v_i, v_key USING ERRCODE = '22023';
                END IF;
            END LOOP;

            IF jsonb_typeof(v_score -> 'participant_id') IS DISTINCT FROM 'string'
               OR (v_score ->> 'participant_id') !~ uuid_re THEN
                RAISE EXCEPTION 'El puntaje número % no trae un participant_id válido', v_i USING ERRCODE = '22023';
            END IF;
            v_pid := (v_score ->> 'participant_id')::uuid;

            SELECT * INTO v_part FROM public.participants WHERE id = v_pid;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'El participante % no existe', v_pid USING ERRCODE = '22023';
            END IF;
            IF v_pid = ANY (v_seen) THEN
                RAISE EXCEPTION '% aparece más de una vez en la juntada', v_part.name USING ERRCODE = '22023';
            END IF;
            v_seen := v_seen || v_pid;

            IF v_part.expelled_at IS NOT NULL AND v_part.expelled_at <= v_date THEN
                RAISE EXCEPTION '% está expulsado desde el %: no suma puntos en juntadas posteriores',
                    v_part.name, v_part.expelled_at USING ERRCODE = '22023';
            END IF;
            IF NOT EXISTS (SELECT 1 FROM public.season_participants sp
                           WHERE sp.season_id = v_season.id AND sp.participant_id = v_pid) THEN
                RAISE EXCEPTION '% no juega %', v_part.name, v_season.name USING ERRCODE = '22023';
            END IF;

            IF NOT public.jsonb_is_int_between(v_score -> 'score', -3, 3) THEN
                RAISE EXCEPTION 'El puntaje de % tiene que ser un entero entre -3 y +3', v_part.name USING ERRCODE = '22023';
            END IF;

            IF v_score ? 'description' AND jsonb_typeof(v_score -> 'description') NOT IN ('string', 'null') THEN
                RAISE EXCEPTION 'La descripción de % tiene que ser texto', v_part.name USING ERRCODE = '22023';
            END IF;
            IF coalesce(v_score ->> 'description', '') ~ '[<>]' THEN
                RAISE EXCEPTION 'La descripción de % no puede tener los signos < ni >', v_part.name USING ERRCODE = '22023';
            END IF;
            -- Se permiten saltos de línea y tabulaciones (es un cuadro de texto).
            IF coalesce(v_score ->> 'description', '') ~ '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F\u00AD\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]' THEN
                RAISE EXCEPTION 'La descripción de % tiene caracteres invisibles o de control', v_part.name USING ERRCODE = '22023';
            END IF;
            IF char_length(coalesce(v_score ->> 'description', '')) > 500 THEN
                RAISE EXCEPTION 'La descripción de % es demasiado larga (máximo 500 letras)', v_part.name USING ERRCODE = '22023';
            END IF;
        END LOOP;

    ELSIF p_kind = 'participant' THEN
        FOR v_key IN SELECT jsonb_object_keys(p_payload) LOOP
            IF v_key NOT IN ('name', 'starting_points', 'season_id') THEN
                RAISE EXCEPTION 'Campo desconocido en el participante: %', v_key USING ERRCODE = '22023';
            END IF;
        END LOOP;

        IF EXISTS (SELECT 1 FROM public.participants p WHERE lower(p.name) = lower(v_name)) THEN
            RAISE EXCEPTION 'Ya existe un participante llamado %', v_name USING ERRCODE = '23505';
        END IF;

        IF p_payload ? 'starting_points' AND jsonb_typeof(p_payload -> 'starting_points') <> 'null' THEN
            IF NOT public.jsonb_is_int_between(p_payload -> 'starting_points', -1000, 1000) THEN
                RAISE EXCEPTION 'Los puntos iniciales tienen que ser un entero entre -1000 y 1000' USING ERRCODE = '22023';
            END IF;
        END IF;

    ELSE
        RAISE EXCEPTION 'Tipo de propuesta desconocido: % (va event o participant)', p_kind USING ERRCODE = '22023';
    END IF;
END
$$;

-- No se llama desde la web: solo desde las funciones de abajo.
REVOKE ALL ON FUNCTION public.validate_proposal_payload(TEXT, JSONB) FROM PUBLIC, anon, authenticated;

-- 6b. Al crear una propuesta: solo el procurador, siempre pendiente,
--     a su nombre, y con contenido válido.
CREATE OR REPLACE FUNCTION public.proposals_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF public.app_role() IS DISTINCT FROM 'procurador' THEN
        RAISE EXCEPTION 'Solo el procurador puede cargar propuestas' USING ERRCODE = '42501';
    END IF;
    IF NEW.status IS DISTINCT FROM 'pending'
       OR NEW.reviewed_at IS NOT NULL OR NEW.reviewed_by IS NOT NULL
       OR NEW.review_note IS NOT NULL OR NEW.applied_id IS NOT NULL THEN
        RAISE EXCEPTION 'Una propuesta nueva entra siempre pendiente y sin revisar' USING ERRCODE = '42501';
    END IF;
    NEW.created_by := auth.uid();
    NEW.created_at := now();

    -- Tope: 20 pendientes por procurador. El lock evita que dos altas
    -- simultáneas se salteen el conteo.
    PERFORM pg_advisory_xact_lock(hashtext('proposals:' || NEW.created_by::text));
    IF (SELECT count(*) FROM public.proposals
        WHERE created_by = NEW.created_by AND status = 'pending') >= 20 THEN
        RAISE EXCEPTION 'Ya tenés 20 propuestas pendientes: esperá a que el escribano revise alguna antes de cargar otra'
            USING ERRCODE = '54000';
    END IF;

    PERFORM public.validate_proposal_payload(NEW.kind, NEW.payload);
    RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION public.proposals_before_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS proposals_before_insert ON public.proposals;
CREATE TRIGGER proposals_before_insert
    BEFORE INSERT ON public.proposals
    FOR EACH ROW EXECUTE FUNCTION public.proposals_before_insert();

-- 6c. Al revisar: una propuesta se revisa una sola vez y su contenido no
--     cambia. Vale aunque alguien la edite a mano desde el panel.
CREATE OR REPLACE FUNCTION public.proposals_before_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF OLD.status <> 'pending' THEN
        RAISE EXCEPTION 'La propuesta ya fue revisada (%), no se puede cambiar', OLD.status USING ERRCODE = '55000';
    END IF;
    IF NEW.status = 'pending' THEN
        RAISE EXCEPTION 'Una propuesta solo pasa de pendiente a aprobada o rechazada' USING ERRCODE = '55000';
    END IF;
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.kind IS DISTINCT FROM OLD.kind
       OR NEW.payload IS DISTINCT FROM OLD.payload
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'El contenido de una propuesta no se puede editar' USING ERRCODE = '55000';
    END IF;
    RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION public.proposals_before_update() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS proposals_before_update ON public.proposals;
CREATE TRIGGER proposals_before_update
    BEFORE UPDATE ON public.proposals
    FOR EACH ROW EXECUTE FUNCTION public.proposals_before_update();

-- 6d. Aprobar: valida de nuevo y aplica todo junto (o nada).
--     FOR UPDATE bloquea la propuesta: si se aprieta "Aprobar" dos veces,
--     la segunda espera a la primera y después falla con "ya fue aprobada".
CREATE OR REPLACE FUNCTION public.approve_proposal(p_id UUID)
RETURNS public.proposals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v      public.proposals;
    v_id   UUID;
    v_sp   INT;
BEGIN
    IF public.app_role() IS DISTINCT FROM 'escribano' THEN
        RAISE EXCEPTION 'Solo el escribano puede aprobar propuestas' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v FROM public.proposals WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'La propuesta no existe' USING ERRCODE = 'P0002';
    END IF;
    IF v.status <> 'pending' THEN
        RAISE EXCEPTION 'La propuesta ya fue %', CASE v.status WHEN 'approved' THEN 'aprobada' ELSE 'rechazada' END
            USING ERRCODE = '55000';
    END IF;

    PERFORM public.validate_proposal_payload(v.kind, v.payload);

    IF v.kind = 'event' THEN
        INSERT INTO public.events (name, date, total_points_disputed, season_id)
        VALUES (
            btrim(v.payload ->> 'name'),
            (v.payload ->> 'date')::date,
            coalesce((v.payload ->> 'total_points_disputed')::numeric::int, 0),
            (v.payload ->> 'season_id')::uuid
        )
        RETURNING id INTO v_id;

        INSERT INTO public.event_scores (event_id, participant_id, score, description)
        SELECT v_id,
               (s ->> 'participant_id')::uuid,
               (s ->> 'score')::numeric::int,
               nullif(btrim(s ->> 'description'), '')
        FROM jsonb_array_elements(v.payload -> 'scores') AS s;

    ELSE -- participant
        v_sp := coalesce((v.payload ->> 'starting_points')::numeric::int, 0);

        IF v.payload ->> 'season_id' IS NOT NULL THEN
            -- Igual que la web: los puntos iniciales van en el plantel de la tabla
            INSERT INTO public.participants (name, starting_points)
            VALUES (btrim(v.payload ->> 'name'), 0)
            RETURNING id INTO v_id;

            INSERT INTO public.season_participants (season_id, participant_id, starting_points)
            VALUES ((v.payload ->> 'season_id')::uuid, v_id, v_sp);
        ELSE
            INSERT INTO public.participants (name, starting_points)
            VALUES (btrim(v.payload ->> 'name'), v_sp)
            RETURNING id INTO v_id;
        END IF;
    END IF;

    UPDATE public.proposals
    SET status = 'approved',
        reviewed_at = now(),
        reviewed_by = auth.uid(),
        applied_id = v_id
    WHERE id = p_id
    RETURNING * INTO v;

    RETURN v;
END
$$;

-- 6e. Rechazar, con una nota opcional para el procurador.
CREATE OR REPLACE FUNCTION public.reject_proposal(p_id UUID, p_note TEXT DEFAULT NULL)
RETURNS public.proposals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v public.proposals;
BEGIN
    IF public.app_role() IS DISTINCT FROM 'escribano' THEN
        RAISE EXCEPTION 'Solo el escribano puede rechazar propuestas' USING ERRCODE = '42501';
    END IF;
    IF char_length(coalesce(p_note, '')) > 500 THEN
        RAISE EXCEPTION 'La nota es demasiado larga (máximo 500 letras)' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v FROM public.proposals WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'La propuesta no existe' USING ERRCODE = 'P0002';
    END IF;
    IF v.status <> 'pending' THEN
        RAISE EXCEPTION 'La propuesta ya fue %', CASE v.status WHEN 'approved' THEN 'aprobada' ELSE 'rechazada' END
            USING ERRCODE = '55000';
    END IF;

    UPDATE public.proposals
    SET status = 'rejected',
        reviewed_at = now(),
        reviewed_by = auth.uid(),
        review_note = nullif(btrim(p_note), '')
    WHERE id = p_id
    RETURNING * INTO v;

    RETURN v;
END
$$;

-- Sin sesión no se puede ni llamar. Con sesión, adentro se exige escribano.
REVOKE ALL ON FUNCTION public.approve_proposal(UUID)      FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reject_proposal(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_proposal(UUID)      TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_proposal(UUID, TEXT) TO authenticated;

COMMIT;

-- ===================================================================
-- Verificación: UNA sola fila (el SQL Editor muestra solo el último
-- resultado). La columna "resultado" tiene que decir OK. Si dice REVISAR,
-- las demás columnas dicen qué.
-- ===================================================================

WITH pol AS (
    SELECT schemaname, tablename, policyname, cmd,
           coalesce(qual, '') AS qual, coalesce(with_check, '') AS with_check
    FROM pg_policies
    WHERE (schemaname = 'public'
           AND tablename IN ('participants', 'events', 'event_scores', 'seasons',
                             'season_participants', 'proposals', 'app_roles'))
       OR (schemaname = 'storage' AND tablename = 'objects'
           AND (coalesce(qual, '') || coalesce(with_check, '')) LIKE '%fotos%')
),
v AS (
    SELECT
        (SELECT string_agg(email || '=' || role, ', ' ORDER BY role) FROM public.app_roles) AS roles,
        coalesce((SELECT string_agg(name || ' (' || expelled_at || ', ' || coalesce(expelled_label, '-') || ')', ', ')
                  FROM public.participants WHERE lower(btrim(name)) = 'franco' AND expelled_at IS NOT NULL),
                 'NO ENCONTRADO: no hay ningún Franco marcado') AS franco,
        (SELECT count(*) FROM pol WHERE schemaname = 'public' AND tablename NOT IN ('proposals', 'app_roles')) AS politicas_tablas,
        (SELECT count(*) FROM pol WHERE tablename = 'proposals') AS politicas_propuestas,
        (SELECT count(*) FROM pol WHERE schemaname = 'storage') AS politicas_fotos,
        (SELECT count(*) FROM pol
         WHERE qual IN ('true', '(true)') OR with_check IN ('true', '(true)')
            OR (qual NOT LIKE '%app_role()%' AND with_check NOT LIKE '%app_role()%')) AS politicas_abiertas,
        has_function_privilege('anon', 'public.landing_faces()', 'EXECUTE')                 AS anon_landing,
        has_function_privilege('authenticated', 'public.app_role()', 'EXECUTE')             AS auth_app_role,
        has_function_privilege('authenticated', 'public.approve_proposal(uuid)', 'EXECUTE') AS auth_approve,
        has_function_privilege('anon', 'public.approve_proposal(uuid)', 'EXECUTE')          AS anon_approve,
        has_function_privilege('anon', 'public.reject_proposal(uuid, text)', 'EXECUTE')     AS anon_reject
)
SELECT CASE WHEN (SELECT count(*) FROM public.app_roles) = 3
             AND franco NOT LIKE 'NO ENCONTRADO%'
             AND politicas_tablas = 20 AND politicas_propuestas = 3 AND politicas_fotos = 4
             AND politicas_abiertas = 0
             AND anon_landing AND auth_app_role AND auth_approve
             AND NOT anon_approve AND NOT anon_reject
            THEN 'OK' ELSE 'REVISAR' END AS resultado,
       v.*
FROM v;
