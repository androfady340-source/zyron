import type { AnalyzedSheet, Cell } from "@/lib/file-analysis";

export interface SheetRelationship {
  leftSheet: string;
  rightSheet: string;
  leftColumn: string;
  rightColumn: string;
  leftRows: number;
  rightRows: number;
  matchedKeys: number;
  unmatchedLeftKeys: number;
  unmatchedRightKeys: number;
  duplicateLeftKeys: number;
  duplicateRightKeys: number;
  validated: boolean;
}
const normalize = (value: string) => value.normalize("NFKC").toLowerCase()
  .replace(/[\u0640\u064b-\u065f\u0670]/g, "")
  .replace(/[أإآ]/g, "ا")
  .replace(/\p{M}/gu, "")
  .replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "");
const aliases: Record<string, string> = {
  customer: "customer", customers: "customer", client: "customer", clients: "customer", عميل: "customer", العملاء: "customer", العميل: "customer", رقم_العميل: "customer_id",
  order: "order", orders: "order", طلب: "order", الطلب: "order", رقم_الطلب: "order_id",
  invoice: "invoice", فاتورة: "invoice", الفاتورة: "invoice", رقم_الفاتورة: "invoice_id",
  product: "product", products: "product", منتج: "product", المنتج: "product", رقم_المنتج: "product_id",
};
function canonicalName(name: string): string {
  const n = normalize(name);
  if (aliases[n]) return aliases[n];
  const parts = n.split("_");
  const tail = parts.at(-1) ?? "";
  const root = aliases[parts[0] ?? ""] ?? parts[0] ?? "";
  if (["id", "key", "code", "number", "no"].includes(tail) && root) return root + "_id";
  return n;
}
function keyValue(value: Cell | undefined): string | null {
  if (value == null || (typeof value === "string" && !value.trim())) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value).normalize("NFKC").trim().toLowerCase();
}
function duplicateKeyCount(counts: Map<string, number>): number {
  return [...counts.values()].filter((count) => count > 1).length;
}
function candidates(sheet: AnalyzedSheet): Map<string, string> {
  const map = new Map<string, string>();
  for (const header of sheet.table.headers) {
    const key = canonicalName(header);
    if (/(^|_)(id|key|code)$/.test(key) || ["customer_id", "order_id", "invoice_id", "product_id"].includes(key)) map.set(key, header);
  }
  return map;
}
/** Detects only explicit, semantically named keys shared by two worksheets. No fuzzy joins are performed. */
export function analyzeSheetRelationships(sheets: AnalyzedSheet[]): SheetRelationship[] {
  const relationships: SheetRelationship[] = [];
  for (let i = 0; i < sheets.length; i++) {
    const left = sheets[i];
    if (!left) continue;
    const leftKeys = candidates(left);
    for (let j = i + 1; j < sheets.length; j++) {
      const right = sheets[j];
      if (!right) continue;
      const rightKeys = candidates(right);
      for (const [key, leftColumn] of leftKeys) {
        const rightColumn = rightKeys.get(key);
        if (!rightColumn) continue;
        const leftIndex = left.table.headers.indexOf(leftColumn);
        const rightIndex = right.table.headers.indexOf(rightColumn);
        const leftCounts = new Map<string, number>();
        const rightCounts = new Map<string, number>();
        for (const row of left.table.rows) {
          const value = keyValue(row[leftIndex]);
          if (value !== null) leftCounts.set(value, (leftCounts.get(value) ?? 0) + 1);
        }
        for (const row of right.table.rows) {
          const value = keyValue(row[rightIndex]);
          if (value !== null) rightCounts.set(value, (rightCounts.get(value) ?? 0) + 1);
        }
        const leftSet = new Set(leftCounts.keys());
        const rightSet = new Set(rightCounts.keys());
        const matched = [...leftSet].filter((value) => rightSet.has(value)).length;
        const unmatchedLeft = [...leftSet].filter((value) => !rightSet.has(value)).length;
        const unmatchedRight = [...rightSet].filter((value) => !leftSet.has(value)).length;
        const duplicateLeftKeys = duplicateKeyCount(leftCounts);
        const duplicateRightKeys = duplicateKeyCount(rightCounts);
        relationships.push({
          leftSheet: left.name, rightSheet: right.name, leftColumn, rightColumn,
          leftRows: left.table.rows.length, rightRows: right.table.rows.length,
          matchedKeys: matched, unmatchedLeftKeys: unmatchedLeft, unmatchedRightKeys: unmatchedRight,
          duplicateLeftKeys, duplicateRightKeys,
          validated: matched > 0 && unmatchedLeft === 0 && unmatchedRight === 0 && duplicateLeftKeys === 0 && duplicateRightKeys === 0,
        });
      }
    }
  }
  return relationships;
}
