import { market, type Need, type Stock } from "@/lib/market";
import { total, won } from "@/lib/pricing";
import { Proposal, RequestForm, Submit } from "@/components/MarketForms";
import Link from "next/link";
export default async function Requests({
  searchParams,
}: {
  searchParams: Promise<{ mine?: string }>;
}) {
  const { db, rows, manage } = await market<Need>("requests");
  const mine = (await searchParams).mine === "1";
  const list = rows.filter((n) => !mine || n.mine);
  const { data, error } = await db
    .from("inventories")
    .select(
      "id,available_quantity,is_for_sale,is_for_rent,parts(name,part_number,manufacturer)",
    )
    .gt("available_quantity", 0);
  if (error) throw Error("재고 조회 실패");
  const stocks: Stock[] = (data ?? []).map((s) => {
    const p = Array.isArray(s.parts) ? s.parts[0] : s.parts;
    return {
      id: s.id,
      label: [p?.name, p?.part_number, p?.manufacturer].join(" · "),
      qty: s.available_quantity,
      buy: s.is_for_sale,
      rent: s.is_for_rent,
    };
  });
  return (
    <>
      <h1>긴급 조달</h1>
      <p>설비 복구에 필요한 부품과 기한을 등록하고 공급 조건을 비교하세요.</p>
      {manage && (
        <details className="panel">
          <summary>＋ 긴급 조달 요청 작성</summary>
          <RequestForm />
        </details>
      )}
      <div className="bar">
        <h2>
          {mine ? "우리 기업 요청" : "전체 요청"} {list.length}건
        </h2>
        <Link href={mine ? "/requests" : "/requests?mine=1"}>
          {mine ? "전체 보기" : "우리 기업 요청만 보기"}
        </Link>
      </div>
      {!list.length && <p className="panel">등록된 요청이 없습니다.</p>}
      {list.map((n) => {
        const open = !n.closed && n.days >= 0;
        return (
          <article key={n.id} className="panel">
            <div className="bar">
              <small>
                {n.mine ? "우리 기업" : n.company} · {n.region} · {n.deadline}
                까지
              </small>
              <span
                className={
                  "pill " + (!open ? "cancelled" : n.days <= 2 ? "urgent" : "")
                }
              >
                {n.closed
                  ? "거래 연결 완료"
                  : n.days < 0
                    ? "기한 종료"
                    : n.days === 0
                      ? "오늘 마감"
                      : n.days + "일 남음"}
              </span>
            </div>
            <h2>{n.title}</h2>
            <strong>
              {n.kind === "buy" ? "구매" : "대여"} · {n.part} {n.qty}개
            </strong>
            <p>
              {n.maker} · {n.code}
            </p>
            <p>{n.note}</p>
            {n.mine && (
              <h3 className="font-bold mt-4">
                접수된 제안 {n.proposals?.length ?? 0}건
              </h3>
            )}
            {n.proposals?.map((f) => (
              <section key={f.id} className="mt-3 bg-slate-50 rounded-lg p-4">
                <div className="bar">
                  <strong>
                    {f.supplier} · {f.qty}개
                  </strong>
                  <span className={"pill " + f.status}>
                    {
                      {
                        waiting: open ? "검토 중" : "마감",
                        accepted: "수락",
                        rejected: "거절",
                      }[f.status]
                    }
                  </span>
                </div>
                <p>
                  {f.name} · {f.maker} · {f.code}
                </p>
                <p>
                  공급 {f.delivery} {f.ends && "~ " + f.ends} · 개당{" "}
                  {won(f.price)}
                  {f.ends ? "/일" : ""} · 총{" "}
                  {total(f.price, f.qty, f.delivery, f.ends)}
                </p>
                <p>{f.note}</p>
                {open && n.mine && manage && f.status === "waiting" && (
                  <>
                    <p>
                      수락하면 이 수량으로 거래가 승인되고 나머지 제안은
                      거절됩니다.
                    </p>
                    <div className="actions mt-3">
                      <Submit
                        action="accept"
                        fields={{ id: n.id, offer: f.id }}
                        label="수락"
                      />
                      <Submit
                        action="decline"
                        fields={{ id: n.id, offer: f.id }}
                        label="거절"
                        secondary
                      />
                    </div>
                  </>
                )}
                {f.status === "accepted" && (
                  <Link href="/transactions">거래 보기 →</Link>
                )}
              </section>
            ))}
            {open && !n.mine && manage && (
              <details className="mt-4">
                <summary>공급 제안하기</summary>
                <Proposal need={n} stocks={stocks} />
              </details>
            )}
          </article>
        );
      })}
    </>
  );
}
