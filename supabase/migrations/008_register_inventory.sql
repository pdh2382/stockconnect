BEGIN;

CREATE OR REPLACE FUNCTION public.register_inventory(
    p_name TEXT,
    p_part_number TEXT,
    p_manufacturer TEXT,
    p_category TEXT,
    p_quantity INTEGER,
    p_available_quantity INTEGER,
    p_is_for_sale BOOLEAN DEFAULT FALSE,
    p_is_for_rent BOOLEAN DEFAULT FALSE,
    p_sale_price INTEGER DEFAULT NULL,
    p_rental_price INTEGER DEFAULT NULL,
    p_specifications JSONB DEFAULT '{}',
    p_description TEXT DEFAULT NULL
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
    v_part_id UUID;
    v_inventory_id UUID;
BEGIN

    -- 1. 사용자 인증 확인
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION '로그인이 필요합니다.';
    END IF;


    -- 2. 소속 기업 및 권한 확인
    SELECT company_id, role
    INTO v_company_id, v_role
    FROM public.company_members
    WHERE user_id = v_user_id;

    IF v_company_id IS NULL THEN
        RAISE EXCEPTION '소속된 기업이 없습니다.';
    END IF;

    IF v_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION '재고 등록 권한이 없습니다.';
    END IF;


    -- 3. 부품 필수 정보 검증
    IF p_name IS NULL OR trim(p_name) = '' THEN
        RAISE EXCEPTION '부품명을 입력해 주세요.';
    END IF;

    IF p_part_number IS NULL
       OR trim(p_part_number) = '' THEN
        RAISE EXCEPTION '부품번호를 입력해 주세요.';
    END IF;

    IF p_manufacturer IS NULL
       OR trim(p_manufacturer) = '' THEN
        RAISE EXCEPTION '제조사를 입력해 주세요.';
    END IF;

    IF p_category IS NULL OR trim(p_category) = '' THEN
        RAISE EXCEPTION '카테고리를 입력해 주세요.';
    END IF;


    -- 4. 재고 수량 검증
    IF p_quantity IS NULL OR p_quantity < 0 THEN
        RAISE EXCEPTION '전체 수량은 0 이상이어야 합니다.';
    END IF;

    IF p_available_quantity IS NULL
       OR p_available_quantity < 0
       OR p_available_quantity > p_quantity THEN
        RAISE EXCEPTION
            '거래 가능 수량은 전체 수량을 초과할 수 없습니다.';
    END IF;


    -- 5. 거래 설정 검증
    IF p_is_for_sale IS NULL
       OR p_is_for_rent IS NULL THEN
        RAISE EXCEPTION '거래 방식을 설정해 주세요.';
    END IF;

    IF NOT p_is_for_sale
       AND NOT p_is_for_rent
       AND p_available_quantity > 0 THEN
        RAISE EXCEPTION
            '거래 가능 수량이 있다면 판매 또는 대여를 활성화해 주세요.';
    END IF;


    -- 6. 가격 검증
    IF p_is_for_sale AND (
        p_sale_price IS NULL OR p_sale_price <= 0
    ) THEN
        RAISE EXCEPTION '유효한 판매 가격을 입력해 주세요.';
    END IF;

    IF p_is_for_rent AND (
        p_rental_price IS NULL OR p_rental_price <= 0
    ) THEN
        RAISE EXCEPTION '유효한 일일 대여 가격을 입력해 주세요.';
    END IF;


    -- 7. 규격 데이터 검증
    IF p_specifications IS NULL
       OR jsonb_typeof(p_specifications) <> 'object' THEN
        RAISE EXCEPTION '부품 규격은 JSON 객체여야 합니다.';
    END IF;


    -- 8. 기존 부품 확인
    SELECT id
    INTO v_part_id
    FROM public.parts
    WHERE manufacturer = trim(p_manufacturer)
      AND part_number = trim(p_part_number);


    -- 9. 기존 부품이 없으면 신규 생성
    IF v_part_id IS NULL THEN

        INSERT INTO public.parts (
            name,
            part_number,
            manufacturer,
            category,
            specifications,
            description
        )
        VALUES (
            trim(p_name),
            trim(p_part_number),
            trim(p_manufacturer),
            trim(p_category),
            p_specifications,
            NULLIF(trim(p_description), '')
        )
        ON CONFLICT (manufacturer, part_number)
        DO NOTHING
        RETURNING id INTO v_part_id;

        -- 다른 기업이 동시에 같은 부품을 등록한 경우
        IF v_part_id IS NULL THEN
            SELECT id
            INTO v_part_id
            FROM public.parts
            WHERE manufacturer = trim(p_manufacturer)
              AND part_number = trim(p_part_number);
        END IF;

    END IF;


    -- 10. 자사 중복 재고 확인
    IF EXISTS (
        SELECT 1
        FROM public.inventories
        WHERE company_id = v_company_id
          AND part_id = v_part_id
    ) THEN
        RAISE EXCEPTION '이미 등록된 재고입니다.';
    END IF;


    -- 11. 기업별 재고 등록
    INSERT INTO public.inventories (
        company_id,
        part_id,
        quantity,
        available_quantity,
        is_for_sale,
        is_for_rent,
        sale_price,
        rental_price
    )
    VALUES (
        v_company_id,
        v_part_id,
        p_quantity,
        p_available_quantity,
        p_is_for_sale,
        p_is_for_rent,
        CASE
            WHEN p_is_for_sale THEN p_sale_price
            ELSE NULL
        END,
        CASE
            WHEN p_is_for_rent THEN p_rental_price
            ELSE NULL
        END
    )
    RETURNING id INTO v_inventory_id;


    -- 12. 생성된 재고 ID 반환
    RETURN v_inventory_id;

END;
$$;


-- 13. 함수 실행 권한 제한
REVOKE ALL ON FUNCTION public.register_inventory(
    TEXT, TEXT, TEXT, TEXT,
    INTEGER, INTEGER,
    BOOLEAN, BOOLEAN,
    INTEGER, INTEGER,
    JSONB, TEXT
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.register_inventory(
    TEXT, TEXT, TEXT, TEXT,
    INTEGER, INTEGER,
    BOOLEAN, BOOLEAN,
    INTEGER, INTEGER,
    JSONB, TEXT
) TO authenticated;

COMMIT;