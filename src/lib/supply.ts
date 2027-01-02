import type { Need, Stock } from "./market";

export function supplyOptions(need: Need, stocks: Stock[]) {
  // The RPC exposes only this supplier's offers on other companies' requests.
  return stocks
    .filter(
      (s) =>
        !s.archived && s.qty > 0 && s[need.kind] &&
        !need.proposals?.some((f) => f.part_id ? f.part_id===s.part_id : f.code === s.code && f.maker === s.maker),
    )
    .map((s) => ({
      ...s,
      exact: !!need.part_id && need.part_id === s.part_id,
      sameMaker: !!need.maker?.trim() && s.maker.trim() === need.maker.trim(),
      matches: !!s.code.trim() && s.code.trim().toLowerCase() === need.code.trim().toLowerCase(),
      price: need.kind === "buy" ? s.sale : s.rental,
    }))
    .sort((a, b) => Number(b.exact)-Number(a.exact) || Number(b.matches) - Number(a.matches) || Number(b.sameMaker)-Number(a.sameMaker));
}

export function matchingNeeds(rows: Need[], stocks: Stock[]) {
  return rows.filter(n => !n.mine && !n.closed && n.days >= 0 &&
    supplyOptions(n, stocks).some(s => s.matches));
}

export function comparison(n: Need, today: string) {
  const valid = n.proposals?.filter(f => f.status === "waiting" && f.delivery >= today) ?? [];
  const lowest = Math.min(...valid.map(f => f.price));
  const earliest = valid.map(f => f.delivery).sort()[0];
  return (offer: NonNullable<Need["proposals"]>[number]) =>
    valid.length < 2 || !valid.includes(offer) ? [] : [
      ...(offer.price === lowest ? ["최저 단가"] : []),
      ...(offer.delivery === earliest ? ["가장 빠른 공급일"] : []),
    ];
}
