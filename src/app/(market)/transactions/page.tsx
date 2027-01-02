import { market, type Deal } from "@/lib/market";
import { won, total } from "@/lib/pricing";
import { Submit } from "@/components/MarketForms";
import Link from "next/link";
function dealSummary(d: Deal) {
  return [
    d.partner, d.name + " · " + d.part_number,
    (d.kind === "rent" ? "대여 " : "구매 ") + d.qty + "개 · 단가 " + won(d.price),
    d.kind === "rent" && d.starts + " ~ " + d.ends,
    "총액 " + total(d.price, d.qty, d.starts, d.ends),
  ].filter(Boolean).join("\n");
}

export default async function Transactions({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; part?: string }>;
}) {
  const { rows } = await market<Deal>("transactions");
  const { tab, part } = await searchParams;
  const visible = rows.filter(d=>!part || d.part_id===part).filter((d) =>
    tab === "sent" ? d.outgoing : tab === "received" ? !d.outgoing : true,
  );
  return (
    <>
      <h1>거래 관리</h1>
      <p>
        구매는 구매사가 인수할 때 입고됩니다. 대여 부품을 돌려받으면 반납을 확인하세요.
      </p>
      {part && <p>선택한 부품의 거래 이력 · <Link href="/transactions">필터 해제</Link></p>}
      <div className="actions my-6">
        {[
          ["", "전체"],
          ["sent", "보낸 요청"],
          ["received", "받은 요청"],
        ].map(([key, label]) => (
          <Link
            key={key}
            href={"/transactions?tab=" + key + (part ? "&part="+encodeURIComponent(part) : "")}
            className={(tab || "") === key ? "blueBtn" : "outlineBtn"}
          >
            {label}
          </Link>
        ))}
      </div>
      {!visible.length && (
        <div className="panel">
          거래 내역이 없습니다. <Link href="/search">부품 검색 →</Link>
        </div>
      )}
      {visible.map((d) => (
        <article id={d.id} key={d.id} className="panel">
          <div className="bar">
            <small>
              {d.outgoing ? "보낸 요청" : "받은 요청"} · {d.partner} ·{" "}
              {d.created.slice(0, 10)} {d.need ? "· 긴급 조달" : ""}
            </small>
            <span className={"pill " + d.status}>
              {
                {
                  waiting: "요청 대기",
                  approved: d.kind === "rent" ? "대여 승인" : d.outgoing ? "입고 대기" : "인수 대기",
                  done: d.kind === "rent" ? "반납 완료" : "완료",
                  cancelled: "취소",
                  rejected: "거절",
                }[d.status]
              }
            </span>
          </div>
          <h2>
            {d.name} · {d.part_number}
          </h2>
          <p>
            {d.kind === "buy" ? "구매" : "대여 " + d.starts + " ~ " + d.ends} ·{" "}
            {d.qty}개 × {won(d.price)}
            {d.kind === "rent" ? "/일" : ""}
          </p>
          <p>{d.note}</p>
          {d.status === "waiting" && (
            <p>
              {d.outgoing
                ? "공급사의 승인을 기다리고 있습니다. 승인 전까지 취소할 수 있습니다."
                : "재고와 인도 일정을 확인한 뒤 승인하거나 거절하세요."}
            </p>
          )}
          {d.status === "approved" && (
            <p>
              {d.outgoing
                ? d.kind === "buy" ? "물품을 받은 뒤 인수 확인을 눌러 자사 재고에 입고하세요." : "반납 예정일 " + d.ends + " · 공급사와 반납 일정을 확인하세요."
                : d.kind === "rent"
                  ? "부품을 돌려받은 뒤 반납을 확인하세요."
                  : "인도 후 구매 기업이 인수하면 거래가 완료됩니다."}
            </p>
          )}
          {d.received_at && <p>입고 완료 · {new Date(d.received_at).toLocaleString("ko-KR", {timeZone:"Asia/Seoul"})} · {d.qty}개</p>}
          <div className="bar mt-4">
            <strong>총액 {total(d.price, d.qty, d.starts, d.ends)}</strong>
            {d.can_manage && (
              <div className="actions">
                {d.status === "waiting" &&
                  (d.outgoing ? (
                    <Submit
                      action="cancel"
                      confirmation="보낸 거래 요청을 철회합니다."
                      summary={dealSummary(d)}
                      fields={{ id: d.id }}
                      label="요청 취소"
                      secondary
                    />
                  ) : (
                    <>
                      <Submit
                        action="reject"
                        confirmation="받은 거래 요청을 거절합니다."
                        summary={dealSummary(d)}
                        fields={{ id: d.id }}
                        label="거절"
                        secondary
                      />
                      <Submit
                        action="approve"
                        confirmation={d.kind === "buy" ? "승인하면 전체 수량과 거래 가능 수량이 줄어듭니다." : "승인하면 거래 가능 수량이 줄어듭니다."}
                        summary={dealSummary(d)}
                        fields={{ id: d.id }}
                        label="승인"
                      />
                    </>
                  ))}
                {d.status === "approved" && (d.kind === "rent" ? !d.outgoing : d.outgoing) && (
                  <Submit
                    action={d.kind === "rent" ? "finish" : "receive"}
                    confirmation={d.kind === "rent" ? "반납된 부품을 확인하세요. 거래 가능 수량이 복구됩니다." : "실제 인수한 수량을 확인하세요. 자사 보유 수량에 합산하며 거래 가능 수량과 가격은 그대로 유지됩니다."}
                    summary={dealSummary(d)}
                    fields={{ id: d.id }}
                    label={d.kind === "rent" ? "반납 확인" : "인수 확인"}
                  />
                )}
              </div>
            )}
          </div>
        </article>
      ))}
    </>
  );
}
