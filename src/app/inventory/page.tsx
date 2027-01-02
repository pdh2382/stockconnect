import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Package,
  Boxes,
  ArrowLeftRight,
  Plus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import InventoryActions from "@/components/InventoryActions";

function searchable(value: string) {
  return value.normalize("NFKC").toLowerCase();
}

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; q?: string | string[] }>;
}) {
  const supabase = await createClient();

  // 1. 사용자 인증 확인
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 2. 기업 소속 및 권한 확인
  const { data: membership, error: membershipError } =
    await supabase
      .from("company_members")
      .select("company_id, role")
      .eq("user_id", user.id)
      .maybeSingle();

  if (membershipError) {
    console.error(membershipError);

    return (
      <section className="mx-auto max-w-6xl px-6 py-16">
        <p className="text-danger">
          기업 소속 정보를 불러오지 못했습니다.
        </p>
      </section>
    );
  }

  if (!membership) {
    redirect("/onboarding");
  }

  const canManage = ["owner", "admin"].includes(
    membership.role
  );

  // 3. 자사 재고 및 부품 정보 조회
  const { data: inventories, error: inventoryError } =
    await supabase
      .from("inventories")
      .select(`
        id, part_id, revision, archived_at,
        quantity,
        available_quantity,
        is_for_sale,
        is_for_rent,
        sale_price,
        rental_price,
        created_at,
        parts (
          id,
          name,
          part_number,
          manufacturer,
          category
        )
      `)
      .is("deleted_at", null)
      .eq("company_id", membership.company_id)
      .order("created_at", { ascending: false });

  if (inventoryError) {
    console.warn(
      "[inventory] Supabase query failed:",
      inventoryError.code,
      inventoryError.message
    );

    return (
      <section className="mx-auto max-w-6xl px-6 py-16">
        <p className="text-danger">
          {inventoryError.code==="42703"?"연결된 DB에 재고 업데이트가 필요합니다. 013~016 적용 여부를 확인하세요.":"재고 정보를 불러오지 못했습니다."}
        </p>
      </section>
    );
  }

  const { q, view } = await searchParams;
  const archived = view === "archived";
  const items = (inventories ?? []).filter(i=>!!i.archived_at===archived);
  const {data:states} = canManage ? await supabase.rpc("inventory_status",{}) : {data:null};
  const query = typeof q === "string" ? q.trim().slice(0, 120) : "";
  const queryKey = searchable(query);
  const rows = query ? items.filter((item) => {
    const part = Array.isArray(item.parts) ? item.parts[0] : item.parts;
    return part && [part.name, part.part_number, part.manufacturer].some((value) =>
      typeof value === "string" && searchable(value).includes(queryKey)
    );
  }) : items;

  // 4. 재고 현황 집계
  const totalParts = items.length;

  const totalQuantity = items.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const availableParts = items.filter(
    (item) =>
      item.available_quantity > 0 &&
      (item.is_for_sale || item.is_for_rent)
  ).length;

  const stats = [
    {
      label: "등록 부품",
      value: `${totalParts}종`,
      icon: Package,
    },
    {
      label: "전체 보유 수량",
      value: `${totalQuantity}개`,
      icon: Boxes,
    },
    {
      label: "거래 가능 부품",
      value: `${availableParts}종`,
      icon: ArrowLeftRight,
    },
  ];

  // 5. 화면 렌더링
  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">

      {/* 페이지 제목 */}
      <div className="mb-8 flex flex-wrap items-center
                      justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">
            재고 관리
          </h1>

          <p className="mt-2 text-muted">
            거래 가능 수량이 있는 판매·대여 부품만 타사 검색에 표시됩니다.
          </p>
        </div>

        {canManage && (
          <Link
            href="/inventory/new"
            className="flex items-center gap-2 rounded-lg
                       bg-primary px-5 py-3 font-medium
                       text-white hover:bg-primary-hover"
          >
            <Plus size={20} />
            부품 등록
          </Link>
        )}
      </div>

      {/* 재고 현황 카드 */}
      <div className="mb-8 grid gap-4 md:grid-cols-3">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-border
                       bg-surface p-6"
          >
            <div className="mb-4 flex items-center
                            justify-between">
              <p className="text-sm text-muted">
                {stat.label}
              </p>

              <stat.icon
                size={22}
                className="text-primary"
              />
            </div>

            <p className="text-3xl font-bold">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      <nav className="mb-4 flex gap-5 font-bold text-primary" aria-label="재고 상태">
        <Link href="/inventory" aria-current={!archived?"page":undefined} className={!archived?"underline":""}>관리 중</Link>
        <Link href="/inventory?view=archived" aria-current={archived?"page":undefined} className={archived?"underline":""}>보관됨</Link>
      </nav>
      {/* 재고 목록 */}
      <div className="overflow-hidden rounded-xl
                      border border-border bg-surface">

        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border p-6">
          <div>
            <h2 className="text-lg font-bold">{archived?"보관된 부품":"보유 부품 목록"}</h2>
            {query && <p className="mt-1 text-sm text-muted">{rows.length}종 검색됨</p>}
          </div>
          {items.length > 0 && (
            <form action="/inventory" className="flex flex-wrap items-center gap-2" role="search">
              {archived && <input type="hidden" name="view" value="archived" />}
              <input
                name="q"
                type="search"
                aria-label="자사 보유 부품 찾기"
                placeholder="부품명·번호·제조사"
                key={query}
                defaultValue={query}
                maxLength={120}
                className="min-w-0 rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-blue-100"
              />
              <button type="submit" className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-background">검색</button>
              {query && <Link href={archived?"/inventory?view=archived":"/inventory"} className="px-2 text-sm text-primary hover:underline">초기화</Link>}
            </form>
          )}
        </div>

        {items.length === 0 ? (

          /* 등록된 재고가 없는 경우 */
          <div className="flex flex-col items-center
                          px-6 py-20 text-center">

            <Package
              size={48}
              className="mb-4 text-muted"
            />

            <h3 className="text-lg font-semibold">
              등록된 부품이 없습니다.
            </h3>

            <p className="mt-2 text-sm text-muted">
              {archived?"보관한 재고가 여기에 표시됩니다.":"보유하고 있는 예비부품을 등록해 보세요."}
            </p>

            {canManage && !archived && (
              <Link
                href="/inventory/new"
                className="mt-6 rounded-lg bg-primary
                           px-5 py-3 text-sm font-medium
                           text-white hover:bg-primary-hover"
              >
                첫 부품 등록하기
              </Link>
            )}
          </div>

        ) : rows.length === 0 ? (
          <p className="px-6 py-16 text-center text-sm text-muted">검색 조건과 일치하는 보유 부품이 없습니다.</p>
        ) : (

          /* 검색 결과 또는 전체 재고 */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm tabular-nums">

              <thead className="border-b border-border
                                bg-background text-muted">
                <tr>
                  <th className="px-6 py-4">부품 정보</th>
                  <th className="px-6 py-4">전체 수량</th>
                  <th className="px-6 py-4">거래 가능</th>
                  <th className="px-6 py-4">판매 가격</th>
                  <th className="px-6 py-4">일일 대여료</th>
                  {canManage && (
                  <th className="px-6 py-4">관리</th>
                  )}
                </tr>
              </thead>

              <tbody>
                {rows.map((item) => {
                  const part = Array.isArray(item.parts)
                    ? item.parts[0]
                    : item.parts;

                  return (
                    <tr
                      key={item.id}
                      className="border-b border-border
                                 last:border-0
                                 hover:bg-background"
                    >
                      <td className="px-6 py-4">
                        <p className="font-semibold">
                          {part?.name ?? "알 수 없는 부품"}
                        </p>

                        <p className="mt-1 text-xs text-muted">
                          {part?.manufacturer}
                          {" · "}
                          {part?.part_number}
                        </p>

                        <p className="mt-1 text-xs text-muted">
                          {part?.category}
                        </p>
                      </td>

                      <td className="px-6 py-4">
                        {item.quantity}개
                      </td>

                      <td className="px-6 py-4
                                     font-medium text-primary">
                        {item.available_quantity}개
                      </td>

                      <td className="px-6 py-4">
                        {item.is_for_sale &&
                        item.sale_price !== null
                          ? `${item.sale_price.toLocaleString("ko-KR")}원`
                          : "-"}
                      </td>

                      <td className="px-6 py-4">
                        {item.is_for_rent &&
                        item.rental_price !== null
                          ? `${item.rental_price.toLocaleString("ko-KR")}원`
                          : "-"}
                      </td>

                      {/* 재고 관리 버튼 */}
                      {canManage && (
                        <td className="px-6 py-4">
                          <InventoryActions
                            inventoryId={item.id} partId={item.part_id} revision={item.revision} archived={archived}
                            quantity={item.quantity} flags={states?.[item.id]}
                            summary={[
                              part?.name, part?.part_number, part?.manufacturer,
                              "전체 " + item.quantity + "개 · 거래 가능 " + item.available_quantity + "개",
                              item.is_for_sale && "판매 " + item.sale_price?.toLocaleString("ko-KR") + "원",
                              item.is_for_rent && "일일 대여 " + item.rental_price?.toLocaleString("ko-KR") + "원",
                            ].filter(Boolean).join("\n")}
                          />
                        </td>
                      )}

                      </tr>
                  );
                })}
              </tbody>

            </table>
          </div>
        )}
      </div>
    </section>
  );
}