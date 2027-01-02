-- Read-only checks for an authorized Supabase SQL session before 013.
-- Return only version identifiers, metadata, and aggregate counts.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '10s';

SELECT version FROM supabase_migrations.schema_migrations ORDER BY version;

SELECT pg_total_relation_size('public.inventories') AS inventory_bytes,
       count(*) AS inventory_count,
       count(*) FILTER (WHERE available_quantity < 0 OR
                              available_quantity > quantity) AS invalid_quantities,
       sum(quantity) AS total, sum(available_quantity) AS available
FROM public.inventories;
SELECT kind, status, count(*) AS deals, sum(qty) AS units
FROM sc_market.deals GROUP BY kind, status ORDER BY kind, status;
SELECT count(*) AS rental_conflicts
FROM public.inventories i
JOIN (SELECT stock, sum(qty) AS rented FROM sc_market.deals
      WHERE kind='rent' AND status='approved' GROUP BY stock) d ON d.stock=i.id
WHERE i.quantity-i.available_quantity < d.rented;
SELECT count(*) AS users_with_multiple_companies
FROM (SELECT user_id FROM public.company_members GROUP BY user_id HAVING count(*)>1) m;

SELECT p.oid::regprocedure AS signature, p.prosecdef AS security_definer,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS member_exec,
       has_function_privilege('service_role',p.oid,'EXECUTE') AS service_exec
FROM pg_proc p WHERE p.pronamespace='public'::regnamespace
AND p.proname IN ('market','register_inventory','update_inventory',
                  'update_inventory_checked','delete_inventory','register_company')
ORDER BY 1;
SELECT attname, attnotnull FROM pg_attribute
WHERE attrelid='public.inventories'::regclass AND attname='revision' AND NOT attisdropped;
SELECT tgname, tgenabled FROM pg_trigger
WHERE tgrelid='public.inventories'::regclass AND NOT tgisinternal;
SELECT mode, granted, count(*) FROM pg_locks
WHERE relation='public.inventories'::regclass AND pid<>pg_backend_pid()
GROUP BY mode, granted;
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns WHERE table_schema='public' AND table_name='inventories'
ORDER BY ordinal_position;
SELECT pg_get_triggerdef(oid) FROM pg_trigger
WHERE tgrelid='public.inventories'::regclass AND NOT tgisinternal;
SELECT pg_get_functiondef(p.oid) FROM pg_proc p
WHERE (p.pronamespace='public'::regnamespace AND p.proname IN
  ('market','register_inventory','update_inventory','update_inventory_checked','delete_inventory'))
OR (p.pronamespace='sc_market'::regnamespace AND p.proname='bump_revision');
SELECT n.nspname, c.relname, c.relrowsecurity, c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname IN ('public','sc_market') AND c.relkind='r';
SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname IN ('public','sc_market');
SELECT (SELECT count(*) FROM public.companies) companies,
       (SELECT count(*) FROM public.company_members) members,
       (SELECT count(*) FROM public.parts) parts,
       (SELECT count(*) FROM sc_market.needs) needs,
       (SELECT count(*) FROM sc_market.offers) offers;
SELECT state, wait_event_type, count(*), min(xact_start) oldest_transaction
FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid()
GROUP BY state, wait_event_type;
COMMIT;
