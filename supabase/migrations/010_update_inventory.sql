BEGIN;

CREATE OR REPLACE FUNCTION public.update_inventory(
    p_inventory_id UUID,
    p_quantity INTEGER,
    p_available_quantity INTEGER,
    p_is_for_sale BOOLEAN,
    p_is_for_rent BOOLEAN,
    p_sale_price INTEGER DEFAULT NULL,
    p_rental_price INTEGER DEFAULT NULL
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

    -- 2. 기업 소속 및 역할 확인
    SELECT company_id, role
    INTO v_company_id, v_role
    FROM public.company_members
    WHERE user_id = v_user_id;

    IF v_company_id IS NULL THEN
        RAISE EXCEPTION '소속된 기업이 없습니다.';
    END IF;

    IF v_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION '재고 수정 권한이 없습니다.';
    END IF;

    -- 3. 수량 검증
    IF p_quantity IS NULL OR p_quantity < 0 THEN
        RAISE EXCEPTION
            '전체 수량은 0 이상이어야 합니다.';
    END IF;

    IF p_available_quantity IS NULL
        OR p_available_quantity < 0
        OR p_available_quantity > p_quantity
    THEN
        RAISE EXCEPTION
            '거래 가능 수량을 확인해 주세요.';
    END IF;

    -- 4. 거래 조건 검증
    IF p_is_for_sale IS NULL
        OR p_is_for_rent IS NULL
    THEN
        RAISE EXCEPTION
            '거래 방식을 설정해 주세요.';
    END IF;

    IF NOT p_is_for_sale
        AND NOT p_is_for_rent
        AND p_available_quantity > 0
    THEN
        RAISE EXCEPTION
            '판매 또는 대여를 활성화해 주세요.';
    END IF;

    -- 5. 가격 검증
    IF p_is_for_sale
        AND (
            p_sale_price IS NULL
            OR p_sale_price <= 0
        )
    THEN
        RAISE EXCEPTION
            '유효한 판매 가격을 입력해 주세요.';
    END IF;

    IF p_is_for_rent
        AND (
            p_rental_price IS NULL
            OR p_rental_price <= 0
        )
    THEN
        RAISE EXCEPTION
            '유효한 일일 대여 가격을 입력해 주세요.';
    END IF;

    -- 6. 자사 재고 수정
    UPDATE public.inventories
    SET
        quantity = p_quantity,
        available_quantity = p_available_quantity,
        is_for_sale = p_is_for_sale,
        is_for_rent = p_is_for_rent,

        sale_price = CASE
            WHEN p_is_for_sale THEN p_sale_price
            ELSE NULL
        END,

        rental_price = CASE
            WHEN p_is_for_rent THEN p_rental_price
            ELSE NULL
        END

    WHERE id = p_inventory_id
      AND company_id = v_company_id

    RETURNING id INTO v_inventory_id;

    IF v_inventory_id IS NULL THEN
        RAISE EXCEPTION
            '재고가 존재하지 않거나 수정 권한이 없습니다.';
    END IF;

    RETURN v_inventory_id;

END;
$$;

REVOKE ALL ON FUNCTION public.update_inventory(
    UUID,
    INTEGER,
    INTEGER,
    BOOLEAN,
    BOOLEAN,
    INTEGER,
    INTEGER
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.update_inventory(
    UUID,
    INTEGER,
    INTEGER,
    BOOLEAN,
    BOOLEAN,
    INTEGER,
    INTEGER
) TO authenticated;

COMMIT;