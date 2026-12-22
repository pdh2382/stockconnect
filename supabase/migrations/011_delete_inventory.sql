BEGIN;

CREATE OR REPLACE FUNCTION public.delete_inventory(
    p_inventory_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID;
    v_company_id UUID;
    v_role TEXT;
    v_inventory_id UUID;

BEGIN
    -- 1. 로그인 확인
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION '로그인이 필요합니다.';
    END IF;

    -- 2. 기업 소속 확인
    SELECT company_id, role
    INTO v_company_id, v_role
    FROM public.company_members
    WHERE user_id = v_user_id;

    IF v_company_id IS NULL THEN
        RAISE EXCEPTION '소속된 기업이 없습니다.';
    END IF;

    -- 3. 삭제 권한 확인
    IF v_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION '재고 삭제 권한이 없습니다.';
    END IF;

    -- 4. 자사 재고만 삭제
    DELETE FROM public.inventories
    WHERE id = p_inventory_id
      AND company_id = v_company_id

    RETURNING id INTO v_inventory_id;

    IF v_inventory_id IS NULL THEN
        RAISE EXCEPTION
            '재고가 존재하지 않거나 삭제 권한이 없습니다.';
    END IF;

    RETURN v_inventory_id;

END;
$$;

REVOKE ALL ON FUNCTION public.delete_inventory(
    UUID
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.delete_inventory(
    UUID
) TO authenticated;

COMMIT;