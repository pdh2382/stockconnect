BEGIN;

-- 1. RLS 활성화 확인
ALTER TABLE public.companies
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.company_members
ENABLE ROW LEVEL SECURITY;


-- 2. 기존 직접 접근 권한 제거
REVOKE ALL ON TABLE public.companies
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON TABLE public.company_members
FROM PUBLIC, anon, authenticated;


-- 3. 인증된 사용자에게 조회 권한 부여
GRANT SELECT ON TABLE public.companies
TO authenticated;

GRANT SELECT ON TABLE public.company_members
TO authenticated;


-- 4. 자신의 소속 관계만 조회 허용
CREATE POLICY "Users can read their own membership"
ON public.company_members
FOR SELECT
TO authenticated
USING (
    user_id = (SELECT auth.uid())
);


-- 5. 자신이 소속된 기업만 조회 허용
CREATE POLICY "Users can read their own company"
ON public.companies
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.company_members AS cm
        WHERE cm.company_id = companies.id
          AND cm.user_id = (SELECT auth.uid())
    )
);

COMMIT;