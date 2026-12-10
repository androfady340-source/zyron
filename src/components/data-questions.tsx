import { useState, type FormEvent } from "react";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { answerDataQuestion, answerCrossSheetQuestion } from "@/lib/data-questions";
import type { AnalyzedSheet, FileAnalysis } from "@/lib/file-analysis";

type AnswerMessage = { question: string; answer: string; source: "ai" | "local" | "unsupported" };

function sampleRows(rows: (string | number | boolean | Date | null)[][], count = 24) {
  if (rows.length <= count) return rows.map((row) => row.slice(0, 40));
  return Array.from({ length: count }, (_, index) => rows[Math.round(index * (rows.length - 1) / (count - 1))] ?? []).map((row) => row.slice(0, 40));
}

function compactAnalysis(analysis: FileAnalysis) {
  return {
    rowCount: analysis.rowCount,
    columnCount: analysis.columnCount,
    columns: analysis.columns.map(({ name, type, filled, missing, distinct, sum, average, min, max, median, firstDate, lastDate, topValues }) => ({
      name, type, filled, missing, distinct, sum, average, min, max, median, firstDate, lastDate,
      topValues: topValues?.slice(0, 8),
    })),
    findings: analysis.findings.slice(0, 12),
    recommendations: analysis.recommendations.slice(0, 8),
    issues: analysis.issues.slice(0, 10),
    trend: analysis.trend ? { ...analysis.trend, points: analysis.trend.points.slice(0, 24) } : null,
    comparisons: analysis.comparisons.slice(0, 8).map((item) => ({ ...item, groups: item.groups.slice(0, 10) })),
    correlations: analysis.correlations.slice(0, 8),
    previewRows: analysis.previewRows.slice(0, 8),
  };
}

export function DataQuestions({ analysis, sheets = [] }: { analysis: FileAnalysis; sheets?: AnalyzedSheet[] }) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<AnswerMessage[]>([]);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [asking, setAsking] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const prompt = question.trim();
    if (!prompt || asking) return;
    setQuestion("");
    setAsking(true);
    const crossSheet = sheets.length > 1 ? answerCrossSheetQuestion(prompt, sheets) : { supported: false, text: "" };
    const local = crossSheet.supported ? crossSheet : answerDataQuestion(prompt, analysis);

    if (aiEnabled) {
      const dataset = sheets.length > 1
        ? { sheets: sheets.slice(0, 12).map((sheet) => ({ name: sheet.name, ...compactAnalysis(sheet.analysis), sampleRows: sampleRows(sheet.table.rows, 18) })) }
        : compactAnalysis(analysis);
      const { data, error } = await supabase.functions.invoke("zyron-ai-analyst", { body: { question: prompt, dataset } });
      if (!error && typeof data?.answer === "string") {
        setMessages((previous) => [...previous, { question: prompt, answer: data.answer, source: "ai" as const }].slice(-20));
        setAsking(false);
        return;
      }
      const detail = data?.error || error?.message || "AI service is unavailable.";
      setMessages((previous) => [...previous, {
        question: prompt,
        answer: local.supported ? `${local.text}\n\nAI service unavailable (${detail}). Showing the verified local calculation instead.` : `AI service unavailable: ${detail}\n\nThis question is not covered by the available local calculations.`,
        source: local.supported ? "local" as const : "unsupported" as const,
      }].slice(-20));
    } else {
      setMessages((previous) => [...previous, {
        question: prompt,
        answer: local.text || "This question needs the AI analyst. Enable AI analysis to send the summarized analysis context to the configured provider.",
        source: local.supported ? "local" as const : "unsupported" as const,
      }].slice(-20));
    }
    setAsking(false);
  }

  return (
    <div className="space-y-4">
      <label className="flex items-start gap-2 rounded-md border border-border/70 p-3 text-xs text-muted-foreground">
        <input type="checkbox" checked={aiEnabled} onChange={(event) => setAiEnabled(event.target.checked)} className="mt-0.5" />
        <span><strong className="text-foreground">Enable AI analyst.</strong> When enabled, ZYRON sends analysis summaries and up to 18 representative sample rows per sheet to the configured AI provider. Raw files are not uploaded.</span>
      </label>
      {!aiEnabled && <p className="text-xs text-muted-foreground">AI sharing is off. Questions use verified calculations in your browser.</p>}
      <div role="log" aria-label="Data question answers" aria-live="polite" className="max-h-[420px] space-y-4 overflow-y-auto">
        {messages.map((message, index) => (
          <div key={index} className="space-y-2 border-b border-border/60 pb-4 text-sm">
            <p className="break-words font-medium">{message.question}</p>
            <p className="text-xs text-muted-foreground">{message.source === "ai" ? "ZYRON AI analyst" : message.source === "local" ? "Verified local calculation" : "Analysis unavailable"}</p>
            <p className="whitespace-pre-wrap break-words text-muted-foreground">{message.answer}</p>
          </div>
        ))}
      </div>
      <form onSubmit={submit} className="flex min-w-0 gap-2">
        <Input value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={1000} aria-label="Question about your data" placeholder="What is the average of revenue?" className="min-w-0 flex-1" />
        <Button type="submit" size="icon" disabled={!question.trim() || asking} aria-label="Ask data question" title="Ask data question">
          {asking ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </Button>
      </form>
    </div>
  );
}
