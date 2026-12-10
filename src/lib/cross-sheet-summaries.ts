import { isIdentifier, type AnalyzedSheet, type Cell } from "@/lib/file-analysis";

export interface CrossSheetGroup {
  value: string;
  rows: number;
  totals: { measure: string; sum: number; validValues: number }[];
}
export interface CrossSheetSummary {
  leftSheet: string;
  rightSheet: string;
  key: string;
  dimension: string;
  measures: string[];
  groups: CrossSheetGroup[];
  grandTotals: { measure: string; sum: number; validValues: number }[];
}
const normalize = (value: string) => value.normalize("NFKC").toLowerCase()
  .replace(/[\u0640\u064b-\u065f\u0670]/g, "")
  .replace(/[أإآ]/g, "ا").replace(/\p{M}/gu, "")
  .replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "");
const aliases: Record<string, string> = {
  رقم_العميل: "customer_id", رقم_الطلب: "order_id", رقم_الفاتورة: "invoice_id", رقم_المنتج: "product_id",
  العميل: "customer", العملاء: "customer", عميل: "customer",
};
function canonical(name: string): string {
  const value = normalize(name);
  if (aliases[value]) return aliases[value];
  const parts = value.split("_");
  const last = parts.at(-1) ?? "";
  return ["id", "key", "code", "number", "no"].includes(last) ? (parts[0] ?? "") + "_id" : value;
}
function keyOf(value: Cell | undefined): string | null {
  if (value == null || (typeof value === "string" && !value.trim())) return null;
  if (value instanceof Date) return "date:" + value.toISOString();
  if (typeof value === "number") return "number:" + String(value);
  return typeof value + ":" + String(value).normalize("NFKC").trim();
}
function labelOf(value: Cell | undefined): string | null {
  if (value == null || (typeof value === "string" && !value.trim())) return null;
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).trim();
}
/** Safe many-to-one joins: left key unique and every populated right key resolves. */
export function analyzeCrossSheetSummaries(sheets: AnalyzedSheet[]): CrossSheetSummary[] {
  const output: CrossSheetSummary[] = [];
  for (let i = 0; i < sheets.length; i++) {
    const left = sheets[i];
    if (!left) continue;
    const leftKeys = new Map<string, string>();
    for (const header of left.table.headers) {
      const key = canonical(header);
      if (/(^|_)(id|key|code)$/.test(key)) leftKeys.set(key, header);
    }
    for (let j = i + 1; j < sheets.length; j++) {
      const right = sheets[j];
      if (!right) continue;
      for (const [semanticKey, leftColumn] of leftKeys) {
        const rightColumn = right.table.headers.find((header) => canonical(header) === semanticKey);
        if (!rightColumn) continue;
        const li = left.table.headers.indexOf(leftColumn);
        const ri = right.table.headers.indexOf(rightColumn);
        const lookup = new Map<string, number>();
        let leftDuplicate = false;
        left.table.rows.forEach((row, index) => {
          const key = keyOf(row[li]);
          if (key === null) return;
          if (lookup.has(key)) leftDuplicate = true;
          else lookup.set(key, index);
        });
        if (leftDuplicate || !lookup.size) continue;
        const rightKeys = right.table.rows.map((row) => keyOf(row[ri])).filter((key): key is string => key !== null);
        if (!rightKeys.length || rightKeys.some((key) => !lookup.has(key))) continue;
        const dimensions = left.analysis.columns.filter((column) =>
          column.type === "text" && column.name !== leftColumn && !isIdentifier(column.name)
          && column.distinct > 1 && column.distinct <= 50);
        const measures = right.analysis.columns.filter((column) =>
          column.type === "number" && !isIdentifier(column.name) && canonical(column.name) !== semanticKey);
        if (!dimensions.length || !measures.length) continue;
        for (const dimension of dimensions) {
          const di = left.table.headers.indexOf(dimension.name);
          const buckets = new Map<string, { rows: number; sums: Map<string, { sum: number; validValues: number }> }>();
          right.table.rows.forEach((row) => {
            const key = keyOf(row[ri]);
            if (key === null) return;
            const leftRow = left.table.rows[lookup.get(key)!];
            const label = labelOf(leftRow?.[di]);
            if (label === null) return;
            let bucket = buckets.get(label);
            if (!bucket) {
              bucket = { rows: 0, sums: new Map(measures.map((measure) => [measure.name, { sum: 0, validValues: 0 }])) };
              buckets.set(label, bucket);
            }
            bucket.rows++;
            for (const measure of measures) {
              const raw = row[right.table.headers.indexOf(measure.name)];
              const number = typeof raw === "number" ? raw
                : typeof raw === "string" && raw.trim() && !/^0\d+$/.test(raw.trim()) ? Number(raw) : NaN;
              if (!Number.isFinite(number)) continue;
              const current = bucket.sums.get(measure.name);
              if (current) { current.sum += number; current.validValues++; }
            }
          });
          const groups = [...buckets].map(([value, bucket]) => ({
            value, rows: bucket.rows,
            totals: [...bucket.sums].map(([measure, result]) => ({ measure, ...result })),
          })).sort((a, b) => b.rows - a.rows);
          const grandTotals = measures.map((measure) => {
            const totals = [...buckets.values()].map((bucket) => bucket.sums.get(measure.name));
            return {
              measure: measure.name,
              sum: totals.reduce((sum, total) => sum + (total?.sum ?? 0), 0),
              validValues: totals.reduce((count, total) => count + (total?.validValues ?? 0), 0),
            };
          });
          if (groups.length) output.push({
            leftSheet: left.name, rightSheet: right.name, key: leftColumn,
            dimension: dimension.name, measures: measures.map((measure) => measure.name), groups, grandTotals,
          });
        }
      }
    }
  }
  return output;
}
