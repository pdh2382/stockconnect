CREATE OR REPLACE FUNCTION public.register_company(
    p_name TEXT,
    p_business_number TEXT,
    p_region TEXT,
    p_industry TEXT DEFAULT NULL,
    p_address TEXT DEFAULT NULL,
    p_phone TEXT DEFAULT NULL,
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
    v_business_number TEXT;
BEGIN
    -- 1. 현재 로그인한 사용자 확인
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION '로그인이 필요합니다.';
    END IF;

    -- 동일 사용자의 동시 등록 요청 방지
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(v_user_id::TEXT, 0)
    );

    -- 2. 필수 입력값 검증
    IF p_name IS NULL OR trim(p_name) = '' THEN
        RAISE EXCEPTION '기업명을 입력해 주세요.';
    END IF;

    IF p_region IS NULL OR trim(p_region) = '' THEN
        RAISE EXCEPTION '소재 지역을 입력해 주세요.';
    END IF;

    -- 3. 사업자등록번호 정규화
    v_business_number := replace(
        trim(p_business_number), '-', ''
    );

    IF v_business_number IS NULL
       OR v_business_number !~ '^[0-9]{10}$' THEN
        RAISE EXCEPTION '사업자등록번호는 숫자 10자리여야 합니다.';
    END IF;

    -- 4. 기존 소속 여부 확인
    IF EXISTS (
        SELECT 1
        FROM public.company_members
        WHERE user_id = v_user_id
    ) THEN
        RAISE EXCEPTION '이미 소속된 기업이 있습니다.';
    END IF;

    -- 5. 사업자등록번호 중복 확인
    IF EXISTS (
        SELECT 1
        FROM public.companies
        WHERE replace(business_number, '-', '')
              = v_business_number
    ) THEN
        RAISE EXCEPTION '이미 등록된 사업자등록번호입니다.';
    END IF;

    -- 6. 기업 정보 등록
    INSERT INTO public.companies (
        name,
        business_number,
        region,
        industry,
        address,
        phone,
        description,
        is_verified
    )
    VALUES (
        trim(p_name),
        v_business_number,
        trim(p_region),
        NULLIF(trim(p_industry), ''),
        NULLIF(trim(p_address), ''),
        NULLIF(trim(p_phone), ''),
        NULLIF(trim(p_description), ''),
        FALSE
    )
    RETURNING id INTO v_company_id;

    -- 7. 기업 등록자를 owner로 지정
    INSERT INTO public.company_members (
        company_id,
        user_id,
        role
    )
    VALUES (
        v_company_id,
        v_user_id,
        'owner'
    );

    -- 8. 생성된 기업 ID 반환
    RETURN v_company_id;
END;
$$;

-- 9. 함수 실행 권한 제한
REVOKE ALL ON FUNCTION public.register_company(
    TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.register_company(
    TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) TO authenticated;