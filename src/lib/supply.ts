import type { Need, Stock } from "./market";

export function supplyOptions(need: Need, stocks: Stock[]) {
  // The RPC exposes only this supplier's offers on other companies' requests.
  return stocks
    .filter(
      (s) =>
        s[need.kind] &&
        !need.proposals?.some((f) => f.code === s.code && f.maker === s.maker),
    )
    .map((s) => ({
      ...s,
      matches: s.code.trim().toLowerCase() === need.code.trim().toLowerCase(),
      price: need.kind === "buy" ? s.sale : s.rental,
    }))
    .sort((a, b) => Number(b.matches) - Number(a.matches));
}
