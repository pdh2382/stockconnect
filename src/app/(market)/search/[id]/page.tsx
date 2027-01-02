import { displayValue } from "@/lib/specs";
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
    db,
    today,
    rows: [i],
    manage,
  } = await market<Listing>("search", { id });
  if (!i)
    return (
      <Link href="/search">
        현재 거래할 수 없는 재고입니다. 검색으로 돌아가기
      </Link>
    );
  const { data: part, error } = await db
    .from("parts")
    .select("description,specifications")
    .eq("manufacturer", i.manufacturer)
    .eq("part_number", i.part_number)
    .maybeSingle();
  const specs = Object.entries(part?.specifications ?? {});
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
          {part?.description && <p>{part.description}</p>}
          {specs.length ? (
            <dl className="mt-4 rounded-lg bg-slate-50 p-4 text-sm">
              {specs.map(([k, v]) => (
                <div key={k} className="grid grid-cols-3 gap-2 py-1">
                  <dt className="font-semibold">{k==="입력 원문"?"변환 전 원문":k}</dt>
                  <dd className="col-span-2">
                    {displayValue(v)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p>
              {error
                ? "규격을 불러오지 못했습니다."
                : "등록된 세부 규격이 없습니다."}{" "}
              요청 전 호환 여부를 확인하세요.
            </p>
          )}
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
            <Order today={today} item={i} />
          ) : (
            <p>소유자와 관리자만 요청할 수 있습니다.</p>
          )}
        </section>
      </div>
    </>
  );
}
