import { describeSpecs } from "@/lib/specs";
import { market, type Need, inventoryRows } from "@/lib/market";
import { total, won } from "@/lib/pricing";
import { Proposal, RequestForm, Submit } from "@/components/MarketForms";
import { supplyOptions, matchingNeeds, comparison } from "@/lib/supply";
import Link from "next/link";
function proposalSummary(f: NonNullable<Need["proposals"]>[number]) {
  return [
    f.supplier, [f.name, f.code, f.maker].join(" · "),
    f.qty + "개 · 단가 " + won(f.price),
    f.delivery + (f.ends ? " ~ " + f.ends : ""),
    "총액 " + total(f.price, f.qty, f.delivery, f.ends),
  ].join("\n");
}

export default async function Requests({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const get = (key: string) =>
    typeof params[key] === "string" ? params[key].trim().slice(0, 150) : "";
  const tab = get("mine") === "1" ? "mine" : get("view");
  const { db, rows, manage, today } = await market<Need>(
    "requests",
    {},
    get("compose") === "1"
      ? "?compose=1"
      : tab === "match"
        ? "?view=match"
        : "",
  );
  const stocks = await inventoryRows(db);
  const candidates = matchingNeeds(rows, stocks);
  const own = rows.filter((n) => n.mine);
  const list = tab === "match" ? candidates : tab === "mine" ? own : rows;

  return (
    <>
      <h1>긴급 조달</h1>
      <p>
        필요한 부품과 기한을 알리고, 공급사가 제시한 납기와 총액을 비교하세요.
      </p>
      {manage && (
        <details
          className="panel compose"
          open={get("compose") === "1"}
          key={JSON.stringify(params)}
        >
          <summary>＋ 긴급 조달 요청 작성</summary>
          <RequestForm
            today={today}
            q={get("q")}
            region={get("region")}
            kind={get("kind")}
          />
        </details>
      )}
      <nav aria-label="조달 요청 필터" className="actions my-4">
        {[
          ["", "전체", rows.length],
          ["mine", "내 기업", own.length],
          ["match", "품번 일치", candidates.length],
        ].map(([key, label, count]) => (
          <Link
            key={key}
            href={key ? "/requests?view=" + key : "/requests"}
            aria-current={tab === key ? "page" : undefined}
            className={tab === key ? "blueBtn" : "outlineBtn"}
          >
            {label} {count}
          </Link>
        ))}
      </nav>
      {tab === "match" && (
        <p>
          마감 전 타사 요청 중 품번과 거래 방식이 맞는 미제안 재고만 비교합니다.
          제조사와 규격은 직접 확인하세요.
        </p>
      )}
      {!manage && (
        <p>요청과 제안은 기업 소유자 또는 관리자가 등록할 수 있습니다.</p>
      )}
      {!list.length && (
        <p className="panel">
          조건에 맞는 요청이 없습니다. <Link href="/requests">전체 보기</Link>
        </p>
      )}
      {list.map((n) => {
        const options = n.mine ? [] : supplyOptions(n, stocks);
        const highlights = comparison(n, today);
        const open = !n.closed && n.days >= 0;
        return (
          <article id={n.id} key={n.id} className="panel">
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
            {open && !n.mine && (
              <div className="my-3 rounded-xl bg-slate-50 p-4">
                <b>{!manage ? "관리자만 제안 가능" : options.length ? "공급 제안 가능" : "제안 가능한 재고 없음"}</b>
                {options.filter(s => s.matches).map(s => (
                  <p key={s.id}>
                    {s.exact ? "공통 부품 일치" : "품번 후보 · 규격 확인 필요"} · {s.maker} · 제조사 {s.sameMaker ? "일치" : "확인 필요"} ·
                    가용 {s.qty}개 · {s.qty >= n.qty ? "수량 충족" : (n.qty-s.qty)+"개 부족"}
                  </p>
                ))}
                {options.some(s => !s.matches) && <p>다른 품번은 대체 제안만 가능합니다. 호환성을 직접 확인하세요.</p>}
              </div>
            )}
            <strong>
              {n.kind === "buy" ? "구매" : "대여"} · {n.part} {n.qty}개
            </strong>
            <p>
              {n.maker} · {n.code}
            </p>
            <p>요청 규격 · {describeSpecs(n.catalog_specs ?? null) || n.requested_specs || "별도 규격 없음"}</p>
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
                  {f.name} · {f.maker} · {f.code} · {n.part_id && n.part_id===f.part_id ? "공통 부품 일치" : "규격 및 호환성 확인 필요"}
                </p>
                <p>
                  공급 {f.delivery} {f.ends && "~ " + f.ends} · 개당{" "}
                  {won(f.price)}
                  {f.ends ? "/일" : ""} · 총{" "}
                  {total(f.price, f.qty, f.delivery, f.ends)}
                </p>
                <p>{f.note}</p>
                <div className="actions">
                  <span className="pill">{n.kind === "buy" ? "구매" : "대여"} · {f.qty >= n.qty ? "수량 충족" : "부분 공급"}</span>
                  {n.mine && open && highlights(f).map(label => <span key={label} className="pill accepted">{label}</span>)}
                </div>
                {open && f.status === "waiting" && f.delivery < today && (
                  <p>공급 가능일이 지나 수락할 수 없습니다.</p>
                )}
                {open && n.mine && manage && f.status === "waiting" && (
                  <>
                    <p>
                      {f.qty < n.qty && (
                        <strong className="text-red-700">
                          요청보다 {n.qty - f.qty}개 부족합니다. 잔량은 자동 조달되지 않습니다.{" "}
                        </strong>
                      )}
                      수락하면 {f.qty}개로 거래가 승인되고 요청이 마감됩니다.
                      다른 제안은 자동 거절됩니다.
                    </p>
                    <div className="actions mt-3">
                      {f.delivery >= today && (
                        <Submit
                          action="accept"
                          confirmation={
                            "거래를 승인하고 요청을 마감합니다. 다른 제안은 자동 거절됩니다." +
                            (n.qty > f.qty
                              ? " 부족한 " +
                                (n.qty - f.qty) +
                                "개는 별도 요청해야 합니다."
                              : "")
                          }
                          summary={proposalSummary(f)}
                          fields={{ id: n.id, offer: f.id }}
                          label="수락"
                        />
                      )}
                      <Submit
                        action="decline"
                        confirmation="이 공급 제안을 거절합니다."
                        summary={proposalSummary(f)}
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
            {open && !n.mine && manage && options.length > 0 && (
              <details className="mt-4">
                <summary>공급 제안하기</summary>
                <Proposal
                  key={options.map((o) => o.id).join()}
                  today={today}
                  need={n}
                  options={options}
                />
              </details>
            )}
          </article>
        );
      })}
    </>
  );
}
