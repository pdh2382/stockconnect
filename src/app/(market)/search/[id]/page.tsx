import Link from "next/link";
import { market, type Listing } from "@/lib/market";
import { Order } from "@/components/MarketForms";
import { won } from "@/lib/pricing";
export default async function Detail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const {
    rows: [i],
    manage,
  } = await market<Listing>("search", { id });
  if (!i)
    return (
      <Link href="/search">
        현재 거래할 수 없는 재고입니다. 검색으로 돌아가기
      </Link>
    );
  return (
    <>
      <Link href="/search">← 부품 검색</Link>
      <div className="grid gap-5 mt-6 lg:grid-cols-2">
        <div className="panel self-start">
          <small>
            {i.category} · {i.part_number}
          </small>
          <h1>{i.name}</h1>
          <p>제조사 {i.manufacturer}</p>
          <h2>
            {i.supplier} · {i.region}
          </h2>
          <p>거래 가능 수량 {i.qty}개</p>
          <div className="bar mt-5">
            <strong>판매 {i.sale !== null ? won(i.sale) : "불가"}</strong>
            <strong>일일 대여 {i.rent !== null ? won(i.rent) : "불가"}</strong>
          </div>
        </div>
        <section className="panel">
          <h2>거래 요청</h2>
          {manage ? (
            <Order item={i} />
          ) : (
            <p>소유자와 관리자만 요청할 수 있습니다.</p>
          )}
        </section>
      </div>
    </>
  );
}
