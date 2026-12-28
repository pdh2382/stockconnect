BEGIN;

ALTER TABLE public.inventories
  ADD COLUMN revision uuid NOT NULL DEFAULT gen_random_uuid();

CREATE FUNCTION sc_market.bump_revision() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.revision := gen_random_uuid();
  RETURN NEW;
END;
$$;
CREATE TRIGGER bump_revision BEFORE UPDATE ON public.inventories
  FOR EACH ROW EXECUTE FUNCTION sc_market.bump_revision();

-- Keep 010's validation internal. Clients must submit the original revision.
REVOKE ALL ON FUNCTION public.update_inventory(uuid,int,int,boolean,boolean,int,int)
  FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.update_inventory_checked(
  p_inventory_id uuid, p_revision uuid, p_quantity int, p_available_quantity int,
  p_is_for_sale boolean, p_is_for_rent boolean,
  p_sale_price int DEFAULT NULL, p_rental_price int DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.inventories i
    JOIN public.company_members m ON m.company_id = i.company_id
    WHERE i.id = p_inventory_id AND i.revision = p_revision
      AND m.user_id = auth.uid() AND m.role IN ('owner','admin')
    FOR UPDATE OF i;
  IF NOT FOUND THEN
    RAISE EXCEPTION '재고가 변경되었거나 수정 권한이 없습니다. 페이지를 새로고침한 뒤 다시 확인해 주세요.';
  END IF;
  RETURN public.update_inventory(p_inventory_id, p_quantity, p_available_quantity,
    p_is_for_sale, p_is_for_rent, p_sale_price, p_rental_price);
END;
$$;
REVOKE ALL ON FUNCTION public.update_inventory_checked(uuid,uuid,int,int,boolean,boolean,int,int)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_inventory_checked(uuid,uuid,int,int,boolean,boolean,int,int)
  TO authenticated;
COMMIT;
