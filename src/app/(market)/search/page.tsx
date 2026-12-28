import Link from "next/link";
import { market, type Listing } from "@/lib/market";
import { won } from "@/lib/pricing";
export default async function Search({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const get = (key: string) =>
    typeof params[key] === "string" ? params[key].trim().slice(0, 150) : "";
  const filters = {
    q: get("q"),
    category: get("category"),
    region: get("region"),
    kind: get("kind"),
  };
  const { rows, manage } = await market<Listing>("search", filters);
  return (
    <>
      <h1>부품 검색</h1>
      <p>다른 기업의 가용 수량과 구매·대여 단가를 비교하세요.</p>
      <form aria-label="부품 검색 필터" className="panel filters" action="/search">
        <label>
          부품 검색
          <input
            name="q"
            defaultValue={filters.q}
            placeholder="부품명, 품번 또는 제조사"
          />
        </label>
        <label>
          카테고리
          <input
            name="category"
            defaultValue={filters.category}
            placeholder="예) 베어링"
          />
        </label>
        <label>
          공급 지역
          <input
            name="region"
            defaultValue={filters.region}
            placeholder="예) 경기"
          />
        </label>
        <label>
          거래 방식
          <select name="kind" defaultValue={filters.kind}>
            <option value="">전체</option>
            <option value="buy">구매</option>
            <option value="rent">대여</option>
          </select>
        </label>
        <button className="blueBtn">검색</button>
      </form>
      <div className="bar">
        <h2>
          공급 재고 {rows.length}건 {rows.length === 100 ? "(상위 100건)" : ""}
        </h2>
        <div className="actions">
          {manage && rows.length > 0 && (
            <Link
              href={{
                pathname: "/requests",
                query: { ...filters, compose: "1" },
              }}
            >
              긴급 요청 작성
            </Link>
          )}
          <Link href="/search">조건 초기화</Link>
        </div>
      </div>
      {!rows.length && (
        <div className="panel">
          일치하는 재고가 없습니다.{" "}
          {manage ? (
            <Link
              href={{
                pathname: "/requests",
                query: { ...filters, compose: "1" },
              }}
            >
              긴급 조달 요청하기 →
            </Link>
          ) : (
            "기업 관리자에게 요청 등록을 문의하세요."
          )}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {rows.map((i) => (
          <Link className="panel result" key={i.id} href={"/search/" + i.id}>
            <div className="bar">
              <small>
                {i.category} · {i.part_number}
              </small>
              <span className="pill">{i.qty}개 가능</span>
            </div>
            <h2>{i.name}</h2>
            <p>제조사 {i.manufacturer}</p>
            <p>
              공급사 {i.supplier} · {i.region}
            </p>
            <div className="bar border-t border-border pt-4 mt-4">
              <strong>
                {i.sale !== null ? "구매 " + won(i.sale) : "구매 불가"}
              </strong>
              <strong>
                {i.rent !== null ? "대여 " + won(i.rent) + "/일" : "대여 불가"}
              </strong>
              <b>상세 →</b>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
