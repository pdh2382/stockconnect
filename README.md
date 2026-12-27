# StockConnect

제조기업이 다른 기업의 가용 부품을 검색하고 구매·대여 또는 긴급 조달을 요청하는 공모전용 MVP입니다. [시연] 표기가 붙은 기업, 재고, 단가와 거래는 가상 데이터입니다. 실제 결제, 배송, 계약 체결 기능은 없습니다.

## 로컬 실행

Node.js 26.15.1, npm, Next.js 16.5.3, Supabase CLI 3.8.0 환경에서 검증했습니다. 프로젝트 루트에 Git에서 제외된 `.env.local`을 만드세요.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<공개용 anon 키>
```

브라우저에 전달되는 변수입니다. 관리자 비밀 키는 여기에 넣지 마세요.

```sh
npm ci
npm run dev
```

[개발 서버](http://localhost:3000)에서 회원가입과 기업 등록을 마치세요. 기업의 최초 등록자는 owner가 됩니다. 다른 기업과 거래하려면 별도의 계정과 기업이 필요합니다.

## 공모전 시연

시연 계정을 설정한 Windows PC에서 같은 Windows 사용자로 Chrome을 사용합니다. 실행 중인 다른 서버가 3477 포트를 사용하지 않아야 합니다.

```powershell
npm.cmd run build
npm.cmd run demo
```

로컬 프로덕션 서버와 서로 분리된 Chrome 세션 두 개가 열립니다. 두 창을 닫으면 서버도 종료됩니다. 로그인 후 화면 공유를 시작하세요. 다른 창에서 변경한 상태는 새로고침으로 다시 확인하세요.

1. **구매** — 온결모션에서 DEMO-6205를 검색하고 경기 지역 해솔정밀의 베어링을 1개 요청합니다. 해솔정밀에서 거래 관리 → 받은 요청 → 승인 후 전체 및 거래 가능 수량이 각각 1개 줄었는지 확인합니다. 인도 후 거래 완료를 선택합니다.
2. **대여** — 같은 품목에서 대여를 선택하고 오늘 이후의 기간과 1개를 지정합니다. 승인 시 거래 가능 수량만 줄어듭니다. 공급사가 반납 확인을 누르면 가용 수량이 복구됩니다.
3. **긴급 조달** — 온결모션에서 긴급 조달 요청을 작성합니다. 해솔정밀에서 공급 제안하기를 열고 자사 재고, 수량, 단가, 일정을 입력합니다. 온결모션에서 제안을 수락한 뒤 거래 관리에서 승인 결과를 확인합니다.

시연은 연결된 DB에 기록됩니다. 재고가 부족하면 해솔정밀의 재고 관리에서 시연용 물량을 보충하거나 DEMO-PR18을 사용하세요. 최초 두 가상 기업만 로그인 계정이 연결돼 있습니다.

시연 도구는 현재 Windows 사용자의 로컬 앱 데이터 폴더에서 StockConnect-demo-1.clixml과 StockConnect-demo-2.clixml을 읽습니다. 비밀번호는 Windows 사용자별로 암호화되어 있습니다. 이 파일을 공유하거나 저장소에 추가하지 마세요. 다른 PC에서는 Supabase Auth에서 테스트 계정을 각각 생성한 뒤 별도 기업으로 가입해 일반 로그인으로 시연할 수 있습니다. 기존 시연 기업에 연결할 때는 프로젝트 관리자가 사용자 ID와 소속 유무를 확인하고 해당 시연 기업에만 company_members 행을 추가해야 합니다.

## DB 운영

- 001~004는 기업, 구성원, 공통 부품, 재고를 정의합니다. 005~011은 기업 등록 및 재고 CRUD, RLS와 권한을 구성합니다.
- 012는 비공개 sc_market 스키마와 market RPC, 활성 대여 수량을 보호하는 트리거를 추가합니다.
- 기존 연결 프로젝트에는 001~012가 적용되어 있습니다. 재실행하지 마세요. 신규 환경에서는 Supabase Auth가 제공되는 빈 프로젝트를 연결한 후 대상과 차이를 먼저 확인하세요.

```sh
npx supabase migration list --remote
npx supabase db push --remote --skip-vault --dry-run
```

검토한 신규 변경만 `npx supabase db push --remote --skip-vault`로 적용합니다. 가상 데이터가 필요한 환경에서만 `npx supabase db query --remote --file supabase/seed.sql`을 실행합니다. 시드는 기존 행을 덮어쓰지 않으며 만료된 기한과 감소한 재고도 초기화하지 않습니다.

## 검증

- `npm run typecheck`, `npm run lint`, `npm run build`로 정적 검사와 빌드를 실행합니다.
- `npm test`는 입력 검증 및 메모리 내 PostgreSQL 호환 환경에서 신규 DB 전체 마이그레이션과 권한, 거래, 시드를 검증합니다. 운영 DB에 연결하지 않습니다.
- `npm run smoke`는 빌드 이후 시연 계정으로 로그인과 조회를 검증합니다.
- `node tests/demo.mjs browser`는 실제 시연용 거래를 만들고 베어링 2개를 소비합니다. 시작 시 최소 2개가 필요합니다.
- `node tests/demo.mjs concurrency`는 연결된 프로젝트에서 시연 센서의 동시 승인과 반납을 검증합니다. 거래 기록이 남고 정상 종료 시 가용 수량이 복구됩니다.

## 배포

기존 Vercel 프로젝트에 이 저장소와 main 브랜치, 위 두 공개 환경변수가 연결되어 있는지 확인하세요. 배포 후 로그인과 보호 페이지 이동, 두 기업의 거래를 검증하세요. 진행 결과와 제한은 [개발 보고서](DEVELOPMENT_REPORT.md)에 기록했습니다.
