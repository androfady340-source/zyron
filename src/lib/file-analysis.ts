// Deterministic, read-only analysis. No data or prompts leave the browser.
import Papa from "papaparse";
import { mean, median, quantileSorted, sampleCorrelation, standardDeviation } from "simple-statistics";

export type Cell = string | number | boolean | Date | null;
export type ColumnType = "number" | "date" | "text" | "yes/no" | "empty";
export interface ParsedTable { headers: string[]; rows: Cell[][]; sheetNote?: string; }
export interface ColumnProfile {
  name: string; type: ColumnType; filled: number; missing: number; distinct: number;
  binary: boolean;
  sum?: number; average?: number; min?: number; max?: number; median?: number;
  standardDeviation?: number; numericCount?: number; invalid?: number;
  outliers?: number; outlierExamples?: { row: number; value: number }[];
  firstDate?: string; lastDate?: string; topValues?: { value: string; count: number }[];
}
export interface TrendPoint { period: string; value: number; }
export interface Trend { dateColumn: string; valueColumn: string; grain: "day" | "week" | "month"; points: TrendPoint[]; }
export interface Correlation { left: string; right: string; coefficient: number; pairs: number; }
export interface QualityIssue { level: "high" | "medium" | "low"; text: string; }
export type ComparisonRole = "product" | "region" | "category" | "sales_channel";
export interface ComparisonGroup { value: string; rows: number; measureCount: number; total: number | null; average: number | null; }
export interface DimensionComparison {
  role: ComparisonRole; column: string; measureColumn: string; excludedRows: number; groups: ComparisonGroup[];
}
export interface DuplicateIdentifier { column: string; repeatedValues: number; extraRows: number; filled: number; distinct: number; }
export interface FileAnalysis {
  rowCount: number; columnCount: number; columns: ColumnProfile[]; duplicateRows: number;
  duplicateIdentifiers: DuplicateIdentifier[]; comparisons: DimensionComparison[];
  emptyRows: number; missingCells: number; totalCells: number; trend: Trend | null;
  categoryChart: { column: string; values: { value: string; count: number }[] } | null;
  correlations: Correlation[]; limitations: string[];
  issues: QualityIssue[]; findings: string[]; recommendations: string[]; previewRows: Cell[][];
}
export interface AnalyzedSheet { name: string; table: ParsedTable; analysis: FileAnalysis; }
export interface ReadAnalysisResult { table: ParsedTable; analysis: FileAnalysis; sheets: AnalyzedSheet[]; }
export class AnalysisError extends Error {}
export type FileKind = "csv" | "json" | "xlsx" | "pdf" | "unsupported";
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_ROWS = 100_000;
export const MAX_COLUMNS = 200;
export function detectFileKind(name: string): { kind: FileKind; reason?: string } {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["csv", "tsv", "txt"].includes(ext)) return { kind: "csv" };
  if (ext === "json") return { kind: "json" };
  if (ext === "xlsx") return { kind: "xlsx" };
  if (ext === "pdf") return { kind: "pdf" };
  return { kind: "unsupported", reason: ext === "xls"
    ? "Old Excel files (.xls) are unsupported. Save as .xlsx or .csv and try again."
    : "This file type is unsupported. Use CSV, Excel (.xlsx), or JSON records." };
}
const missing = (c: Cell | undefined) => c == null || (typeof c === "string" && c.trim() === "");
export function parseDelimited(text: string): ParsedTable {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: false });
  const error = parsed.errors.find((e) => e.code !== "UndetectableDelimiter");
  if (error) throw new AnalysisError(`The CSV could not be read: ${error.message}`);
  const raw = parsed.data.map((r) => r.map((c) => c.trim() === "" ? null : c));
  // A final line break is not a record; interior blank rows remain visible.
  if (/[\r\n]$/.test(text) && raw.at(-1)?.every(missing)) raw.pop();
  return toTable(raw);
}
function toCell(v: unknown): Cell {
  if (v == null || v === "") return null;
  if (typeof v === "number" || typeof v === "boolean" || typeof v === "string" || v instanceof Date) return v;
  return JSON.stringify(v);
}
export function parseJson(text: string): ParsedTable {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new AnalysisError("This JSON file is invalid and could not be read."); }
  let records: unknown = data;
  if (records && !Array.isArray(records) && typeof records === "object") {
    const arrays = Object.values(records).filter(Array.isArray);
    if (arrays.length !== 1) throw new AnalysisError("JSON must contain one unambiguous list of records.");
    records = arrays[0];
  }
  if (!Array.isArray(records) || records.length === 0) throw new AnalysisError("No records were found in this JSON file.");
  if (records.every(Array.isArray)) return toTable(records.map((r: unknown[]) => r.map(toCell)));
  if (!records.every((r) => r !== null && typeof r === "object" && !Array.isArray(r)))
    throw new AnalysisError("JSON records must all be objects with named fields, or arrays with a header row.");
  const objects = records as Record<string, unknown>[];
  const headers = [...new Set(objects.flatMap(Object.keys))];
  return { headers, rows: objects.map((r) => headers.map((h) => toCell(r[h]))) };
}
export function toTable(raw: Cell[][]): ParsedTable {
  const headerIndex = raw.findIndex((r) => r.some((c) => !missing(c)));
  const header = raw[headerIndex];
  if (!header) throw new AnalysisError("The file is empty. There is nothing to analyze.");
  if (raw.some((r) => r.length > header.length)) throw new AnalysisError("A row has more fields than the header. Check the column separators or header row.");
  const seen = new Set<string>();
  const headers = header.map((c, i) => {
    const base = missing(c) ? `Column ${i + 1}` : String(c).trim();
    let name = base; let suffix = 2;
    while (seen.has(name)) { name = `${base} (${suffix})`; suffix++; }
    seen.add(name); return name;
  });
  return { headers, rows: raw.slice(headerIndex + 1).map((r) => headers.map((_, i) => r[i] ?? null)) };
}
export function asNumber(c: Cell | undefined): number | null {
  if (typeof c === "number") return Number.isFinite(c) ? c : null;
  if (typeof c !== "string") return null;
  const s = c.trim();
  // Only unambiguous dot decimals and correctly grouped thousands are supported.
  if (!/^[+-]?[$€£¥]?\s*(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?%?$|^[+-]?\.\d+$/.test(s)) return null;
  if (/^0\d+$/.test(s)) return null; // Preserve identifiers with leading zeroes.
  const n = Number(s.replace(/[$€£¥,%\s]/g, ""));
  return Number.isFinite(n) ? n : null;
}
function asDate(c: Cell | undefined): Date | null {
  if (c instanceof Date) return Number.isNaN(c.getTime()) ? null : c;
  if (typeof c !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(c.trim())) return null;
  const s = c.trim(); const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  // Reject dates silently normalized by JavaScript (e.g. February 30).
  const day = new Date(`${s.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== s.slice(0, 10)) return null;
  return d;
}
const fmtDate = (d: Date) => d.toISOString().slice(0, 10);
export const isIdentifier = (name: string) => {
  const normalized = name.normalize("NFKC").toLowerCase().replace(/[\u0640\u064b-\u065f\u0670]/g, "");
  return /(^|[\s_-])(id|code|zip|postal|phone|year)([\s_-]|$)/i.test(name)
    || /(?:Id|ID)$/.test(name)
    || /(?:رقم|كود|معرف|معرّف|هاتف|تليفون|موبايل|رمز بريدي|سنة)(?:\s|_|-)*(?:ال)?(?:عميل|زبون|طلب|فاتورة|معاملة|منتج|صنف|حساب|موظف|هاتف|بريدي)?/.test(normalized);
};
export function formatNumber(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
}
type SemanticKind = "identifier" | "date" | "number" | "percent" | "other";
const normalizedName = (name: string) => name.normalize("NFKC").toLowerCase()
  .replace(/[\u0640\u064b-\u065f\u0670]/g, "")
  .replace(/[أإآ]/g, "ا")
  .replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "");
function semanticKind(name: string): SemanticKind {
  const normalized = normalizedName(name);
  const tokens = normalized.split("_").map((token) => token.replace(/^ال/, ""));
  if (isIdentifier(name) || /(^|_)(sku|order_number|order_no|invoice_number|invoice_no|transaction_number|transaction_no)(_|$)/.test(normalized)) return "identifier";
  if (tokens.some((token) => ["date", "datetime", "timestamp", "time", "created", "updated", "ordered", "placed", "تاريخ", "وقت", "انشاء", "تحديث"].includes(token))) return "date";
  if (tokens.some((token) => ["percent", "percentage", "pct", "نسبة", "مئوية"].includes(token))) return "percent";
  if (tokens.some((token) => ["sales", "revenue", "amount", "price", "cost", "profit", "quantity", "qty", "units", "rating", "score", "count", "total", "margin", "sales", "مبيعات", "ايرادات", "اجمالي", "مبلغ", "سعر", "تكلفة", "ربح", "كمية", "عدد", "رصيد", "مدفوع", "مستحق"].includes(token))) return "number";
  return "other";
}
function validNumberForColumn(value: Cell | undefined, name: string): number | null {
  const number = asNumber(value);
  if (number === null) return null;
  if (semanticKind(name) === "percent" && (number < 0 || number > 100)) return null;
  return number;
}
function isBinaryValues(values: Cell[]): boolean {
  if (!values.length) return false;
  if (values.every((value) => typeof value === "boolean" || (typeof value === "string" && /^(true|false|yes|no)$/i.test(value.trim())))) return true;
  const numbers = values.map(asNumber);
  if (numbers.some((number) => number === null)) return false;
  const distinct = new Set(numbers);
  return distinct.size === 2 && distinct.has(0) && distinct.has(1);
}
function canonicalCell(value: Cell | undefined): string {
  if (missing(value)) return "null";
  if (value instanceof Date) return `date:${fmtDate(value)}`;
  if (typeof value === "string") return `string:${value.trim()}`;
  if (typeof value === "number") return `number:${Object.is(value, -0) ? 0 : value}`;
  return `boolean:${String(value)}`;
}
function detectType(values: Cell[], name: string): ColumnType {
  if (!values.length) return "empty";
  if (values.every((c) => typeof c === "boolean" || (typeof c === "string" && /^(true|false|yes|no)$/i.test(c.trim())))) return "yes/no";
  if (!isIdentifier(name) && values.filter((c) => asNumber(c) !== null).length / values.length >= 0.9) return "number";
  if (values.filter((c) => asDate(c) !== null).length / values.length >= 0.9) return "date";
  return "text";
}
function measureRank(column: ColumnProfile): number {
  if (column.binary) return 100;
  const tokens = normalizedName(column.name).split("_");
  if ((tokens.includes("net") && (tokens.includes("sales") || tokens.includes("revenue")))) return 0;
  if (tokens.some((token) => ["sales", "revenue", "amount"].includes(token))) return 1;
  if (tokens.includes("profit")) return 2;
  if (tokens.includes("gross")) return 3;
  if (tokens.some((token) => ["units", "quantity", "qty"].includes(token))) return 4;
  if (tokens.some((token) => ["price", "cost"].includes(token))) return 5;
  if (semanticKind(column.name) === "percent") return 6;
  if (tokens.some((token) => ["rating", "score"].includes(token))) return 7;
  return 8;
}
function comparisonRole(name: string): ComparisonRole | null {
  const tokens = normalizedName(name).split("_");
  if (tokens.includes("category")) return "category";
  if (tokens.includes("channel")) return "sales_channel";
  if (tokens.some((token) => ["region", "country", "territory", "market", "state"].includes(token))) return "region";
  if (tokens.some((token) => ["product", "item", "sku"].includes(token))) return "product";
  return null;
}
function comparisonRank(name: string, role: ComparisonRole): number {
  const normalized = normalizedName(name);
  if (role === "product") return /(^|_)(product|item)_name($|_)/.test(normalized) ? 0 : /(^|_)(product|item)($|_)/.test(normalized) ? 1 : 2;
  if (role === "region") return /(^|_)region($|_)/.test(normalized) ? 0 : 1;
  if (role === "category") return /(^|_)product_category($|_)/.test(normalized) ? 0 : 1;
  return /(^|_)sales_channel($|_)/.test(normalized) ? 0 : 1;
}
function selectTrendGrain(dates: Date[]): Trend["grain"] {
  const sorted = [...dates].sort((a, b) => a.getTime() - b.getTime());
  const first = sorted[0];
  const last = sorted.at(-1);
  if (!first || !last) return "day";
  const spanDays = Math.ceil((last.getTime() - first.getTime()) / 864e5);
  const distinctDays = new Set(dates.map(fmtDate)).size;
  if (spanDays > 180 || distinctDays > 120) return "month";
  if (spanDays > 45 || distinctDays > 45) return "week";
  return "day";
}
function formatPeriod(date: Date, grain: Trend["grain"]): string {
  if (grain === "month") return fmtDate(date).slice(0, 7);
  if (grain === "week") {
    const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    return fmtDate(monday);
  }
  return fmtDate(date);
}
export function analyzeTable(table: ParsedTable): FileAnalysis {
  const { headers, rows } = table;
  if (!headers.length || !rows.length) throw new AnalysisError("There are no data rows to analyze.");
  if (rows.length > MAX_ROWS || headers.length > MAX_COLUMNS) throw new AnalysisError("Local analysis supports up to 100,000 rows and 200 columns. Split this file and try again; no rows were silently omitted.");
  const columns: ColumnProfile[] = headers.map((name, i) => {
    const values = rows.map((r) => r[i] ?? null).filter((c) => !missing(c));
    const type = detectType(values, name);
    const binary = isBinaryValues(values);
    const profile: ColumnProfile = { name, type, filled: values.length, missing: rows.length - values.length,
      distinct: new Set(values.map(canonicalCell)).size, binary };
    if (type === "number") {
      const nums = values.map((value) => validNumberForColumn(value, name)).filter((n): n is number => n !== null).sort((a,b) => a-b);
      profile.numericCount = nums.length;
      profile.invalid = values.length - nums.length;
      profile.outliers = 0;
      profile.outlierExamples = [];
      const min = nums[0];
      const max = nums.at(-1);
      if (min !== undefined && max !== undefined) Object.assign(profile, { sum: nums.reduce((a,b) => a+b,0),
        average: mean(nums), median: median(nums), min, max, standardDeviation: standardDeviation(nums) });
      if (!binary && nums.length >= 4) {
        const q1 = quantileSorted(nums, 0.25), q3 = quantileSorted(nums, 0.75), iqr = q3-q1;
        const examples = rows.flatMap((r, index) => {
          const n = validNumberForColumn(r[i], name);
          return n !== null && (n < q1-1.5*iqr || n > q3+1.5*iqr) ? [{ row: index+1, value: n }] : [];
        });
        profile.outliers = examples.length; profile.outlierExamples = examples.slice(0,5);
      }
    } else if (type === "date") {
      const dates = values.map(asDate).filter((d): d is Date => d !== null).sort((a,b) => a.getTime()-b.getTime());
      const first = dates[0], last = dates.at(-1);
      if (first && last) { profile.firstDate = fmtDate(first); profile.lastDate = fmtDate(last); }
      profile.invalid = values.length - dates.length;
    } else if (semanticKind(name) === "date") {
      profile.invalid = values.filter((value) => asDate(value) === null).length;
    } else if (semanticKind(name) === "number" || semanticKind(name) === "percent") {
      profile.invalid = values.filter((value) => validNumberForColumn(value, name) === null).length;
    } else if (type === "text" || type === "yes/no") {
      const counts = new Map<string, number>();
      for (const v of values) { const label = String(v).trim(); counts.set(label, (counts.get(label) ?? 0)+1); }
      profile.topValues = [...counts].sort((a,b) => b[1]-a[1]).slice(0,8).map(([value,count]) => ({ value,count }));
    }
    return profile;
  });
  const emptyRows = rows.filter((r) => headers.every((_,i) => missing(r[i]))).length;
  const seenRows = new Set<string>();
  let duplicateRows = 0;
  for (const row of rows) {
    if (headers.every((_, i) => missing(row[i]))) continue;
    const key = JSON.stringify(headers.map((_, i) => canonicalCell(row[i])));
    if (seenRows.has(key)) duplicateRows++;
    else seenRows.add(key);
  }
  const duplicateIdentifiers: DuplicateIdentifier[] = columns.flatMap((column) => {
    if (!isIdentifier(column.name) || column.filled < 2 || column.distinct / column.filled < 0.8) return [];
    const index = headers.indexOf(column.name);
    const counts = new Map<string, number>();
    for (const row of rows) {
      const value = row[index];
      if (missing(value)) continue;
      const key = canonicalCell(value);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const repeats = [...counts.values()].filter((count) => count > 1);
    if (!repeats.length) return [];
    return [{ column: column.name, repeatedValues: repeats.length,
      extraRows: repeats.reduce((total, count) => total + count - 1, 0), filled: column.filled, distinct: column.distinct }];
  });
  const totalCells = headers.length*rows.length;
  const missingCells = columns.reduce((n,c) => n+c.missing,0);
  const numeric = columns.filter((c) => c.type === "number");
  const measures = numeric.filter((c) => !c.binary).sort((a,b) => measureRank(a)-measureRank(b));
  const measure = measures[0];
  const dateColumns = columns.filter((c) => c.type === "date").sort((a,b) => {
    const rank = (c: ColumnProfile) => semanticKind(c.name) === "date" ? 0 : 1;
    return rank(a)-rank(b) || b.filled-a.filled;
  });
  const dateCol = dateColumns[0];
  const limitations = ["Calculations use all uploaded records, including duplicates. Missing and invalid values are excluded from numeric calculations. Displayed decimals are rounded to four places.",
    "Dates must be Excel dates or ISO dates (YYYY-MM-DD). Ambiguous dates and decimal-comma numbers are not guessed.",
    "Amounts are not converted between currencies. Percentage text is interpreted as percentage points, not fractions; check units before using totals.",
    "Unusual values use the 1.5×IQR rule with at least four numeric values; binary columns are not flagged as numerical outliers.",
    "Correlations use complete pairs, require at least three pairs and varying values, and do not establish causation. Small samples are unreliable.",
    "No forecasts, causal explanations, or generative AI findings are produced. Nested JSON values are shown as text."];
  let trend: Trend | null = null;
  if (dateCol && measure) {
    const di = headers.indexOf(dateCol.name), mi = headers.indexOf(measure.name);
    const dates = rows.map((r) => asDate(r[di])).filter((d): d is Date => d !== null);
    const grain = selectTrendGrain(dates);
    const totals = new Map<string,number>();
    for (const r of rows) {
      const d = asDate(r[di]), n = validNumberForColumn(r[mi], measure.name); if (!d || n === null) continue;
      const period = formatPeriod(d, grain);
      totals.set(period,(totals.get(period) ?? 0)+n);
    }
    const points = [...totals].sort((a,b) => a[0].localeCompare(b[0])).map(([period,value]) => ({period,value}));
    if (points.length >= 2) trend = { dateColumn: dateCol.name, valueColumn: measure.name, grain, points };
  }
  const cat = columns.find((c) => c.type === "text" && !isIdentifier(c.name) && c.distinct >= 2 && c.distinct <= 30);
  const categoryChart = cat?.topValues ? { column: cat.name, values: cat.topValues } : null;
  const comparisonRoles: ComparisonRole[] = ["product", "region", "category", "sales_channel"];
  const comparisons: DimensionComparison[] = [];
  for (const role of comparisonRoles) {
    const candidates = columns.filter((column) => comparisonRole(column.name) === role && column.type !== "date" && column.type !== "empty")
      .sort((a,b) => comparisonRank(a.name, role)-comparisonRank(b.name, role));
    if (!candidates.length) continue;
    const dimension = candidates.find((column) => column.distinct >= 2 && column.distinct <= 100);
    if (!dimension) {
      limitations.push(`The ${role.replace("_", " ")} comparison was not produced because its available field has more than 100 distinct values or fewer than two.`);
      continue;
    }
    if (!measure) {
      limitations.push(`The ${role.replace("_", " ")} comparison needs a non-binary numeric measure.`);
      continue;
    }
    const dimensionIndex = headers.indexOf(dimension.name);
    const measureIndex = headers.indexOf(measure.name);
    const groups = new Map<string, { rows: number; values: number[] }>();
    let excludedRows = 0;
    for (const row of rows) {
      const rawLabel = row[dimensionIndex];
      if (missing(rawLabel) || String(rawLabel).trim() === "") { excludedRows++; continue; }
      const label = String(rawLabel).trim();
      const group = groups.get(label) ?? { rows: 0, values: [] };
      group.rows++;
      const value = validNumberForColumn(row[measureIndex], measure.name);
      if (value !== null) group.values.push(value);
      groups.set(label, group);
    }
    const values: ComparisonGroup[] = [...groups].map(([value, group]) => {
      const total = group.values.reduce((sum, item) => sum + item, 0);
      return { value, rows: group.rows, measureCount: group.values.length,
        total: group.values.length ? total : null, average: group.values.length ? total / group.values.length : null };
    }).sort((a,b) => (b.total ?? Number.NEGATIVE_INFINITY)-(a.total ?? Number.NEGATIVE_INFINITY) || a.value.localeCompare(b.value));
    comparisons.push({ role, column: dimension.name, measureColumn: measure.name, excludedRows, groups: values });
  }
  const correlations: Correlation[] = [];
  const candidates = numeric.slice(0,20);
  for (let i=0;i<candidates.length;i++) for (let j=i+1;j<candidates.length;j++) {
    const left=candidates[i], right=candidates[j]; if (!left || !right) continue;
    const li=headers.indexOf(left.name), ri=headers.indexOf(right.name);
    const pairs=rows.flatMap((r) => { const x=validNumberForColumn(r[li], left.name),y=validNumberForColumn(r[ri], right.name); return x !== null && y !== null ? [[x,y] as [number,number]] : []; });
    if (pairs.length < 3) continue;
    const xs=pairs.map(([x])=>x), ys=pairs.map(([,y])=>y);
    if (new Set(xs).size < 2 || new Set(ys).size < 2) continue;
    const coefficient=sampleCorrelation(xs,ys);
    if (Number.isFinite(coefficient)) correlations.push({ left:left.name, right:right.name, coefficient:Math.max(-1,Math.min(1,coefficient)), pairs:pairs.length });
  }
  correlations.sort((a,b)=>Math.abs(b.coefficient)-Math.abs(a.coefficient));
  const issues: QualityIssue[]=[];
  for (const c of columns) {
    if (c.missing) issues.push({ level:c.missing/rows.length >= 0.2 ? "high":"low", text:`“${c.name}” has ${c.missing} missing values (${formatNumber(c.missing/rows.length*100)}%).` });
    if (c.invalid) {
      const kind = semanticKind(c.name);
      const detail = kind === "percent" ? "valid 0–100 percentages" : kind === "date" ? "valid dates" : "its detected or expected type";
      issues.push({level:"medium",text:`“${c.name}” has ${c.invalid} values that do not match ${detail}; they are excluded from calculations.`});
    }
    if (c.outliers) issues.push({level:"medium",text:`“${c.name}” has ${c.outliers} unusual values outside the 1.5×IQR range. These may be valid, not errors.`});
    if (c.type === "text" && !c.invalid && !isIdentifier(c.name) && rows.filter((r)=>asNumber(r[headers.indexOf(c.name)])!==null).length/Math.max(c.filled,1)>=0.5)
      issues.push({level:"medium",text:`“${c.name}” mixes numeric and non-numeric values. It is treated as text rather than guessing.`});
  }
  if (duplicateRows) issues.push({level:"high",text:`${duplicateRows} duplicate rows are exact copies of earlier records; totals still include them.`});
  if (duplicateIdentifiers.length) issues.push({level:"medium",text:`Repeated values appear in likely identifier columns: ${duplicateIdentifiers.map((item)=>`${item.column} (${item.extraRows} extra row${item.extraRows === 1 ? "" : "s"})`).join(", ")}. These may be valid detail rows; review before removing.`});
  if (emptyRows) issues.push({level:"low",text:`${emptyRows} completely empty data rows are included in the row count.`});
  const findings=[`The file contains ${rows.length} data rows and ${headers.length} columns.`];
  if (measure && measure.sum !== undefined && measure.average !== undefined) findings.push(`“${measure.name}” totals ${formatNumber(measure.sum)} across ${measure.numericCount} numeric values; its average is ${formatNumber(measure.average)}.`);
  if (trend) {
    const first=trend.points[0],last=trend.points.at(-1);
    if (first && last) findings.push(`Grouped totals for “${trend.valueColumn}” changed from ${formatNumber(first.value)} on ${first.period} to ${formatNumber(last.value)} on ${last.period}. This compares endpoints, not a forecast.`);
  }
  const strongest=correlations[0];
  if (strongest) findings.push(`“${strongest.left}” and “${strongest.right}” have Pearson correlation ${strongest.coefficient.toFixed(3)} across ${strongest.pairs} complete pairs. This does not establish cause and effect.`);
  const recommendations:string[]=[];
  if (duplicateRows) recommendations.push(`Review the ${duplicateRows} duplicated rows before using totals; do not remove legitimate repeated transactions automatically.`);
  if (duplicateIdentifiers.length) recommendations.push("Review repeated identifier values separately from exact duplicate rows; repeated IDs may represent valid multi-line records.");
  if (missingCells) recommendations.push(`Check the ${missingCells} missing cells against the source; do not replace unknown values with guessed numbers.`);
  if (columns.some((c)=>c.outliers)) recommendations.push("Review the unusual values against the original records before deciding whether to exclude them.");
  if (columns.some((c)=>c.invalid)) recommendations.push("Correct type mismatches in a separate copy; the original file has not been changed.");
  if (!recommendations.length) recommendations.push("No issues were detected by these checks. Validate business definitions before making decisions from totals.");
  if (!trend) limitations.push("A time trend needs a valid date column, a numeric measure, and at least two distinct periods.");
  if (!correlations.length) limitations.push("No correlation is supported: at least two varying numeric columns with three complete pairs are needed.");
  if (numeric.length>20) limitations.push("Correlations cover only the first 20 numeric columns to keep local analysis bounded.");
  if (table.sheetNote) limitations.push(table.sheetNote);
  return { rowCount:rows.length,columnCount:headers.length,columns,duplicateRows,duplicateIdentifiers,comparisons,emptyRows,missingCells,totalCells,trend,categoryChart,correlations,limitations,issues,findings,recommendations,previewRows:rows.slice(0,8) };
}
export async function readAndAnalyze(file: File): Promise<ReadAnalysisResult> {
  const {kind,reason}=detectFileKind(file.name);
  if (kind === "unsupported") throw new AnalysisError(reason);
  if (!file.size) throw new AnalysisError("The file is empty. There is nothing to analyze.");
  if (file.size > MAX_FILE_BYTES) throw new AnalysisError("This file is larger than 25 MB. Use a smaller file.");
  let sheets: AnalyzedSheet[];
  if (kind === "pdf") {
    try {
      // @ts-expect-error PDF.js is loaded from its version-pinned browser ESM distribution.
      const pdfjs = await import(/* @vite-ignore */ "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs";
      const document = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      if (document.numPages > 100) throw new AnalysisError("This PDF has more than 100 pages. Split it into smaller files.");
      const lines: { page: number; y: number; x: number; width: number; text: string }[] = [];
      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
        const page = await document.getPage(pageNumber);
        const content = await page.getTextContent();
        for (const item of content.items) {
          if (!("str" in item) || !item.str.trim()) continue;
          const transform = item.transform;
          lines.push({ page: pageNumber, y: Math.round(transform[5] / 2) * 2, x: transform[4], width: item.width, text: item.str.trim() });
        }
      }
      if (!lines.length) throw new AnalysisError("This PDF contains no selectable text. Scanned/image-only PDFs need OCR and cannot be analyzed yet.");
      const grouped = new Map<string, typeof lines>();
      for (const item of lines) { const key = `${item.page}:${item.y}`; grouped.set(key, [...(grouped.get(key) ?? []), item]); }
      const textRows = [...grouped.entries()].sort((a, b) => { const [ap, ay] = a[0].split(":").map(Number); const [bp, by] = b[0].split(":").map(Number); return (ap ?? 0) - (bp ?? 0) || (by ?? 0) - (ay ?? 0); }).map(([, items]) => {
        const ordered = items.sort((a, b) => a.x - b.x);
        let row = "";
        let previousEnd = Number.NEGATIVE_INFINITY;
        for (const item of ordered) {
          const gap = item.x - previousEnd;
          row += (row && gap > 14 ? "\t" : row ? " " : "") + item.text.replace(/[\t\r\n]+/g, " ");
          previousEnd = item.x + item.width;
        }
        return row;
      }).filter((row) => row.trim());
      const parsedPdf = Papa.parse<string[]>(textRows.join("\n"), { delimiter: "\t", skipEmptyLines: true });
      if (parsedPdf.errors.some((error) => error.code !== "UndetectableDelimiter")) throw new AnalysisError("The PDF table layout could not be reconstructed. Try exporting it as CSV or XLSX.");
      const rawPdfRows = parsedPdf.data.map((row) => row.map((value) => value.trim() ? value.trim() : null));
      const headerIndex = rawPdfRows.reduce((best, row, index) => row.length > (rawPdfRows[best]?.length ?? 0) ? index : best, 0);
      const tableRows = rawPdfRows.slice(headerIndex);
      const table = toTable(tableRows);
      table.sheetNote = "Extracted selectable text from PDF pages and reconstructed rows using text positions. Complex merged cells, multi-line layouts and scanned pages may need cleanup; source PDF was not changed.";
      sheets = [{ name: "PDF content", table, analysis: analyzeTable(table) }];
    } catch (e) {
      if (e instanceof AnalysisError) throw e;
      throw new AnalysisError(`The PDF could not be read: ${e instanceof Error ? e.message : "unknown PDF parser error"}. Try a PDF with selectable text, or convert it to CSV/XLSX.`);
    }
  } else if (kind === "xlsx") {
    try {
      const { default: readXlsxFile } = await import("read-excel-file/browser");
      const workbook = await readXlsxFile(file);
      const skipped: string[] = [];
      const note = (sheetCount: number) => `Worksheets are analyzed separately. Stored formula results are used; formulas are not recalculated.${sheetCount ? ` ${sheetCount} empty worksheet${sheetCount === 1 ? " was" : "s were"} skipped: ${skipped.join(", ")}.` : ""}`;
      const usable = workbook.filter((sheet) => {
        const headerIndex = sheet.data.findIndex((row) => row.some((value) => !missing(value)));
        const hasRecords = headerIndex >= 0 && sheet.data.slice(headerIndex + 1).some((row) => row.some((value) => !missing(value)));
        if (!hasRecords) skipped.push(sheet.sheet);
        return hasRecords;
      });
      if (!usable.length) throw new AnalysisError("No worksheets with a header and data rows were found in this Excel file.");
      sheets = usable.map((sheet) => {
        const table = toTable(sheet.data);
        table.sheetNote = note(skipped.length);
        return { name: sheet.sheet, table, analysis: analyzeTable(table) };
      });
      if (sheets.reduce((total, sheet) => total + sheet.analysis.rowCount, 0) > MAX_ROWS) {
        throw new AnalysisError("Local analysis supports up to 100,000 rows across an Excel workbook. Split this file and try again; no rows were silently omitted.");
      }
    } catch(e) { if (e instanceof AnalysisError) throw e; throw new AnalysisError(`This Excel file could not be opened: ${e instanceof Error ? e.message : "unknown parser error"}. It may be damaged or password-protected.`); }
  } else {
    const text=await file.text();
    const table=kind === "json" ? parseJson(text) : parseDelimited(text);
    sheets=[{name:"Data",table,analysis:analyzeTable(table)}];
  }
  const first = sheets[0];
  if (!first) throw new AnalysisError("No readable worksheets were found in this file.");
  return {table:first.table,analysis:first.analysis,sheets};
}
