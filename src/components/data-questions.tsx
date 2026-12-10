import { useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { answerDataQuestion } from "@/lib/data-questions";
import type { AnalyzedSheet, FileAnalysis } from "@/lib/file-analysis";
import { answerCrossSheetQuestion } from "@/lib/data-questions";

export function DataQuestions({ analysis, sheets = [] }: { analysis: FileAnalysis; sheets?: AnalyzedSheet[] }) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<{ question: string; answer: string; supported: boolean }[]>([]);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!question.trim()) return;
    const crossSheet = sheets.length > 1 ? answerCrossSheetQuestion(question, sheets) : { supported: false, text: "" };
    const result = crossSheet.supported ? crossSheet : answerDataQuestion(question, analysis);
    setMessages((previous) => [...previous, { question: question.trim(), answer: result.text, supported: result.supported }].slice(-20));
    setQuestion("");
  }
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">AI provider not connected. Answers below are verified local calculations, not AI-generated responses.</p>
      <div role="log" aria-label="Data question answers" aria-live="polite" className="max-h-[420px] space-y-4 overflow-y-auto">
        {messages.map((message, index) => (
          <div key={index} className="space-y-2 border-b border-border/60 pb-4 text-sm">
            <p className="break-words font-medium">{message.question}</p>
            <p className="text-xs text-muted-foreground">{message.supported ? "Verified calculation" : "Unsupported analysis"}</p>
            <p className="whitespace-pre-wrap break-words text-muted-foreground">{message.answer}</p>
          </div>
        ))}
      </div>
      <form onSubmit={submit} className="flex min-w-0 gap-2">
        <Input value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={1000} aria-label="Question about your data" placeholder="What is the average of revenue?" className="min-w-0 flex-1" />
        <Button type="submit" size="icon" disabled={!question.trim()} aria-label="Ask data question" title="Ask data question"><Send className="size-4" /></Button>
      </form>
    </div>
  );
}