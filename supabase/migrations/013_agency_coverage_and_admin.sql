-- Agencies, the areas and categories each agency covers, explicit issue
-- assignment, and an audit log for the admin console.
--
-- Apply to a development project first, then production, BEFORE deploying the
-- matching application release. Existing government_users keep their current
-- reach: each is moved into its own agency whose coverage mirrors the old
-- lga_id / state_id scope (no scope = all of Nigeria).
BEGIN;

-- ── Agencies ──────────────────────────────────────────────────────────────
CREATE TABLE public.agencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 160),
  sector text CHECK (sector IS NULL OR length(sector) <= 160),
  contact_email text CHECK (contact_email IS NULL OR length(contact_email) <= 255),
  contact_phone text CHECK (contact_phone IS NULL OR length(contact_phone) <= 40),
  notes text CHECK (notes IS NULL OR length(notes) <= 2000),
  -- TRUE = every LGA in Nigeria, including LGAs added later.
  covers_all_areas boolean NOT NULL DEFAULT false,
  -- TRUE = every category. FALSE = only the categories in agency_categories.
  covers_all_categories boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX agencies_name_uidx ON public.agencies (lower(btrim(name)));

CREATE TABLE public.agency_lgas (
  agency_id uuid NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  lga_id integer NOT NULL REFERENCES public.lgas(id) ON DELETE CASCADE,
  PRIMARY KEY (agency_id, lga_id)
);
CREATE INDEX agency_lgas_lga_idx ON public.agency_lgas (lga_id);

CREATE TABLE public.agency_categories (
  agency_id uuid NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  category_id integer NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  PRIMARY KEY (agency_id, category_id)
);

ALTER TABLE public.government_users
  ADD COLUMN IF NOT EXISTS agency_id uuid REFERENCES public.agencies(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS government_users_agency_idx ON public.government_users (agency_id);

-- An admin can hand an issue to a specific agency, even outside its coverage.
ALTER TABLE public.issues
  ADD COLUMN IF NOT EXISTS assigned_agency_id uuid REFERENCES public.agencies(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS issues_assigned_agency_idx ON public.issues (assigned_agency_id);

-- ── Admin audit log (server-only) ─────────────────────────────────────────
CREATE TABLE public.admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_email text NOT NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_log_created_idx ON public.admin_audit_log (created_at DESC);

-- ── Permissions ───────────────────────────────────────────────────────────
-- Only trusted server code (service role) writes these tables. Agency staff
-- may read their own agency's record and coverage; nobody else can.
REVOKE ALL ON public.agencies, public.agency_lgas, public.agency_categories, public.admin_audit_log
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.agencies, public.agency_lgas, public.agency_categories TO authenticated;
GRANT ALL ON public.agencies, public.agency_lgas, public.agency_categories, public.admin_audit_log
  TO service_role;

ALTER TABLE public.agencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agency_lgas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agency_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency staff read own agency" ON public.agencies FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.government_users g
  WHERE g.auth_user_id = auth.uid() AND coalesce(g.is_active, false) AND g.agency_id = agencies.id
));
CREATE POLICY "Agency staff read own areas" ON public.agency_lgas FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.government_users g
  WHERE g.auth_user_id = auth.uid() AND coalesce(g.is_active, false) AND g.agency_id = agency_lgas.agency_id
));
CREATE POLICY "Agency staff read own categories" ON public.agency_categories FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.government_users g
  WHERE g.auth_user_id = auth.uid() AND coalesce(g.is_active, false) AND g.agency_id = agency_categories.agency_id
));

-- Staff accounts are created and edited only by the admin console.
REVOKE INSERT, UPDATE, DELETE ON public.government_users FROM anon, authenticated;

-- ── Coverage check, shared by the app and the database ────────────────────
CREATE OR REPLACE FUNCTION public.agency_covers_issue(p_agency_id uuid, p_issue_id uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.agencies a
    JOIN public.issues i ON i.id = p_issue_id
    WHERE a.id = p_agency_id
      AND a.is_active
      AND (
        i.assigned_agency_id = a.id
        OR (
          (a.covers_all_areas OR EXISTS (
            SELECT 1 FROM public.agency_lgas l WHERE l.agency_id = a.id AND l.lga_id = i.lga_id))
          AND (a.covers_all_categories OR EXISTS (
            SELECT 1 FROM public.agency_categories c WHERE c.agency_id = a.id AND c.category_id = i.category_id))
        )
      )
  )
$$;
REVOKE ALL ON FUNCTION public.agency_covers_issue(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agency_covers_issue(uuid, uuid) TO service_role;

-- Same signature as 011; adds a coverage check for signed-in agency staff.
-- API-key updates (p_government_user_id NULL) keep their own jurisdiction check.
CREATE OR REPLACE FUNCTION public.record_authority_update(p_issue_id uuid,p_status text,p_update_type text,p_message text,p_actor text,p_api_key_id uuid,p_government_user_id uuid) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.issues WHERE id=p_issue_id FOR UPDATE;
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  IF p_government_user_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.government_users g
    WHERE g.id = p_government_user_id
      AND coalesce(g.is_active, false)
      AND g.agency_id IS NOT NULL
      AND public.agency_covers_issue(g.agency_id, p_issue_id)
  ) THEN
    RAISE insufficient_privilege;
  END IF;
  IF p_status IS NOT NULL THEN
    IF p_status NOT IN ('in_review','resolved') THEN RAISE invalid_parameter_value; END IF;
    UPDATE public.issues SET status=p_status,resolved_at=CASE WHEN p_status='resolved' THEN now() ELSE NULL END,verified_at=NULL,updated_at=now() WHERE id=p_issue_id;
  END IF;
  INSERT INTO public.issue_updates(issue_id,update_type,message,actor_name,api_key_id,government_user_id)
    VALUES(p_issue_id,p_update_type,p_message,p_actor,p_api_key_id,p_government_user_id);
END; $$;
REVOKE ALL ON FUNCTION public.record_authority_update(uuid,text,text,text,text,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_authority_update(uuid,text,text,text,text,uuid,uuid) TO service_role;

-- Replace an agency's coverage in one transaction (admin console only).
-- Unknown LGA or category ids are ignored.
CREATE OR REPLACE FUNCTION public.set_agency_coverage(p_agency_id uuid, p_all_areas boolean, p_lga_ids integer[], p_all_categories boolean, p_category_ids integer[])
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.agencies WHERE id = p_agency_id FOR UPDATE;
  IF NOT FOUND THEN RAISE no_data_found; END IF;
  UPDATE public.agencies
     SET covers_all_areas = p_all_areas, covers_all_categories = p_all_categories, updated_at = now()
   WHERE id = p_agency_id;
  DELETE FROM public.agency_lgas WHERE agency_id = p_agency_id;
  IF NOT p_all_areas THEN
    INSERT INTO public.agency_lgas (agency_id, lga_id)
      SELECT p_agency_id, l.id FROM public.lgas l WHERE l.id = ANY (coalesce(p_lga_ids, '{}'));
  END IF;
  DELETE FROM public.agency_categories WHERE agency_id = p_agency_id;
  IF NOT p_all_categories THEN
    INSERT INTO public.agency_categories (agency_id, category_id)
      SELECT p_agency_id, c.id FROM public.categories c WHERE c.id = ANY (coalesce(p_category_ids, '{}'));
  END IF;
END; $$;
REVOKE ALL ON FUNCTION public.set_agency_coverage(uuid, boolean, integer[], boolean, integer[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_agency_coverage(uuid, boolean, integer[], boolean, integer[]) TO service_role;

-- ── Move existing officials into agencies with the same reach ─────────────
DO $$
DECLARE
  g record;
  new_agency uuid;
  base_name text;
  candidate text;
  n integer;
BEGIN
  -- Active officials are processed first so they keep the plain agency name.
  FOR g IN SELECT * FROM public.government_users WHERE agency_id IS NULL
           ORDER BY coalesce(is_active, true) DESC, created_at LOOP
    base_name := left(coalesce(nullif(btrim(g.department), ''), nullif(btrim(g.full_name), ''), 'Agency'), 150);
    candidate := base_name;
    n := 1;
    WHILE EXISTS (SELECT 1 FROM public.agencies WHERE lower(btrim(name)) = lower(btrim(candidate))) LOOP
      n := n + 1;
      candidate := base_name || ' (' || n || ')';
    END LOOP;
    INSERT INTO public.agencies (name, sector, contact_email, covers_all_areas, covers_all_categories, is_active)
    VALUES (candidate, nullif(btrim(g.department), ''), g.email,
            g.lga_id IS NULL AND g.state_id IS NULL, true, coalesce(g.is_active, true))
    RETURNING id INTO new_agency;
    IF g.lga_id IS NOT NULL THEN
      INSERT INTO public.agency_lgas (agency_id, lga_id) VALUES (new_agency, g.lga_id);
    ELSIF g.state_id IS NOT NULL THEN
      INSERT INTO public.agency_lgas (agency_id, lga_id)
        SELECT new_agency, l.id FROM public.lgas l WHERE l.state_id = g.state_id;
    END IF;
    UPDATE public.government_users SET agency_id = new_agency WHERE id = g.id;
  END LOOP;
END $$;

COMMIT;
