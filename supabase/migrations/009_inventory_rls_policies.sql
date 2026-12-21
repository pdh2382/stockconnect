BEGIN;

-- 1. RLS 활성화
ALTER TABLE public.parts
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.inventories
ENABLE ROW LEVEL SECURITY;


-- 2. 기존 테이블 접근 권한 초기화
REVOKE ALL ON TABLE public.parts
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON TABLE public.inventories
FROM PUBLIC, anon, authenticated;


-- 3. 로그인 사용자에게 조회 권한 부여
GRANT SELECT ON TABLE public.parts
TO authenticated;

GRANT SELECT ON TABLE public.inventories
TO authenticated;


-- 4. 공통 부품 카탈로그 조회 정책
CREATE POLICY "Authenticated users can read parts"
ON public.parts
FOR SELECT
TO authenticated
USING (true);


-- 5. 자사 재고 조회 정책
CREATE POLICY "Users can read their own company inventories"
ON public.inventories
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.company_members AS cm
        WHERE cm.company_id = inventories.company_id
          AND cm.user_id = (SELECT auth.uid())
    )
);

COMMIT;