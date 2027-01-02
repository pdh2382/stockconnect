import Link from "next/link";
import { market, inventoryRows, type Deal, type Need } from "@/lib/market";
import { matchingNeeds } from "@/lib/supply";

type Entry = [string, string, string];

function Activity({ title, items }: { title: string; items: Entry[] }) {
  return <section className="panel">
    <h2>{title} · {items.length}</h2>
    {!items.length && <p>현재 표시할 내역이 없습니다.</p>}
    {items.map(([href, label, detail]) => (
      <Link className="block border-t border-border py-3 hover:text-primary" key={href} href={href}>
        <b>{label} →</b><br /><small>{detail}</small>
      </Link>
    ))}
  </section>;
}

export default async function Dashboard() {
  const { db, rows, manage, companyId, today } = await market<Deal>("transactions");
  const [requests, allStocks, company] = await Promise.all([
    db.rpc("market", { action: "requests", payload: {} }),
    inventoryRows(db),
    db.from("companies").select("name").eq("id", companyId).single(),
  ]);
  if (requests.error || !company.data) throw Error("기업 현황 조회 실패");
  const stocks = allStocks.filter(s=>!s.archived);
  const needs = requests.data as Need[];
  const matches = matchingNeeds(needs, stocks);
  const own = needs.filter(n => n.mine && !n.closed && n.days >= 0);
  const active = rows.filter(d => d.status === "waiting" || d.status === "approved");
  const pending = active.filter(d => !d.outgoing && d.status === "waiting");
  const metrics: [string, number, string][] = [
    ["등록 재고", stocks.length, "/inventory"],
    ["가용 수량", stocks.reduce((sum,s) => sum+s.qty,0), "/inventory"],
    ["구매 진행", active.filter(d => d.kind === "buy").length, "/transactions"],
    ["대여 진행", active.filter(d => d.kind === "rent").length, "/transactions"],
    ["응답 대기", pending.length, "/transactions?tab=received"],
    ["긴급 조달 진행", own.length, "/requests?view=mine"],
    ["품번 일치", matches.length, "/requests?view=match"],
    ["거래 완료", rows.filter(d => d.status === "done").length, "/transactions"],
  ];
  const tasks: Entry[] = [];
  const updates: Entry[] = [];
  const recent: Entry[] = [];
  for (const d of rows) {
    const href = "/transactions#" + d.id;
    const detail = [d.outgoing ? "요청" : "공급", d.partner, d.name, d.qty+"개"].join(" · ");
    const status = { waiting:"승인 대기", approved:"승인", rejected:"거절", cancelled:"취소", done:"완료" }[d.status];
    if (recent.length < 5) recent.push([href, status, detail]);
    if (!d.outgoing && d.status === "waiting") tasks.push([href,"받은 요청 검토",detail]);
    if (d.outgoing && d.status === "approved" && d.kind === "buy")
      tasks.push([href,"입고 대기 · 인수 확인",detail]);
    if (d.status === "approved" && d.kind === "rent")
      tasks.push([href,(d.outgoing ? "반납 예정 " : "반납 확인 ") + d.ends,detail]);
    if (d.outgoing && ["approved","rejected"].includes(d.status)) updates.push([href,status,detail]);
  }
  for (const n of own) {
    const waiting = n.proposals?.filter(f => f.status === "waiting" && f.delivery >= today);
    if (waiting?.length) tasks.push(["/requests#"+n.id,"공급 제안 검토 · "+waiting.length+"건",n.title]);
  }
  for (const n of needs) {
    if (!n.mine && n.proposals?.some(f => f.status === "accepted"))
      updates.push(["/requests#"+n.id,"제안 채택",n.title]);
  }
  return <>
    <small>{company.data.name} · {today}</small>
    <h1>기업 대시보드</h1>
    <p>진행 중인 거래 중 보낸 요청 {active.filter(d => d.outgoing).length}건 · 공급 요청 {active.filter(d => !d.outgoing).length}건</p>
    <p>보관 포함 보유 {allStocks.reduce((n,s)=>n+s.owned,0)}개 · 거래 활성 {stocks.filter(s=>s.qty>0 && (s.buy || s.rent)).length}종 · 보관 {allStocks.length-stocks.length}종</p>
    <p>구매 입고 대기 {active.filter(d => d.outgoing && d.kind === "buy" && d.status === "approved").reduce((n,d)=>n+d.qty,0)}개</p>
    <div className="actions my-5">
      <Link className="blueBtn" href="/search">부품 검색</Link>
      {manage && <>
        <Link className="outlineBtn" href="/inventory/new">재고 등록</Link>
        <Link className="outlineBtn" href="/requests?compose=1">긴급 조달 요청</Link>
      </>}
    </div>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {metrics.map(([label,value,href]) => (
        <Link key={label} href={href} className="rounded-xl border border-border bg-white p-4 hover:border-primary">
          <small>{label}</small>
          <div className="mt-2 text-3xl font-bold tabular-nums text-primary">{value.toLocaleString("ko-KR")}</div>
        </Link>
      ))}
    </div>
    {!manage && <p>거래 처리는 기업 소유자와 관리자가 할 수 있습니다.</p>}
    <div className="grid items-start md:grid-cols-2 md:gap-x-5">
      <Activity title="우선 처리" items={tasks} />
      <Activity title="품번 일치 요청" items={matches.map(n => ["/requests#"+n.id,n.title,[n.code,n.qty+"개",n.region,n.deadline+" 마감"].join(" · ")])} />
      <Activity title="최근 거래" items={recent} />
      <Activity title="요청 결과" items={updates} />
    </div>
  </>;
}
