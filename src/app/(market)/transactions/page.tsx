import { market, type Deal } from "@/lib/market";
import { won, total } from "@/lib/pricing";
import { Submit } from "@/components/MarketForms";
import Link from "next/link";
export default async function Transactions({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { rows } = await market<Deal>("transactions");
  const { tab } = await searchParams;
  const visible = rows.filter((d) =>
    tab === "sent" ? d.outgoing : tab === "received" ? !d.outgoing : true,
  );
  return (
    <>
      <h1>거래 관리</h1>
      <p>
        승인 시 재고가 변경됩니다. 대여 부품을 돌려받으면 반납을 확인하세요.
      </p>
      <div className="actions my-6">
        {[
          ["", "전체"],
          ["sent", "보낸 요청"],
          ["received", "받은 요청"],
        ].map(([key, label]) => (
          <Link
            key={key}
            href={"/transactions?tab=" + key}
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
                  approved: d.kind === "rent" ? "대여 승인" : "승인",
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
                ? "공급사와 인도 일정을 확인하세요."
                : d.kind === "rent"
                  ? "부품을 돌려받은 뒤 반납을 확인하세요."
                  : "인도 후 거래 완료를 눌러 주세요."}
            </p>
          )}
          <div className="bar mt-4">
            <strong>총액 {total(d.price, d.qty, d.starts, d.ends)}</strong>
            {d.can_manage && (
              <div className="actions">
                {d.status === "waiting" &&
                  (d.outgoing ? (
                    <Submit
                      action="cancel"
                      fields={{ id: d.id }}
                      label="요청 취소"
                      secondary
                    />
                  ) : (
                    <>
                      <Submit
                        action="reject"
                        fields={{ id: d.id }}
                        label="거절"
                        secondary
                      />
                      <Submit
                        action="approve"
                        fields={{ id: d.id }}
                        label="승인"
                      />
                    </>
                  ))}
                {!d.outgoing && d.status === "approved" && (
                  <Submit
                    action="finish"
                    fields={{ id: d.id }}
                    label={d.kind === "rent" ? "반납 확인" : "거래 완료"}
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
