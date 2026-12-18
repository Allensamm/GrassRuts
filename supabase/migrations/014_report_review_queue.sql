-- Review queue for new reports.
--
-- When moderation cannot confirm that a report is in the reporter's own local
-- government area, the issue is saved hidden (moderation_status = 'held')
-- until an admin publishes or rejects it. Held and rejected issues are visible
-- only to the resident who filed them and to the admin console (service role):
-- not on public pages, not to agencies, not through the government API, and
-- nobody can back, vote on or update them.
--
-- Requires migrations 011 and 013. Apply to a development project first, then
-- production, BEFORE deploying the matching application release. Existing
-- issues stay published.
BEGIN;

ALTER TABLE public.issues
  ADD COLUMN IF NOT EXISTS moderation_status text NOT NULL DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS moderation_note text,
  ADD COLUMN IF NOT EXISTS moderated_at timestamptz;
ALTER TABLE public.issues DROP CONSTRAINT IF EXISTS issues_moderation_status_check;
ALTER TABLE public.issues ADD CONSTRAINT issues_moderation_status_check
  CHECK (moderation_status IN ('published', 'held', 'rejected'));
ALTER TABLE public.issues DROP CONSTRAINT IF EXISTS issues_moderation_note_length;
ALTER TABLE public.issues ADD CONSTRAINT issues_moderation_note_length
  CHECK (moderation_note IS NULL OR length(moderation_note) <= 1000);
CREATE INDEX IF NOT EXISTS issues_moderation_queue_idx
  ON public.issues (created_at DESC) WHERE moderation_status <> 'published';

-- ── Who can see an issue ──────────────────────────────────────────────────
DROP POLICY IF EXISTS "Issues are publicly readable" ON public.issues;
DROP POLICY IF EXISTS "Published issues are publicly readable" ON public.issues;
CREATE POLICY "Published issues are publicly readable" ON public.issues
  FOR SELECT USING (moderation_status = 'published');
DROP POLICY IF EXISTS "Reporters read their own issues" ON public.issues;
CREATE POLICY "Reporters read their own issues" ON public.issues
  FOR SELECT TO authenticated USING (created_by = auth.uid());

-- Evidence follows its issue. The check runs with the definer's rights
-- because residents cannot read other people's reports rows.
CREATE OR REPLACE FUNCTION public.evidence_is_visible(p_report_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.reports r JOIN public.issues i ON i.id = r.issue_id
    WHERE r.id = p_report_id
      AND (i.moderation_status = 'published' OR i.created_by = auth.uid())
  )
$$;
REVOKE ALL ON FUNCTION public.evidence_is_visible(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.evidence_is_visible(uuid) TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "Evidence is publicly readable" ON public.evidence;
DROP POLICY IF EXISTS "Evidence of visible issues is readable" ON public.evidence;
CREATE POLICY "Evidence of visible issues is readable" ON public.evidence
  FOR SELECT USING (public.evidence_is_visible(report_id));

-- Same columns as 011; now limited to published issues and the reporter's own.
CREATE OR REPLACE VIEW public.public_issue_evidence WITH (security_barrier = true) AS
SELECT r.issue_id, e.url, e.type, e.created_at
FROM public.evidence e
JOIN public.reports r ON r.id = e.report_id
JOIN public.issues i ON i.id = r.issue_id
WHERE i.moderation_status = 'published' OR i.created_by = auth.uid();
GRANT SELECT ON public.public_issue_evidence TO anon, authenticated;

-- ── Filing a report ───────────────────────────────────────────────────────
-- Adds p_hold_reason: when given, the issue is saved held with that note.
-- The three-argument version is dropped so calls are never ambiguous.
DROP FUNCTION IF EXISTS public.submit_community_issue(uuid, jsonb, text);
CREATE OR REPLACE FUNCTION public.submit_community_issue(p_user_id uuid, p_payload jsonb, p_idempotency_key text DEFAULT NULL, p_hold_reason text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE resident public.users%ROWTYPE; category integer; issue_id uuid; report_id uuid;
BEGIN
  IF p_idempotency_key IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text || p_idempotency_key,0));
    SELECT id INTO issue_id FROM public.issues WHERE created_by=p_user_id AND idempotency_key=p_idempotency_key;
    IF issue_id IS NOT NULL THEN RETURN issue_id; END IF;
  END IF;
  SELECT * INTO resident FROM public.users WHERE id=p_user_id;
  IF resident.id IS NULL OR resident.lga_id IS NULL OR resident.is_diaspora THEN RAISE insufficient_privilege; END IF;
  SELECT id INTO category FROM public.categories WHERE slug=p_payload->>'category_slug';
  IF category IS NULL THEN RAISE invalid_parameter_value; END IF;
  INSERT INTO public.issues(title,description,category_id,lga_id,community,address,lat,lng,created_by,report_count,idempotency_key,moderation_status,moderation_note)
  VALUES(p_payload->>'title',p_payload->>'description',category,resident.lga_id,coalesce(nullif(p_payload->>'community',''),resident.community),nullif(p_payload->>'address',''),(p_payload->>'lat')::double precision,(p_payload->>'lng')::double precision,p_user_id,0,p_idempotency_key,
         CASE WHEN nullif(btrim(p_hold_reason),'') IS NULL THEN 'published' ELSE 'held' END,
         left(nullif(btrim(p_hold_reason),''),1000)) RETURNING id INTO issue_id;
  INSERT INTO public.reports(issue_id,user_id,description) VALUES(issue_id,p_user_id,p_payload->>'description') RETURNING id INTO report_id;
  INSERT INTO public.evidence(report_id,url,type) SELECT report_id,value,'image' FROM jsonb_array_elements_text(coalesce(p_payload->'photo_urls','[]'::jsonb));
  RETURN issue_id;
END; $$;
REVOKE ALL ON FUNCTION public.submit_community_issue(uuid,jsonb,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_community_issue(uuid,jsonb,text,text) TO service_role;

-- Only published issues can be backed by neighbours.
CREATE OR REPLACE FUNCTION public.add_community_report(p_user_id uuid,p_issue_id uuid,p_payload jsonb) RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE resident public.users%ROWTYPE; issue public.issues%ROWTYPE; report_id uuid;
BEGIN
  SELECT * INTO resident FROM public.users WHERE id=p_user_id;
  SELECT * INTO issue FROM public.issues WHERE id=p_issue_id FOR UPDATE;
  IF resident.id IS NULL OR resident.is_diaspora OR resident.lga_id IS NULL OR issue.id IS NULL OR resident.lga_id <> issue.lga_id OR issue.moderation_status <> 'published' OR issue.status NOT IN ('pending','high_priority','in_review') THEN RAISE insufficient_privilege; END IF;
  INSERT INTO public.reports(issue_id,user_id,description) VALUES(p_issue_id,p_user_id,p_payload->>'description') RETURNING id INTO report_id;
  INSERT INTO public.evidence(report_id,url,type) SELECT report_id,value,'image' FROM jsonb_array_elements_text(coalesce(p_payload->'photo_urls','[]'::jsonb));
  RETURN report_id;
END; $$;
REVOKE ALL ON FUNCTION public.add_community_report(uuid,uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_community_report(uuid,uuid,jsonb) TO service_role;

-- ── Agencies never see or act on unpublished issues ───────────────────────
CREATE OR REPLACE FUNCTION public.agency_covers_issue(p_agency_id uuid, p_issue_id uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.agencies a
    JOIN public.issues i ON i.id = p_issue_id
    WHERE a.id = p_agency_id
      AND a.is_active
      AND i.moderation_status = 'published'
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

-- Same as 013, but an unpublished issue counts as not found, for API keys too.
CREATE OR REPLACE FUNCTION public.record_authority_update(p_issue_id uuid,p_status text,p_update_type text,p_message text,p_actor text,p_api_key_id uuid,p_government_user_id uuid) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.issues WHERE id=p_issue_id AND moderation_status='published' FOR UPDATE;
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

-- ── Tell the reporter what a moderator decided ────────────────────────────
CREATE OR REPLACE FUNCTION public.notify_moderation_decision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.moderation_status IS DISTINCT FROM NEW.moderation_status
     AND NEW.moderation_status IN ('published', 'rejected')
     AND NEW.created_by IS NOT NULL THEN
    INSERT INTO public.notifications(user_id, type, title, message, issue_id)
    VALUES (
      NEW.created_by,
      CASE WHEN NEW.moderation_status = 'published' THEN 'report_published' ELSE 'report_rejected' END,
      CASE
        WHEN NEW.moderation_status = 'published' THEN 'Your report is now public'
        WHEN OLD.moderation_status = 'published' THEN 'Your report was removed from public view'
        ELSE 'Your report was not published'
      END,
      CASE WHEN NEW.moderation_status = 'published'
        THEN 'A moderator checked your report and published it: ' || NEW.title
        ELSE coalesce(nullif(btrim(NEW.moderation_note), ''), 'A moderator could not confirm that this issue is in your local government area.') || ' Report: ' || NEW.title
      END,
      NEW.id
    );
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.notify_moderation_decision() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trigger_notify_moderation_decision ON public.issues;
CREATE TRIGGER trigger_notify_moderation_decision
  AFTER UPDATE OF moderation_status ON public.issues
  FOR EACH ROW EXECUTE FUNCTION public.notify_moderation_decision();

COMMIT;
