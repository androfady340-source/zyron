// Deterministic, read-only analysis. No data or prompts leave the browser.
import Papa from "papaparse";
import { mean, median, quantileSorted, sampleCorrelation, standardDeviation } from "simple-statistics";

export type Cell = string | number | boolean | Date | null;
export type ColumnType = "number" | "date" | "text" | "yes/no" | "empty";
export interface ParsedTable { headers: string[]; rows: Cell[][]; sheetNote?: string; }
export interface ColumnProfile {
  name: string; type: ColumnType; filled: number; missing: number; distinct: number;
  sum?: number; average?: number; min?: number; max?: number; median?: number;
  standardDeviation?: number; numericCount?: number; invalid?: number;
  outliers?: number; outlierExamples?: { row: number; value: number }[];
  firstDate?: string; lastDate?: string; topValues?: { value: string; count: number }[];
}
export interface TrendPoint { period: string; value: number; }
export interface Trend { dateColumn: string; valueColumn: string; points: TrendPoint[]; }
export interface Correlation { left: string; right: string; coefficient: number; pairs: number; }
export interface QualityIssue { level: "high" | "medium" | "low"; text: string; }
export interface FileAnalysis {
  rowCount: number; columnCount: number; columns: ColumnProfile[]; duplicateRows: number;
  emptyRows: number; missingCells: number; totalCells: number; trend: Trend | null;
  categoryChart: { column: string; values: { value: string; count: number }[] } | null;
  correlations: Correlation[]; limitations: string[];
  issues: QualityIssue[]; findings: string[]; recommendations: string[]; previewRows: Cell[][];
}
export class AnalysisError extends Error {}
export type FileKind = "csv" | "json" | "xlsx" | "unsupported";
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_ROWS = 100_000;
export const MAX_COLUMNS = 200;
export function detectFileKind(name: string): { kind: FileKind; reason?: string } {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["csv", "tsv", "txt"].includes(ext)) return { kind: "csv" };
  if (ext === "json") return { kind: "json" };
  if (ext === "xlsx") return { kind: "xlsx" };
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
export const isIdentifier = (name: string) => /(^|[\s_-])(id|code|zip|postal|phone|year)([\s_-]|$)/i.test(name) || /(?:Id|ID)$/.test(name);
export function formatNumber(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
}
function detectType(values: Cell[], name: string): ColumnType {
  if (!values.length) return "empty";
  if (values.every((c) => typeof c === "boolean" || (typeof c === "string" && /^(true|false|yes|no)$/i.test(c.trim())))) return "yes/no";
  if (!isIdentifier(name) && values.filter((c) => asNumber(c) !== null).length / values.length >= 0.9) return "number";
  if (values.filter((c) => asDate(c) !== null).length / values.length >= 0.9) return "date";
  return "text";
}
export function analyzeTable(table: ParsedTable): FileAnalysis {
  const { headers, rows } = table;
  if (!headers.length || !rows.length) throw new AnalysisError("There are no data rows to analyze.");
  if (rows.length > MAX_ROWS || headers.length > MAX_COLUMNS) throw new AnalysisError("Local analysis supports up to 100,000 rows and 200 columns. Split this file and try again; no rows were silently omitted.");
  const columns: ColumnProfile[] = headers.map((name, i) => {
    const values = rows.map((r) => r[i] ?? null).filter((c) => !missing(c));
    const type = detectType(values, name);
    const profile: ColumnProfile = { name, type, filled: values.length, missing: rows.length - values.length,
      distinct: new Set(values.map((c) => JSON.stringify(c))).size };
    if (type === "number") {
      const nums = values.map(asNumber).filter((n): n is number => n !== null).sort((a,b) => a-b);
      Object.assign(profile, { numericCount: nums.length, invalid: values.length - nums.length, sum: nums.reduce((a,b) => a+b,0),
        average: mean(nums), median: median(nums), min: nums[0], max: nums.at(-1), standardDeviation: standardDeviation(nums), outliers: 0, outlierExamples: [] });
      if (nums.length >= 4) {
        const q1 = quantileSorted(nums, 0.25), q3 = quantileSorted(nums, 0.75), iqr = q3-q1;
        const examples = rows.flatMap((r, index) => {
          const n = asNumber(r[i]);
          return n !== null && (n < q1-1.5*iqr || n > q3+1.5*iqr) ? [{ row: index+1, value: n }] : [];
        });
        profile.outliers = examples.length; profile.outlierExamples = examples.slice(0,5);
      }
    } else if (type === "date") {
      const dates = values.map(asDate).filter((d): d is Date => d !== null).sort((a,b) => a.getTime()-b.getTime());
      const first = dates[0], last = dates.at(-1);
      if (first && last) { profile.firstDate = fmtDate(first); profile.lastDate = fmtDate(last); }
      profile.invalid = values.length - dates.length;
    } else if (type === "text" || type === "yes/no") {
      const counts = new Map<string, number>();
      for (const v of values) counts.set(String(v), (counts.get(String(v)) ?? 0)+1);
      profile.topValues = [...counts].sort((a,b) => b[1]-a[1]).slice(0,8).map(([value,count]) => ({ value,count }));
    }
    return profile;
  });
  const emptyRows = rows.filter((r) => headers.every((_,i) => missing(r[i]))).length;
  const keys = rows.map((r) => JSON.stringify(headers.map((_,i) => missing(r[i]) ? null : r[i])));
  const duplicateRows = keys.length-new Set(keys).size;
  const totalCells = headers.length*rows.length;
  const missingCells = columns.reduce((n,c) => n+c.missing,0);
  const numeric = columns.filter((c) => c.type === "number");
  const dateCol = columns.find((c) => c.type === "date");
  const measure = numeric[0];
  let trend: Trend | null = null;
  if (dateCol && measure) {
    const di = headers.indexOf(dateCol.name), mi = headers.indexOf(measure.name);
    const dates = rows.map((r) => asDate(r[di])).filter((d): d is Date => d !== null).sort((a,b) => a.getTime()-b.getTime());
    const first = dates[0], last = dates.at(-1);
    const monthly = first && last && last.getTime()-first.getTime() > 62*864e5;
    const totals = new Map<string,number>();
    for (const r of rows) {
      const d = asDate(r[di]), n = asNumber(r[mi]); if (!d || n === null) continue;
      const period = monthly ? fmtDate(d).slice(0,7) : fmtDate(d);
      totals.set(period,(totals.get(period) ?? 0)+n);
    }
    const points = [...totals].sort((a,b) => a[0].localeCompare(b[0])).map(([period,value]) => ({period,value}));
    if (points.length >= 2) trend = { dateColumn: dateCol.name, valueColumn: measure.name, points };
  }
  const cat = columns.find((c) => c.type === "text" && !isIdentifier(c.name) && c.distinct >= 2 && c.distinct <= 30);
  const categoryChart = cat?.topValues ? { column: cat.name, values: cat.topValues } : null;
  const correlations: Correlation[] = [];
  const candidates = numeric.slice(0,20);
  for (let i=0;i<candidates.length;i++) for (let j=i+1;j<candidates.length;j++) {
    const left=candidates[i], right=candidates[j]; if (!left || !right) continue;
    const li=headers.indexOf(left.name), ri=headers.indexOf(right.name);
    const pairs=rows.flatMap((r) => { const x=asNumber(r[li]),y=asNumber(r[ri]); return x !== null && y !== null ? [[x,y] as [number,number]] : []; });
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
    if (c.invalid) issues.push({level:"medium",text:`“${c.name}” has ${c.invalid} values that do not match its detected type; they are excluded from calculations.`});
    if (c.outliers) issues.push({level:"medium",text:`“${c.name}” has ${c.outliers} unusual values outside the 1.5×IQR range. These may be valid, not errors.`});
    if (c.type === "text" && !isIdentifier(c.name) && rows.filter((r)=>asNumber(r[headers.indexOf(c.name)])!==null).length/Math.max(c.filled,1)>=0.5)
      issues.push({level:"medium",text:`“${c.name}” mixes numeric and non-numeric values. It is treated as text rather than guessing.`});
  }
  if (duplicateRows) issues.push({level:"high",text:`${duplicateRows} duplicate rows are exact copies of earlier records; totals still include them.`});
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
  if (missingCells) recommendations.push(`Check the ${missingCells} missing cells against the source; do not replace unknown values with guessed numbers.`);
  if (columns.some((c)=>c.outliers)) recommendations.push("Review the unusual values against the original records before deciding whether to exclude them.");
  if (columns.some((c)=>c.invalid)) recommendations.push("Correct type mismatches in a separate copy; the original file has not been changed.");
  if (!recommendations.length) recommendations.push("No issues were detected by these checks. Validate business definitions before making decisions from totals.");
  const limitations=["Calculations use all uploaded records, including duplicates. Missing and invalid values are excluded from numeric calculations. Displayed decimals are rounded to four places.",
    "Dates must be Excel dates or ISO dates (YYYY-MM-DD). Ambiguous dates and decimal-comma numbers are not guessed.",
    "Amounts are not converted between currencies. Percentage text is interpreted as percentage points, not fractions; check units before using totals.",
    "Unusual values use the 1.5×IQR rule with at least four numeric values; flags are not proof of an error.",
    "Correlations use complete pairs, require at least three pairs and varying values, and do not establish causation. Small samples are unreliable.",
    "No forecasts, causal explanations, or generative AI findings are produced. Nested JSON values are shown as text."];
  if (!trend) limitations.push("A time trend needs a valid date column, a numeric measure, and at least two distinct periods.");
  if (!correlations.length) limitations.push("No correlation is supported: at least two varying numeric columns with three complete pairs are needed.");
  if (numeric.length>20) limitations.push("Correlations cover only the first 20 numeric columns to keep local analysis bounded.");
  if (table.sheetNote) limitations.push(table.sheetNote);
  return { rowCount:rows.length,columnCount:headers.length,columns,duplicateRows,emptyRows,missingCells,totalCells,trend,categoryChart,correlations,limitations,issues,findings,recommendations,previewRows:rows.slice(0,8) };
}
export async function readAndAnalyze(file: File): Promise<{ table: ParsedTable; analysis: FileAnalysis }> {
  const {kind,reason}=detectFileKind(file.name);
  if (kind === "unsupported") throw new AnalysisError(reason);
  if (!file.size) throw new AnalysisError("The file is empty. There is nothing to analyze.");
  if (file.size > MAX_FILE_BYTES) throw new AnalysisError("This file is larger than 25 MB. Use a smaller file.");
  let table:ParsedTable;
  if (kind === "xlsx") {
    try {
      const {readSheet}=await import("read-excel-file/browser");
      table=toTable(await readSheet(file)); table.sheetNote="Only the first Excel sheet is analyzed. Formulas are not recalculated; only stored cell values are available.";
    } catch(e) { if (e instanceof AnalysisError) throw e; throw new AnalysisError("This Excel file could not be opened. It may be damaged or password-protected."); }
  } else { const text=await file.text(); table=kind === "json" ? parseJson(text) : parseDelimited(text); }
  return {table,analysis:analyzeTable(table)};
}
