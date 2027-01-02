export type SpecRow = [string, unknown];

export function displayValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(displayValue).join(", ");
  if (value && typeof value === "object") return describeSpecs(value);
  return String(value ?? "");
}

export function describeSpecs(spec: object | null) {
  return Object.entries(spec ?? {}).filter(([k])=>k!=="입력 원문" || Object.keys(spec ?? {}).length===1).map(([k,v])=>k+" "+displayValue(v)).join(" · ");
}

export function parseSpecs(text: string): SpecRow[] {
  return text.split(/[,，;\n]+/).map(t=>t.trim()).filter(Boolean).map(t=>{
    const pair = t.match(/^(.+?)\s*[:：=]\s*(.+)$/) ??
      t.match(/^(.+?)\s+([+-]?\d.*)$/) ?? t.match(/^(\S+)\s+(.+)$/);
    return pair ? [pair[1].trim(),pair[2].trim()] : ["메모",t];
  });
}

// Retain duplicate keys as distinct human-readable entries and keep the input for review.
export function toSpecs(rows: SpecRow[], source: string): Record<string,unknown> {
  const result: SpecRow[] = [];
  const names = new Set<string>();
  for (const [name,value] of [...rows, ...(source.trim() ? [["입력 원문",source] as SpecRow] : [])]) {
    const key = name.trim() || "메모";
    let unique = key;
    for (let n=2; names.has(unique); n++) unique = key+" ("+n+")";
    names.add(unique);
    result.push([unique,value]);
  }
  return Object.fromEntries(result);
}
