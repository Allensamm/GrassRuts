-- States, LGAs and categories are public reference data, managed only by trusted
-- server tooling. They must not be editable with the browser's public API key.
BEGIN;

REVOKE ALL ON public.states, public.lgas, public.categories FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.states, public.lgas, public.categories TO anon, authenticated;
GRANT ALL ON public.states, public.lgas, public.categories TO service_role;

ALTER TABLE public.states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lgas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public states are readable" ON public.states;
CREATE POLICY "Public states are readable" ON public.states FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Public LGAs are readable" ON public.lgas;
CREATE POLICY "Public LGAs are readable" ON public.lgas FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Public categories are readable" ON public.categories;
CREATE POLICY "Public categories are readable" ON public.categories FOR SELECT TO anon, authenticated USING (true);

COMMIT;
