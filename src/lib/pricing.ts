export function won(n: number | bigint) {
  return n.toLocaleString("ko-KR") + "원";
}
export function total(price: number, q: number, a?: string, b?: string) {
  const days =
    a && b ? Math.max(0, 1 + (Date.parse(b) - Date.parse(a)) / 86400000) : 1;
  return won(
    BigInt(price) *
      BigInt(Number.isSafeInteger(q) ? q : 0) *
      BigInt(Number.isSafeInteger(days) ? days : 0),
  );
}
