-- Run only against the disposable database created by run-inventory-db.sh.
BEGIN;

INSERT INTO auth.users (id) VALUES
  ('10000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000002'),
  ('10000000-0000-0000-0000-000000000003');
INSERT INTO public.companies (id, name, business_number, region) VALUES
  ('20000000-0000-0000-0000-000000000001', 'Test company A', '0000000001', '경남'),
  ('20000000-0000-0000-0000-000000000002', 'Test company B', '0000000002', '경남');
INSERT INTO public.company_members (company_id, user_id, role) VALUES
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'owner'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'admin'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'member');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-000000000001';
DO $$
DECLARE result uuid;
BEGIN
  result := public.register_inventory('Bearing', '6205-2RS', 'Test Maker', 'Bearings', 6, 3, true, false, 1500, null);
  IF NOT EXISTS (
    SELECT 1 FROM public.inventories i JOIN public.parts p ON p.id = i.part_id
    WHERE i.id = result AND i.quantity = 6 AND i.available_quantity = 3 AND i.sale_price = 1500
      AND p.part_number = '6205-2RS'
  ) THEN RAISE EXCEPTION 'Owner cannot register and read inventory'; END IF;
  BEGIN
    PERFORM public.register_inventory('Bearing', '6205-2RS', 'Test Maker', 'Bearings', 6, 0);
    RAISE EXCEPTION 'Duplicate inventory was accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> '이미 등록된 재고입니다.' THEN RAISE; END IF;
  END;
END;
$$;

SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-000000000002';
DO $$
DECLARE result uuid;
BEGIN
  IF (SELECT count(*) FROM public.inventories) <> 0 THEN
    RAISE EXCEPTION 'An unrelated company can see private inventory';
  END IF;
  IF (SELECT count(*) FROM public.parts WHERE name ILIKE '%bearing%' AND part_number ILIKE '%6205%') <> 1 THEN
    RAISE EXCEPTION 'Catalog search did not find the common part';
  END IF;
  result := public.register_inventory('Bearing', '6205-2RS', 'Test Maker', 'Bearings', 4, 1, false, true, null, 400);
  IF (SELECT count(*) FROM public.inventories) <> 1 OR NOT EXISTS (
    SELECT 1 FROM public.inventories i JOIN public.parts p ON p.id = i.part_id
    WHERE i.id = result AND i.rental_price = 400 AND p.part_number = '6205-2RS'
  ) THEN RAISE EXCEPTION 'Admin registration or tenant isolation failed'; END IF;
  IF (SELECT count(*) FROM public.parts WHERE part_number = '6205-2RS') <> 1 THEN
    RAISE EXCEPTION 'Existing catalog part was not reused';
  END IF;
END;
$$;

SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-000000000003';
DO $$
BEGIN
  IF (SELECT count(*) FROM public.inventories) <> 1 THEN
    RAISE EXCEPTION 'A member should read only their company inventory';
  END IF;
  BEGIN
    PERFORM public.register_inventory('Pump', 'P-1', 'Test Maker', 'Pumps', 1, 0);
    RAISE EXCEPTION 'A member registered new inventory';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> '재고 등록 권한이 없습니다.' THEN RAISE; END IF;
  END;
END;
$$;

SET LOCAL ROLE anon;
DO $$
BEGIN
  IF has_table_privilege('public.inventories', 'SELECT') OR has_table_privilege('public.parts', 'SELECT') THEN
    RAISE EXCEPTION 'Anonymous visitors can read the parts or inventory tables';
  END IF;
  IF has_function_privilege('public.register_inventory(text,text,text,text,integer,integer,boolean,boolean,integer,integer,jsonb,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous visitors can call register_inventory';
  END IF;
END;
$$;

ROLLBACK;
