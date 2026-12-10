import { useEffect, useRef, useState } from "react";
import type { DragEvent, ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import {
  AlertTriangle, CheckCircle2, FileSpreadsheet, History, Lightbulb, Loader2, RotateCcw, Sparkles, Trash2, Upload, XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { ZyronShell } from "@/components/zyron-shell";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { serializeAnalysisForHistory } from "@/lib/analysis-history";
import { DataQuestions } from "@/components/data-questions";
import { analyzeSheetRelationships } from "@/lib/cross-sheet-analysis";
import { analyzeCrossSheetSummaries } from "@/lib/cross-sheet-summaries";
import {
  AnalysisError, asNumber, detectFileKind, formatNumber, isIdentifier, readAndAnalyze, type AnalyzedSheet, type Cell, type ReadAnalysisResult,
} from "@/lib/file-analysis";

export const Route = createFileRoute("/_authenticated/workspace")({
  head: () => ({
    meta: [
      { title: "Analyze a File — ZYRON" },
      { name: "description", content: "Upload a CSV, Excel or JSON file and see a full analysis on one page." },
      { property: "og:title", content: "Analyze a File — ZYRON" },
      { property: "og:description", content: "Upload a file and get clear numbers, charts, data problems and next steps." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: WorkspacePage,
});

type Status = "idle" | "ready" | "working" | "done" | "error";
type HistoryRecord = {
  id: string; file_name: string; file_type: string | null; row_count: number | null;
  created_at: string; analysis_results: Json;
};
type SavedSheetSummary = {
  name: string; rowCount: number; columnCount: number;
  columns: { name: string; type: string; sum?: number; average?: number; missing: number; distinct: number }[];
  findings: string[]; recommendations: string[];
};

const steps = ["Reading and checking the file", "Analysis complete"];

export function WorkspacePage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<ReadAnalysisResult | null>(null);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [saveStatus, setSaveStatus] = useState("");
  const [selectedHistory, setSelectedHistory] = useState<HistoryRecord | null>(null);

  async function loadHistory(reset = false) {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw new Error("Your session could not be verified. Sign in again to view saved reports.");
      const from = reset ? 0 : history.length;
      const { data, error: queryError } = await supabase.from("analyses")
        .select("id,file_name,file_type,row_count,created_at,analysis_results")
        .order("created_at", { ascending: false }).range(from, from + 9);
      if (queryError) throw queryError;
      const records = (data ?? []) as HistoryRecord[];
      setHistory((current) => reset ? records : [...current, ...records]);
      setHistoryHasMore(records.length === 10);
    } catch (e) {
      setHistoryError(e instanceof Error ? e.message : "Saved reports could not be loaded.");
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => { void loadHistory(true); }, []);

  async function saveHistory(nextFile: File, out: ReadAnalysisResult) {
    setSaveStatus("Saving private report…");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw new Error("Sign in again to save this report.");
      const payload = serializeAnalysisForHistory(out);
      const { data, error: insertError } = await supabase.from("analyses").insert({
        user_id: authData.user.id,
        file_name: nextFile.name,
        file_size_bytes: nextFile.size,
        file_type: nextFile.name.split(".").pop()?.toLowerCase() ?? null,
        row_count: payload.row_count,
        analysis_results: payload.analysis_results ?? {},
        charts: payload.charts ?? {},
        findings: payload.findings ?? {},
        recommendations: payload.recommendations ?? {},
      }).select("id,file_name,file_type,row_count,created_at,analysis_results").single();
      if (insertError) throw insertError;
      setHistory((current) => [data as HistoryRecord, ...current].slice(0, 10));
      setSelectedHistory(data as HistoryRecord);
      setSaveStatus("Report saved securely to your account.");
    } catch (e) {
      setSaveStatus("Analysis finished, but saving failed: " + (e instanceof Error ? e.message : "Unknown error"));
    }
  }

  async function deleteHistory(record: HistoryRecord) {
    if (!window.confirm("Delete the saved report “" + record.file_name + "”? This cannot be undone.")) return;
    const { error: deleteError } = await supabase.from("analyses").delete().eq("id", record.id);
    if (deleteError) { setHistoryError(deleteError.message); return; }
    setHistory((current) => current.filter((item) => item.id !== record.id));
    if (selectedHistory?.id === record.id) setSelectedHistory(null);
  }

  function pick(next: File | undefined) {
    if (!next || status === "working") return;
    setResult(null);
    setFile(next);
    const { kind, reason } = detectFileKind(next.name);
    if (kind === "unsupported") { setError(reason ?? "This file type can't be analyzed."); setStatus("error"); }
    else { setError(""); setStatus("ready"); }
  }

  async function analyze() {
    if (!file || status === "working") return;
    setStatus("working"); setError(""); setResult(null);
    try {
      setStep(0);
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const { data: usageRows, error: usageError } = await supabase.rpc("get_my_plan_usage");
      if (usageError) throw usageError;
      const usage = usageRows?.[0];
      if (!usage) throw new Error("Your subscription could not be verified. Refresh the page or contact support.");
      if (file.size > usage.max_file_size_bytes) {
        throw new Error(`This file exceeds your ${usage.plan_code.toUpperCase()} plan limit of ${sizeLabel(usage.max_file_size_bytes)}.`);
      }
      if (usage.analyses_used >= usage.monthly_limit) {
        throw new Error(`You have used all ${usage.monthly_limit} analyses in this monthly period. Upgrade your plan to continue.`);
      }
      const out = await readAndAnalyze(file);
      setStep(1);
      setResult(out); setSelectedSheetIndex(0); setStatus("done");
      void saveHistory(file, out);
    } catch (e) {
      setError(e instanceof AnalysisError ? e.message : "Something went wrong while reading this file. Please check the file and try again.");
      setStatus("error");
    }
  }

  function reset() {
    setFile(null); setResult(null); setSelectedSheetIndex(0); setError(""); setStatus("idle");
    if (inputRef.current) inputRef.current.value = "";
  }

  function onDrop(e: DragEvent) {
    e.preventDefault(); setDragging(false);
    pick(e.dataTransfer.files[0]);
  }

  const selectedSheet = result?.sheets[selectedSheetIndex] ?? result?.sheets[0];

  return (
    <ZyronShell>
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h2 className="font-display text-2xl font-semibold sm:text-3xl">Analyze a file</h2>
          <p className="mt-1 text-sm text-muted-foreground">Upload a file, click Analyze File, and scroll down to see the results.</p>
        </div>

        <Card className="border-border/80 bg-card p-5 shadow-none sm:p-6">
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-4 py-10 text-center transition-colors ${dragging ? "border-electric bg-electric/10" : "border-border"}`}
          >
            <span className="grid size-12 place-items-center rounded-md border border-electric/30 bg-electric/10 text-electric"><Upload className="size-5" /></span>
            <p className="text-sm font-medium">Drag a file here, or choose one</p>
            <p className="text-xs text-muted-foreground">CSV, Excel (.xlsx), JSON or text-based PDF · file limits depend on your plan</p>
            <input
              ref={inputRef} type="file" className="sr-only" id="file-input" aria-label="Choose a file"
              disabled={status === "working"}
              accept=".csv,.tsv,.txt,.xlsx,.xls,.json,.pdf"
              onChange={(e) => pick(e.target.files?.[0])}
            />
            <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={status === "working"}>Choose file</Button>
          </div>

          {file && (
            <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-border/70 px-4 py-3 sm:flex">
              <div className="flex min-w-0 items-center gap-3 sm:flex-1">
                <FileSpreadsheet className="size-5 shrink-0 text-electric" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{file.name}</p>
                  <p className="text-xs text-muted-foreground">{sizeLabel(file.size)}</p>
                </div>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={reset} disabled={status === "working"}><RotateCcw className="size-4" /> Clear</Button>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button type="button" className="bg-electric text-primary-foreground hover:bg-electric/90" onClick={analyze} disabled={!file || status === "working" || (status === "error" && detectFileKind(file.name).kind === "unsupported")}>
              {status === "working" ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {status === "working" ? "Analyzing…" : "Analyze File"}
            </Button>
            <p className="text-xs text-muted-foreground">Your file stays on your device. It is not uploaded or changed.</p>
          </div>

          {status === "working" && (
            <div className="mt-5 space-y-2" role="status">
              <p className="text-xs text-muted-foreground">{steps[step]}…</p>
            </div>
          )}
          {status === "error" && error && (
            <div role="alert" className="mt-5 flex items-start gap-3 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
              <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
              <div><p className="font-medium">We couldn't analyze this file</p><p className="mt-1 text-muted-foreground">{error}</p></div>
            </div>
          )}
        </Card>

        <section className="space-y-3" aria-labelledby="saved-reports-heading">
          <div className="flex items-center justify-between gap-3">
            <h3 id="saved-reports-heading" className="flex items-center gap-2 text-base font-semibold"><History className="size-4 text-electric" /> Saved reports</h3>
            <span className="text-xs text-muted-foreground">Private to your account</span>
          </div>
          <Card className="border-border/80 bg-card p-4 shadow-none sm:p-5">
            {historyLoading && history.length === 0 ? <p className="text-sm text-muted-foreground">Loading your reports…</p> :
              history.length === 0 ? <p className="text-sm text-muted-foreground">No saved reports yet. Successful analyses are saved here automatically.</p> :
              <div className="divide-y divide-border/70">
                {history.map((record) => (
                  <div key={record.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{record.file_name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{record.row_count?.toLocaleString() ?? "—"} rows · {new Date(record.created_at).toLocaleString()} · {record.file_type?.toUpperCase() ?? "FILE"}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button size="sm" variant={selectedHistory?.id === record.id ? "secondary" : "outline"} onClick={() => setSelectedHistory(record)}>{selectedHistory?.id === record.id ? "Opened" : "Open report"}</Button>
                      <Button size="sm" variant="ghost" aria-label={"Delete " + record.file_name} onClick={() => void deleteHistory(record)}><Trash2 className="size-4" /></Button>
                    </div>
                  </div>
                ))}
              </div>}
            {historyError && <p role="alert" className="mt-3 text-xs text-destructive">{historyError}</p>}
            {historyHasMore && <Button className="mt-4 w-full" variant="outline" size="sm" onClick={() => void loadHistory(false)} disabled={historyLoading}>{historyLoading ? "Loading…" : "Load more reports"}</Button>}
          </Card>
          {saveStatus && <p role="status" className="text-xs text-muted-foreground">{saveStatus}</p>}
          {selectedHistory && (
            <Card className="space-y-4 border-electric/20 bg-card p-4 shadow-none sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="text-xs uppercase tracking-wider text-electric">Saved analysis</p><h4 className="mt-1 text-lg font-semibold">{selectedHistory.file_name}</h4></div>
                <Button size="sm" variant="ghost" onClick={() => setSelectedHistory(null)}>Close report</Button>
              </div>
              {((selectedHistory.analysis_results as { sheets?: SavedSheetSummary[] })?.sheets ?? []).map((savedSheet) => (
                <div key={savedSheet.name} className="space-y-3 border-t border-border/70 pt-4">
                  <div><h5 className="text-sm font-semibold">{savedSheet.name}</h5><p className="text-xs text-muted-foreground">{savedSheet.rowCount.toLocaleString()} rows · {savedSheet.columnCount} columns</p></div>
                  <div className="overflow-x-auto"><table className="w-full min-w-[440px] text-left text-xs">
                    <thead className="text-muted-foreground"><tr><th className="py-2 pr-3">Column</th><th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Missing</th><th className="py-2 pr-3">Distinct</th><th className="py-2 pr-3">Total</th><th className="py-2">Average</th></tr></thead>
                    <tbody className="divide-y divide-border/60">{savedSheet.columns.map((column) => <tr key={column.name}><td className="py-2 pr-3 font-medium">{column.name}</td><td className="py-2 pr-3">{column.type}</td><td className="py-2 pr-3">{column.missing}</td><td className="py-2 pr-3">{column.distinct}</td><td className="py-2 pr-3">{column.sum === undefined ? "—" : formatNumber(column.sum)}</td><td className="py-2">{column.average === undefined ? "—" : formatNumber(column.average)}</td></tr>)}</tbody>
                  </table></div>
                  {savedSheet.findings.length > 0 && <div><p className="text-xs font-semibold">Findings</p><ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-muted-foreground">{savedSheet.findings.map((finding, index) => <li key={index}>{finding}</li>)}</ul></div>}
                  {savedSheet.recommendations.length > 0 && <div><p className="text-xs font-semibold">Recommendations</p><ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-muted-foreground">{savedSheet.recommendations.map((recommendation, index) => <li key={index}>{recommendation}</li>)}</ul></div>}
                </div>
              ))}
              <p className="border-t border-border/70 pt-3 text-xs text-muted-foreground">Saved report contains computed summaries only. Original file contents and preview rows were never stored.</p>
            </Card>
          )}
        </section>

        {status === "idle" && (
          <p className="py-6 text-center text-sm text-muted-foreground">No file yet. Your results will appear here.</p>
        )}

        {result && file && selectedSheet && (
          <Results
            file={file}
            sheet={selectedSheet}
            sheets={result.sheets}
            selectedSheetIndex={selectedSheetIndex}
            onSelectSheet={setSelectedSheetIndex}
          />
        )}
      </div>
    </ZyronShell>
  );
}

function sizeLabel(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`sec-${n}`} className="space-y-3">
      <h3 id={`sec-${n}`} className="flex items-center gap-3 text-base font-semibold">
        <span className="grid size-6 place-items-center rounded-full bg-electric/15 text-xs text-electric">{n}</span>{title}
      </h3>
      <Card className="border-border/80 bg-card p-4 shadow-none sm:p-5">{children}</Card>
    </section>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0 rounded-md border border-border/70 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 truncate font-display text-xl font-semibold">{value}</p>
      {note && <p className="mt-0.5 truncate text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

const showCell = (c: Cell) => (c === null ? "—" : c instanceof Date ? c.toISOString().slice(0, 10) : String(c));
const trendConfig = { value: { label: "Total", color: "var(--color-electric)" } } satisfies ChartConfig;
const barConfig = { count: { label: "Rows", color: "var(--color-cyan)" } } satisfies ChartConfig;

function Results({
  file,
  sheet,
  sheets,
  selectedSheetIndex,
  onSelectSheet,
}: {
  file: File;
  sheet: AnalyzedSheet;
  sheets: AnalyzedSheet[];
  selectedSheetIndex: number;
  onSelectSheet: (index: number) => void;
}) {
  const { table, analysis: a } = sheet;
  const numeric = a.columns.filter((c) => c.type === "number");
  const filledPct = a.totalCells ? Math.round(((a.totalCells - a.missingCells) / a.totalCells) * 100) : 0;
  const autoTrendCharts = (() => {
    const dateColumn = a.columns.find((column) => column.type === "date");
    if (!dateColumn) return [];
    const dateIndex = table.headers.indexOf(dateColumn.name);
    const parsedDates = table.rows.map((row) => {
      const raw = row[dateIndex];
      const date = raw instanceof Date ? raw : raw == null ? null : new Date(String(raw));
      return date && Number.isFinite(date.getTime()) ? date : null;
    });
    const dates = parsedDates.filter((date): date is Date => date !== null);
    if (dates.length < 2) return [];
    const first = dates.reduce((min, date) => Math.min(min, date.getTime()), Number.POSITIVE_INFINITY);
    const last = dates.reduce((max, date) => Math.max(max, date.getTime()), Number.NEGATIVE_INFINITY);
    const spanDays = (last - first) / 86400000;
    const grain = spanDays > 180 ? "month" : spanDays > 45 ? "week" : "day";
    const measures = numeric.filter((column) => column.sum !== undefined && column.name !== a.trend?.valueColumn).slice(0, 8);
    return measures.map((measure) => {
      const measureIndex = table.headers.indexOf(measure.name);
      const groups = new Map<string, number>();
      table.rows.forEach((row, index) => {
        const date = parsedDates[index];
        const value = asNumber(row[measureIndex]);
        if (!date || value === null) return;
        let period: string;
        if (grain === "month") period = date.toISOString().slice(0, 7);
        else if (grain === "week") {
          const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
          monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
          period = monday.toISOString().slice(0, 10);
        } else period = date.toISOString().slice(0, 10);
        groups.set(period, (groups.get(period) ?? 0) + value);
      });
      return { measure: measure.name, grain, data: [...groups].sort((left, right) => left[0].localeCompare(right[0])).map(([period, value]) => ({ period, value })) };
    }).filter((chart) => chart.data.length >= 2).slice(0, 8);
  })();
  const autoGroupCharts = (() => {
    const dimensions = a.columns.filter((column) => column.type === "text" && !isIdentifier(column.name) && column.distinct >= 2 && column.distinct <= 20).slice(0, 5);
    const measures = numeric.filter((column) => column.sum !== undefined).slice(0, 8);
    const charts: { dimension: string; measure: string; data: { value: string; total: number; rows: number }[] }[] = [];
    for (const dimension of dimensions) {
      const dimensionIndex = table.headers.indexOf(dimension.name);
      for (const measure of measures) {
        const measureIndex = table.headers.indexOf(measure.name);
        const groups = new Map<string, { total: number; rows: number }>();
        for (const row of table.rows) {
          const rawLabel = row[dimensionIndex];
          if (rawLabel == null || String(rawLabel).trim() === "") continue;
          const value = asNumber(row[measureIndex]);
          if (value === null) continue;
          const label = String(rawLabel).trim();
          const current = groups.get(label) ?? { total: 0, rows: 0 };
          current.total += value;
          current.rows++;
          groups.set(label, current);
        }
        const data = [...groups].map(([value, result]) => ({ value, ...result })).sort((left, right) => right.total - left.total).slice(0, 10);
        if (data.length >= 2) charts.push({ dimension: dimension.name, measure: measure.name, data });
      }
    }
    return charts.slice(0, 8);
  })();
  const relationships = analyzeSheetRelationships(sheets);
  const crossSheetSummaries = analyzeCrossSheetSummaries(sheets);

  return (
    <div className="space-y-8 pb-10" data-testid="analysis-results">
      <div role="status" className="flex items-center gap-2 rounded-md border border-positive/30 bg-positive/10 px-4 py-3 text-sm text-positive">
        <CheckCircle2 className="size-4" /> Analysis complete. All results below come from your file.
      </div>

      {sheets.length > 1 && (
        <Section n={0} title="Worksheets">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Workbook worksheets">
            {sheets.map((item, index) => (
              <button
                key={item.name}
                type="button"
                role="tab"
                aria-selected={selectedSheetIndex === index}
                onClick={() => onSelectSheet(index)}
                className={`rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                  selectedSheetIndex === index
                    ? "border-electric/50 bg-electric/10 text-electric"
                    : "border-border/70 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                }`}
              >
                <span className="block font-medium">{item.name}</span>
                <span className="text-xs opacity-75">{item.analysis.rowCount.toLocaleString()} rows · {item.analysis.columnCount} columns</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Each worksheet is analyzed independently. Select a worksheet to inspect its own metrics and data quality.</p>
        </Section>
      )}

      {sheets.length > 1 && (
        <Section n={0} title="Cross-worksheet intelligence">
          {relationships.length === 0 ? (
            <p className="text-sm text-muted-foreground">No shared, clearly identified key columns were found. ZYRON will not guess relationships from similar-looking text.</p>
          ) : (
            <div className="space-y-3">
              {relationships.map((relationship) => (
                <div key={`${relationship.leftSheet}-${relationship.rightSheet}-${relationship.leftColumn}`} className="rounded-md border border-border/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">{relationship.leftSheet}.{relationship.leftColumn} ↔ {relationship.rightSheet}.{relationship.rightColumn}</p>
                    <Badge variant={relationship.validated ? "default" : "outline"}>{relationship.validated ? "Validated unique-key match" : "Review relationship"}</Badge>
                  </div>
                  <div className="mt-3 grid gap-2 text-xs sm:grid-cols-4">
                    <div><span className="text-muted-foreground">Matched keys</span><p className="mt-1 text-base font-semibold">{relationship.matchedKeys.toLocaleString()}</p></div>
                    <div><span className="text-muted-foreground">Unmatched left keys</span><p className="mt-1 text-base font-semibold">{relationship.unmatchedLeftKeys.toLocaleString()}</p></div>
                    <div><span className="text-muted-foreground">Unmatched right keys</span><p className="mt-1 text-base font-semibold">{relationship.unmatchedRightKeys.toLocaleString()}</p></div>
                    <div><span className="text-muted-foreground">Duplicate keys (left / right)</span><p className="mt-1 text-base font-semibold">{relationship.duplicateLeftKeys.toLocaleString()} / {relationship.duplicateRightKeys.toLocaleString()}</p></div>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">Key counts are based on distinct non-empty values. No source rows are changed or merged.</p>
                </div>
              ))}
            </div>
          )}
        </Section>
      )}

      {crossSheetSummaries.length > 0 && (
        <Section n={0} title="Cross-sheet business summaries">
          <p className="mb-3 text-xs text-muted-foreground">Calculated only from complete many-to-one key relationships. Identifier columns are excluded from numeric totals. Source worksheets remain unchanged.</p>
          <div className="space-y-4">
            {crossSheetSummaries.map((summary) => (
              <div key={summary.leftSheet + summary.rightSheet + summary.dimension} className="rounded-md border border-border/70 p-3">
                <p className="text-sm font-medium">{summary.rightSheet} grouped by {summary.leftSheet}.{summary.dimension}</p>
                <p className="mt-1 text-xs text-muted-foreground">Join: {summary.leftSheet}.{summary.key} → {summary.rightSheet}.{summary.key}</p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[420px] text-left text-xs">
                    <thead className="text-muted-foreground"><tr><th className="py-2 pr-3">Group</th><th className="py-2 pr-3">Rows</th>{summary.measures.map((measure) => <th key={measure} className="py-2 pr-3">{measure} total</th>)}</tr></thead>
                    <tbody className="divide-y divide-border/60">
                      {summary.groups.slice(0, 10).map((group) => (
                        <tr key={group.value}>
                          <td className="py-2 pr-3 font-medium">{group.value}</td><td className="py-2 pr-3">{group.rows.toLocaleString()}</td>
                          {summary.measures.map((measure) => {
                            const total = group.totals.find((item) => item.measure === measure);
                            return <td key={measure} className="py-2 pr-3">{total && total.validValues ? formatNumber(total.sum) : "—"}</td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {summary.groups.length > 10 && <p className="mt-2 text-xs text-muted-foreground">Showing 10 of {summary.groups.length.toLocaleString()} groups. Totals and rankings use every group.</p>}
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section n={1} title="File overview">
        <div className="grid gap-3 sm:grid-cols-4">
          <Stat label="File name" value={file.name} />
          <Stat label="Type" value={file.name.split(".").pop()?.toUpperCase() ?? "—"} />
          <Stat label="Size" value={sizeLabel(file.size)} />
          <Stat label="Rows × columns" value={`${a.rowCount.toLocaleString()} × ${a.columnCount}`} />
        </div>
        {table.sheetNote && <p className="mt-3 text-xs text-muted-foreground">{table.sheetNote}</p>}
      </Section>

      <Section n={2} title="Data summary">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-muted-foreground"><tr><th className="py-2 pr-3 font-medium">Column</th><th className="py-2 pr-3 font-medium">Type</th><th className="py-2 pr-3 font-medium">Filled</th><th className="py-2 pr-3 font-medium">Missing</th><th className="py-2 font-medium">Different values</th></tr></thead>
            <tbody className="divide-y divide-border/60">
              {a.columns.map((c) => (
                <tr key={c.name}><td className="py-2 pr-3 font-medium">{c.name}</td><td className="py-2 pr-3"><Badge variant="outline">{c.type}</Badge></td><td className="py-2 pr-3">{c.filled.toLocaleString()}</td><td className={`py-2 pr-3 ${c.missing ? "text-warning" : ""}`}>{c.missing.toLocaleString()}</td><td className="py-2">{c.distinct.toLocaleString()}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mb-2 mt-5 text-xs font-medium text-muted-foreground">First {a.previewRows.length} rows</p>
        <div className="overflow-x-auto rounded-md border border-border/70">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/40"><tr>{table.headers.map((h) => <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-border/60">
              {a.previewRows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="max-w-[220px] truncate whitespace-nowrap px-3 py-2">{showCell(c)}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      </Section>

      <Section n={3} title="Key numbers">
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Rows" value={a.rowCount.toLocaleString()} />
          <Stat label="Number columns" value={String(numeric.length)} />
          <Stat label="Cells filled in" value={`${filledPct}%`} note={`${a.missingCells.toLocaleString()} empty cells`} />
        </div>
        {numeric.length > 0 ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {numeric.map((c) => (
              <div key={c.name} className="rounded-md border border-border/70 p-3">
                <p className="truncate text-sm font-medium">{c.name}</p>
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  <dt className="text-muted-foreground">Total</dt><dd className="break-words text-right">{c.sum === undefined ? "—" : formatNumber(c.sum)}</dd>
                  <dt className="text-muted-foreground">Average</dt><dd className="break-words text-right">{c.average === undefined ? "—" : formatNumber(c.average)}</dd>
                  <dt className="text-muted-foreground">Median</dt><dd className="break-words text-right">{c.median === undefined ? "—" : formatNumber(c.median)}</dd>
                  <dt className="text-muted-foreground">Lowest</dt><dd className="break-words text-right">{c.min === undefined ? "—" : formatNumber(c.min)}</dd>
                  <dt className="text-muted-foreground">Highest</dt><dd className="break-words text-right">{c.max === undefined ? "—" : formatNumber(c.max)}</dd>
                  <dt className="text-muted-foreground">Std. deviation</dt><dd className="break-words text-right">{c.standardDeviation === undefined ? "—" : formatNumber(c.standardDeviation)}</dd>
                  <dt className="text-muted-foreground">Numeric values</dt><dd className="text-right">{c.numericCount}</dd>
                  <dt className="text-muted-foreground">Unusual values</dt><dd className="text-right">{c.outliers ?? 0}</dd>
                </dl>
              </div>
            ))}
          </div>
        ) : <p className="mt-4 text-sm text-muted-foreground">This file has no number columns, so there are no totals or averages.</p>}
      </Section>

      <Section n={4} title="Charts and trends">
        {!a.trend && !a.categoryChart && autoTrendCharts.length === 0 && autoGroupCharts.length === 0 && <p className="text-sm text-muted-foreground">No chartable relationships were found in this file. Charts require numeric measures or repeated categories.</p>}
        <div className="space-y-6">
          {a.trend && (
            <div>
              <p className="text-sm font-medium">Total “{a.trend.valueColumn}” over time</p>
              <p className="text-xs text-muted-foreground">Grouped by “{a.trend.dateColumn}”</p>
              <ChartContainer config={trendConfig} className="mt-3 aspect-auto h-[260px] w-full">
                <LineChart data={a.trend.points} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
                  <XAxis dataKey="period" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                  <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickFormatter={(v: number) => formatNumber(v)} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Line type="monotone" dataKey="value" stroke="var(--color-electric)" strokeWidth={2.5} dot={a.trend.points.length < 40} />
                </LineChart>
              </ChartContainer>
            </div>
          )}
          {autoTrendCharts.map((chart) => (
            <div key={"trend:" + chart.measure}>
              <p className="text-sm font-medium">{chart.measure} over time</p>
              <p className="text-xs text-muted-foreground">Grouped by {chart.grain} · derived from the detected date column</p>
              <ChartContainer config={{ value: { label: chart.measure, color: "var(--color-electric)" } } satisfies ChartConfig} className="mt-3 aspect-auto h-[260px] w-full">
                <LineChart data={chart.data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
                  <XAxis dataKey="period" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                  <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickFormatter={(value: number) => formatNumber(value)} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Line type="monotone" dataKey="value" stroke="var(--color-electric)" strokeWidth={2.5} dot={chart.data.length < 40} />
                </LineChart>
              </ChartContainer>
            </div>
          ))}
          {autoGroupCharts.map((chart) => (
            <div key={chart.dimension + ":" + chart.measure}>
              <p className="text-sm font-medium">{chart.measure} by {chart.dimension}</p>
              <p className="text-xs text-muted-foreground">Sum across all matching records · top 10 groups</p>
              <ChartContainer config={{ total: { label: chart.measure, color: "var(--color-electric)" } } satisfies ChartConfig} className="mt-3 aspect-auto h-[260px] w-full">
                <BarChart data={chart.data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
                  <XAxis dataKey="value" tickLine={false} axisLine={false} interval={0} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                  <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickFormatter={(value: number) => formatNumber(value)} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="total" fill="var(--color-electric)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            </div>
          ))}
          {a.categoryChart && (
            <div>
              <p className="text-sm font-medium">Most common values in “{a.categoryChart.column}”</p>
              <ChartContainer config={barConfig} className="mt-3 aspect-auto h-[260px] w-full">
                <BarChart data={a.categoryChart.values} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
                  <XAxis dataKey="value" tickLine={false} axisLine={false} interval={0} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                  <YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="count" fill="var(--color-cyan)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            </div>
          )}
        </div>
      </Section>

      <Section n={5} title="Data quality issues">
        {a.issues.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-positive"><CheckCircle2 className="size-4" /> No problems found.</p>
        ) : (
          <ul className="space-y-2">
            {a.issues.map((i, k) => (
              <li key={k} className="flex items-start gap-3 text-sm">
                <AlertTriangle className={`mt-0.5 size-4 shrink-0 ${i.level === "high" ? "text-destructive" : i.level === "medium" ? "text-warning" : "text-muted-foreground"}`} />
                <span><span className="mr-2 text-xs uppercase text-muted-foreground">{i.level}</span>{i.text}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section n={6} title="Important findings">
        <ul className="list-disc space-y-2 pl-5 text-sm">{a.findings.map((f, k) => <li key={k}>{f}</li>)}</ul>
      </Section>

      <Section n={7} title="Recommendations">
        <ul className="space-y-2">{a.recommendations.map((r, k) => <li key={k} className="flex items-start gap-3 text-sm"><Lightbulb className="mt-0.5 size-4 shrink-0 text-violet" />{r}</li>)}</ul>
        <p className="mt-4 text-xs text-muted-foreground">These tips come from simple checks on your file, not from AI.</p>
      </Section>

      <Section n={8} title="Correlations">
        {a.correlations.length ? <ul className="space-y-2 text-sm">{a.correlations.map((c) => <li key={`${c.left}-${c.right}`} className="break-words">{c.left} ↔ {c.right}: <strong>{c.coefficient.toFixed(3)}</strong> · {c.pairs} complete pairs</li>)}</ul> : <p className="text-sm text-muted-foreground">No supported correlation: two varying numeric columns and three complete pairs are required.</p>}
        <p className="mt-3 text-xs text-muted-foreground">Pearson correlation measures linear association, not cause and effect. Small samples are unreliable.</p>
      </Section>
      <Section n={9} title="Analysis limits">
        <ul className="list-disc space-y-2 pl-5 text-xs text-muted-foreground">{a.limitations.map((limit) => <li key={limit}>{limit}</li>)}</ul>
      </Section>
      <Section n={10} title="Ask about your data">
        <DataQuestions key={file.name + file.lastModified} analysis={a} sheets={sheets} />
      </Section>
    </div>
  );
}
