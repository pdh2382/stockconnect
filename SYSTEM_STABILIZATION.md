# StockConnect 4차 통합 안정화

2027-01-02 KST · main · 기준 39419a3 · Windows · Node 26.15.1 · Next.js 16.5.3 · Supabase CLI 3.8.0

## 판정과 실행 방법

**격리 로컬 사용자 테스트 GO**. 현재 PC의 프로젝트 루트에서 다음 PowerShell 명령을 실행한다. PATH가 이미 설정되어 있으면 첫 줄은 생략한다. 처음 설치하는 PC에서는 Chrome, Node, npm을 준비하고 npm.cmd ci로 의존성을 설치한다.

```powershell
$env:Path="$HOME\Downloads\node-v26.15.1-win-x64;$HOME\Downloads\PortableGit\cmd;$env:Path"
npm.cmd run demo:local
```

3477 포트를 비우고 한 번에 한 인스턴스만 실행한다. 공급 기업 해솔정밀과 구매 기업 온결모션이 서로 다른 Chrome 세션에서 열린다. 각 창의 내 기업에서 소속을 확인한다. 운영 로그인이나 clixml은 필요 없다. 로그아웃했다면 두 창을 닫고 다시 실행한다.

1. 구매사에서 DEMO-6205를 검색하고 경기 해솔정밀 재고로 1개 구매를 요청한다. 기존 시드 요청과 구분할 메시지를 남긴다.
2. 공급사에서 거래 관리 → 받은 요청으로 이동한다. 해당 메시지의 승인 모달에서 Esc로 취소한 뒤 다시 열어 확인한다. 구매사는 승인 상태, 공급사는 재고와 대시보드 변화를 확인한다. 인도 후 완료까지 진행한다.
3. 대여 기간을 내일부터 이틀로 지정하고 같은 흐름을 반복한다. 승인과 반납에서 가용 수량만 변하는지 확인한다.
4. 구매사에서 긴급 조달을 요청하고 공급사에서 품번 일치 후보와 대체 후보를 제안한다. 구매사에서 가격·납기를 비교하고 하나를 거절한 뒤 다른 제안을 수락한다.
5. 재고 관리에서 DEMO-SV-750W 등 거래가 없는 재고를 수정하거나 삭제해 본다. 모바일 표는 내부에서 좌우로 스크롤한다. 같은 수정 페이지를 두 탭에서 열고 한쪽을 먼저 저장하면 충돌 처리를 볼 수 있다.
6. 역할, 경로, 품번, 입력, 예상 결과, 실제 결과와 화면 폭을 기록한다. 두 창을 모두 닫으면 서버와 메모리 DB가 종료되어 실습 결과가 사라진다.

**운영 DB 연결 사용자 테스트 및 공개 배포 NO-GO**. 기존 npm run demo와 npm run dev는 연결된 Supabase를 사용한다. 실습에는 반드시 demo:local을 사용한다. 원격 013 적용은 관리자가 쓰기 및 앱 전환을 통제할 수 없어 사용자 지시에 따라 보류했다. 신규 가입과 이메일 자동 인증은 변경하지 않았다.

## 변경 전후

|항목|작업 전|작업 후|
|---|---|---|
|확인 절차|Playwright의 기본 confirm 취소로 전송 전 종료 가능|React 확인 모달에서 사용자가 결정하고 테스트는 확인 버튼을 지정|
|재고 수정|원격 012에서 revision 조회 불가, 충돌 후 수동 복귀|012 불일치 안내, 격리 013에서 충돌 시 저장 차단 및 최신 정보 다시 불러오기|
|재고 삭제|브라우저 확인창과 alert|업무 정보와 삭제 경고, 진행 표시, 외래키 오류 안내, 성공 알림과 갱신|
|두 기업 실습|별도 시연 자격 파일과 연결 프로젝트 필요|별도 빌드, 가상 세션과 메모리 DB로 반복 가능|
|서버 렌더링|로그인 상태 사전 렌더링 중 Supabase Date.now 오류 재현|설치된 Next.js의 io()로 세션 초기화를 요청 시점까지 지연|
|원격 DB|001~012|조회와 승인된 암호화 백업만 수행. 원격 변경 없음|

## 변경 파일

- 공통 UI와 서버 세션 — src/components/ConfirmDialog.tsx, ActionNotice.tsx, FocusRefresh.tsx, src/app/layout.tsx, src/lib/supabase/server.ts
- 업무 경로 — src/components/MarketForms.tsx, InventoryActions.tsx, InventoryDetailsForm.tsx, src/app/(market)/transactions/page.tsx, src/app/(market)/requests/page.tsx, src/app/inventory/page.tsx, src/app/inventory/[id]/edit/page.tsx
- 검증과 실행 — tests/browser.mjs, tests/local-db.mjs, tests/local-ui.mjs, tests/market.mjs, tests/pg-race.mjs, tests/restore-check.mjs, tests/inventory-preflight.sql, package.json
- 격리 빌드 복사본의 중복 검사 방지 — eslint.config.mjs, tsconfig.json
- 문서 — README.md, SYSTEM_STABILIZATION.md

tests/demo.mjs의 기존 실행 인자는 유지했다. 시연과 자동화의 브라우저 제어는 tests/browser.mjs에 있다. 마이그레이션 원본, 상태 전이, 권한 정책 및 인증 설정 변경은 없다.

## 공통 확인과 오류 처리

거래 승인·거절·요청 취소·구매 완료·반납, 공급 제안 등록·수락·거절, 재고 삭제에서 dialog.showModal()을 사용한다. 기존에 확인창이 없던 구매·대여 요청 및 긴급 요청 등록은 기존 제출 방식을 유지한다. 모달이 뜨는 동작은 확인하기 전 쓰기 RPC를 보내지 않는다. 거래는 브라우저에서 market을 직접 호출하고 삭제는 delete_inventory를 호출한다.

기업, 부품, 품번, 수량, 가격과 일정 등 현재 화면의 값을 표시한다. 확정 수량은 DB에서 검증한다. 취소에 초기 포커스를 두고 Esc와 취소로 닫으며 기본 dialog가 포커스를 복원한다. 처리 중에는 중복 전송 및 닫기를 막고 파괴적 작업은 빨간색으로 구분한다. 실패는 모달 안에서 안내하며 성공은 행이 사라져도 공통 상태 영역에 알린다.

## 원격 사전 점검과 복구 범위

대상은 .env.local과 일치하는 stockconnect production이다. CLI --remote 대상 지정과 --read-only로 조회했다. 별도의 프로젝트 연결 파일이나 인증정보를 저장소에 추가하지 않았다.

|항목|조회 결과|
|---|---|
|이력|001~012 연속. 013 없음|
|재고 스키마|id, company_id, part_id, quantity, available_quantity, is_for_sale, is_for_rent, sale_price, rental_price, created_at. revision 없음|
|트리거|guard_rentals 활성. bump_revision 함수와 트리거 없음|
|함수|market, register_company, register_inventory, update_inventory, delete_inventory의 공백 정규화 정의 지문이 로컬 012와 일치. 모두 SECURITY DEFINER. authenticated 실행 가능, anon과 service_role의 직접 EXECUTE 없음. update_inventory_checked 없음|
|RLS|업무 테이블 7개 활성. authenticated의 본인 소속·자사 기업 및 재고·공통 부품 SELECT 정책 확인. public 4개 테이블의 authenticated 직접 쓰기 권한 없음|
|기준값|기업 12, 소속 4, 부품 29, 재고 51, 긴급 요청 8, 제안 6, 거래 22. 전체 700개, 가용 337개. 재고 테이블 57,344바이트|
|거래|구매 대기 3·승인 3·완료 4·취소 2. 대여 대기 1·완료 6·취소 3. 승인 중 대여 0개|
|무결성|수량 범위 오류 0, 활성 대여 보호 수량 위반 0, 다중 소속 0. 비가용 수량에는 사내 사용분도 포함될 수 있음|
|세션 및 잠금|조회 세션 제외 7개 세션, 열린 트랜잭션 0, 대기 잠금 0. 별도 기준 조회에서 활성 세션 0, 재고 잠금 0. 순간값이므로 쓰기 중지를 증명하지 않음|
|백업|CLI 물리 백업 목록 0건, PITR 꺼짐. 승인된 업무 데이터 논리 백업 보관|

### 백업 및 013 전환 리허설

사용자가 승인한 업무 7개 테이블을 단일 SELECT로 추출했다. 로컬 백업 파일은 `%LOCALAPPDATA%\StockConnect\Backups\012-20270102-172840.dpapi`이다. Windows DPAPI CurrentUser 방식으로 보호된다. 현재 Windows 계정에서 복호화할 수 있으므로 공유 및 Git 추가를 금지한다. Auth 비밀번호·토큰은 포함하지 않았다.

복호화한 내용을 메모리에서 tests/restore-check.mjs의 표준 입력으로 전달했다. 001~012를 적용한 격리 PGlite에 소속과 연결된 사용자 ID만 임시 재구성하고 모든 행을 복원했다. 원격 Auth와 연결된 소속 4건을 확인했다. 테이블별 ID 정렬 후 JSONB 값을 비교했고 013 적용 후 새 revision만 제외해 다시 비교했다. 기존 132행 전체 일치, 서로 다른 revision 51개 확인. 원격 쓰기 및 원격 QA 생성은 없었다.

별도 가상 데이터 테스트에서 013 커밋 전 강제 오류, 트랜잭션 롤백, 기존 권한·데이터 복구, 정상 전환, revision 교체, 구 함수 권한 회수, 오래된 값과 타사 접근 거부를 확인했다. 실제 운영 Auth 복원, 프로젝트 전체 복구 및 복구 시간은 미검증이다. 이 백업은 점검 시점의 업무 복구본이다.

### 운영 전환 조건

1. 이력과 스키마, 외부 클라이언트 및 자동 작업을 재확인한다. 구 앱은 013 적용 후 update_inventory 실행 권한을 잃고 새 앱은 012에서 수정할 수 없다.
2. 관리자가 앱, 열린 탭, 직접 RPC, 자동 작업의 쓰기를 중지하고 진행 중인 트랜잭션 종료를 확인한다. 단순 화면 차단만으로 충족되지 않는다. 최신 백업과 기준값을 다시 확보하고 복구 및 호환 앱 전환을 준비한다.
3. 영향, 위험, 검증 절차를 보고하고 별도 승인 후 [013](supabase/migrations/013_inventory_revision.sql)만 적용한다. UUID 기본값으로 테이블 재작성 및 잠금이 발생할 수 있다. 적용 이력과 API 스키마 반영, 데이터 보존, 권한, 트리거, 정상·충돌 수정 및 거래를 재검증한다. 원격 QA 데이터는 별도 승인 대상이다.
4. 오류가 나면 쓰기 중지를 유지하고 실제 이력·컬럼·권한과 트랜잭션 상태부터 확인한다. 커밋 전에는 롤백 상태를 대조하고 커밋 후에는 호환 앱 수정 또는 검증된 복구 절차를 검토한다. 무조건 재실행, 이력 임의 수정, DB 초기화 및 앱 단독 롤백은 피한다.

## 검증 결과

|검사|결과와 근거|
|---|---|
|TypeScript, ESLint|npm.cmd run typecheck, npm.cmd run lint 통과|
|단위 및 격리 DB|npm.cmd test 단위 10/10, PGlite 거래·권한·시드 반복 및 012→013 전환 통과|
|복원|운영 업무 테이블 암호화 백업 → 메모리 복원 및 013 전환 비교 통과|
|구매|부품·지역 검색, 요청·취소·거절·승인·완료 통과. DEMO-6205 전체/가용 13/6 → 12/5|
|대여|기간 누락·역전·과거 기간·가격 불일치 거부. 12/5 → 12/4 → 반납 12/5. 중복 반납 차단|
|긴급 조달|검색에서 요청 초안, 품번 후보, 서로 다른 재고 2건 제안, 최저가·최단 납기 표시, 별도 거절 및 수락, 승인 거래 생성, 12/5 → 11/4. 중복 수락과 재고 부족 시 마감 차단도 검증|
|재고 수정|기존 값 표시, 수량·가격 저장, 판매에서 대여로 조건 전환, 두 탭에서 오래된 저장 차단 및 최신 값 재조회. 구매·대여·반납 후 revision 변경 검증|
|삭제|거래 없는 자사 재고 정상 삭제와 카탈로그 보존. 일반 구성원·타사·제안만 있는 재고·거래 연결 재고 삭제 거부. UI 취소 시 전송 0회, 연속 클릭 시 1회, 처리 중 Esc 차단 및 23503 안내 확인|
|권한|소속별 조회, 익명 RPC 거부, 비관리자 승인·거절·수정 차단, 판매자 본인 주문·초과 수량·구매자 승인 거부|
|동시성|Windows PostgreSQL 17.12 격리 UTF8 DB에 001~013 적용. 두 세션에서 pg_blocking_pids로 실제 대기 확인. 가용 1개 승인 2건 중 1건 성공, 1건 거부. 같은 거래 반납도 1건만 성공해 1/1로 복원. 테스트 서버 종료|
|대시보드|등록 재고·가용 수량·구매 진행·대여 진행·응답 대기·긴급 조달 진행·품번 일치·완료 순서로 삭제 직전 공급사 7/51/1/0/1/0/3/0, 삭제 직후 6/43/1/0/1/0/2/0. 거래 후 공급사 6/41/2/0/1/0/2/2, 구매사 7/52/2/0/0/1/0/2. 시드와 기대 변화 일치|
|Production Build|일반 빌드와 격리 빌드 각각 16/16. 격리 앱은 coverage/local-app에 소스·설정·public을 복사하고 루트 node_modules를 사용함|
|화면|390px·1366px 공개 3개 화면 및 보호 경로 9개 로그인 이동, 로그인 후 각 폭 13개 화면·상태의 문서 가로 넘침 검사. 검색, 조달 초안, 규격 메모, 로그아웃, 가입 폼 검증, 재로그인 복귀 통과|
|브라우저 거래|자동화에서 모달 내부 확인을 선택하고 market POST 응답과 반영 값을 검사. Esc 후 트리거로 포커스 복원, 삭제 성공 상태 표시와 의도한 DB 거부 안내 확인. 두 기업의 실제 Chrome 창 전환 포함 통과|
|Git|변경 파일 및 신규 파일 검토, git diff --check 통과. HEAD 39419a3 유지. 커밋·푸시·배포 없음|

### 재현과 한계

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
node tests/browser.mjs --isolated --headed
node tests/browser.mjs --isolated --qa
node tests/browser.mjs --isolated --public
```

격리 브라우저는 로컬 주소와 임시 포트만 허용한다. 로그인과 REST 전송은 테스트 어댑터가 모사한다. 가상 기업의 업무 처리는 authenticated 역할과 세션별 auth.uid()를 설정하고 마이그레이션 SQL을 실행한다. 운영 Auth·정책 설정이나 원격 거래 성공을 의미하지 않는다. 테스트 캡처는 Git 제외 경로 coverage/qa/release, coverage/approval.png, coverage/delete.png에 있다.

실제 창 전환 실험에서 Playwright의 배경 창도 document.hasFocus()가 true여서 최초 승인 결과가 25초 안에 표시되지 않았다. 직접 포커스 이벤트를 전달하는 회귀 검사와 별도로, 창을 표시하는 시연 도구는 쓰기 RPC가 성공하면 같은 도구의 상대 창에 갱신 이벤트만 보낸다. 세션이나 업무 데이터는 보내지 않는다. 이 경로에서 구매와 대여 승인 결과를 수동 새로고침 없이 확인했다. 일반 브라우저는 focus·visibilitychange 이벤트를 사용한다. 자동화 도구가 없는 서로 다른 실제 PC에서의 갱신은 미검증이다.

동시성 검사는 단일 연결 PGlite의 한계를 보완하는 별도 Windows 검사다. Git 제외 경로에만 도구를 설치했다. Microsoft Visual C++ 런타임을 찾을 수 있는 환경에서 실행한다. 이 PC에서는 설치된 서명 유효 런타임이 있는 폴더를 해당 검사 프로세스 PATH에만 추가했다.

```powershell
npm.cmd install --prefix coverage/pg-tools --no-save --ignore-scripts --no-audit --no-fund @embedded-postgres/windows-x64@17.12.0-beta.19 pg@8
node tests/pg-race.mjs
```

## 잔여 문제와 우선순위

|심각도|상태와 권장 조치|
|---|---|
|P0|운영 013 미적용. 구 수정 함수에는 거래 후 덮어쓰기 위험이 남는다. 최신 복구본, DB 쓰기 중지, 앱 전환 통제와 사용자 승인 후에만 전환한다.|
|P0|신규 가입 허용·이메일 자동 인증 유지. 공개 전에 가입 범위 및 기존 계정 소속을 별도 승인하에 점검한다.|
|P1|운영 012 연결 시 현재 수정 화면에서 저장 불가. 데이터베이스 업데이트 안내를 표시하며 구 함수로 우회하지 않는다. 격리 환경에서는 재현되지 않는다.|
|P1 해결|브라우저 확인창 자동 취소, 시연 창 갱신 누락, 세션 시각 조회 관련 서버 오류는 수정 후 격리 검증했다.|
|P2|delete_inventory는 ID와 자사 권한만 확인한다. 다른 관리자가 수정한 미거래 재고를 오래된 화면에서 삭제할 수 있다. 거래·제안 FK는 유지된다. 별도 마이그레이션에서 원본 revision 확인과 행 잠금, 구 RPC 권한 전환을 함께 검토한다. 이번에는 미적용이다.|
|P2|업무 데이터 복구는 현재 Windows 계정에 의존한다. 전체 프로젝트 재해 복구 및 실제 운영 전환 시간은 확보되지 않았다.|
|P3|Node의 MODULE_TYPELESS_PACKAGE_JSON 경고가 남아 있다. 테스트 결과에 영향 없음.|
