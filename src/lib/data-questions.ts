import { formatNumber, type FileAnalysis } from "@/lib/file-analysis";

export interface DataAnswer { supported: boolean; text: string; }

function clean(value: string): string {
  return value.normalize("NFKC").toLowerCase()
    .replace(/[\u0640\u064b-\u065f\u0670]/g, "")
    .replace(/[\u0649]/g, "ي")
    .replace(/[\u0623\uإ\uآ]/g, "ا")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function normalizeQuestion(value: string): string {
  let q = clean(value);
  const aliases: Array<[RegExp, string]> = [
    [/(توقع|تنبؤ|تنبأ|توقعات|الشهر القادم|بكره|غدا|غداً)/g, " forecast "],
    [/(اجمالي|مجموع|احسب|جمع)/g, " total "],
    [/(متوسط|معدل)/g, " average "],
    [/(وسيط)/g, " median "],
    [/(اعلى|اكبر|اقصى)/g, " maximum "],
    [/(اقل|اصغر|ادنى)/g, " minimum "],
    [/(اتجاه|اتجاهات|تطور|على مدار الوقت|عبر الزمن)/g, " trend "],
    [/(ارتباط|العلاقه|علاقة)/g, " correlation "],
    [/(ناقص|ناقصة|مفقود|مفقودة|فارغ|فارغة|خالي)/g, " missing "],
    [/(مكرر|مكررة|تكرار|تكرارات)/g, " duplicate "],
    [/(شاذ|شاذة|متطرف|متطرفة|غير طبيعي|غير طبيعية)/g, " outlier "],
    [/(صفوف|سجلات|عدد السجلات)/g, " rows "],
    [/(اعمدة|حقول)/g, " columns "],
    [/(انواع|هيكل)/g, " schema "],
    [/(توصيات|اقتراحات|الخطوات التالية)/g, " recommendations "],
  ];
  for (const [pattern, replacement] of aliases) q = q.replace(pattern, replacement);
  return q.replace(/\s+/g, " ").trim();
}

// Restricted deterministic intent matching, not an AI model. Unknown questions are never guessed.
export function answerDataQuestion(question: string, a: FileAnalysis): DataAnswer {
  const q = normalizeQuestion(question);
  const raw = clean(question);
  const answer = (text: string): DataAnswer => ({ supported: true, text });
  const unsupported = (text: string): DataAnswer => ({ supported: false, text });
  if (!q) return unsupported("Enter a question about this file.");
  if (/\b(forecast|predict|why|cause|tomorrow|next month)\b/.test(q))
    return unsupported("This analysis cannot support predictions or causal explanations. No AI provider is connected, and the file alone does not establish why something happened.");
  if (/\b(for|where|when|only|excluding|without|between|greater|less|above|below|filter|group|by|if|before|after|حسب|لكل|بين|باستثناء|فقط)\b/.test(q))
    return unsupported("Filtered or grouped questions are not supported by local chat. No calculation has been guessed; use the full-file statistics shown above.");
  if (/\b(recommend|recommendations|next steps)\b/.test(q)) return answer(a.recommendations.join("\n"));
  if (/\b(correlation|correlations|correlated)\b/.test(q)) return a.correlations.length
    ? answer(a.correlations.map((c) => `${c.left} ↔ ${c.right}: Pearson r = ${c.coefficient.toFixed(3)}, ${c.pairs} complete pairs. Correlation is not causation.`).join("\n"))
    : unsupported("No correlation can be calculated. Two varying numeric columns and at least three complete pairs are required.");
  if (/\b(trend|trends|over time)\b/.test(q)) return a.trend
    ? answer(`Totals for ${a.trend.valueColumn}, grouped by ${a.trend.dateColumn}:\n${a.trend.points.map((p) => `${p.period}: ${formatNumber(p.value)}`).join("\n")}`)
    : unsupported("No time trend is supported by this file. A valid date column, numeric measure, and at least two periods are needed.");
  const matched = a.columns.filter((c) => {
    const name = clean(c.name);
    return name.length > 0 && (raw.includes(name) || q.includes(name));
  });
  if (/\b(missing|empty|null)\b/.test(q)) return answer(matched.length
    ? matched.map((c) => `${c.name}: ${c.missing} missing values out of ${a.rowCount} rows.`).join("\n")
    : `${a.missingCells} missing cells out of ${a.totalCells}; ${a.emptyRows} completely empty rows.`);
  if (/\b(duplicate|duplicates|duplicated)\b/.test(q)) return answer(`${a.duplicateRows} exact duplicate rows. Totals include duplicates; the file was not changed.`);
  if (/\b(outlier|outliers|unusual|anomalies)\b/.test(q)) {
    const columns = (matched.length ? matched : a.columns).filter((c) => c.type === "number");
    if (!columns.length) return unsupported("No numeric columns support an unusual-value check.");
    return answer(columns.map((c) => `${c.name}: ${c.outliers ?? 0} unusual values using 1.5×IQR${c.outlierExamples?.length ? `; data-row examples: ${c.outlierExamples.map((e) => `${e.row} (${formatNumber(e.value)})`).join(", ")}` : ""}. At least four numbers are required; a flag is not proof of an error.`).join("\n"));
  }
  if (/\b(total|sum|average|mean|median|min|minimum|max|maximum|highest|lowest|statistics)\b/.test(q)) {
    if (matched.length !== 1) return unsupported("Name exactly one column for this calculation so I do not guess which measure you mean.");
    const c = matched[0];
    if (!c || c.type !== "number") return unsupported("That column is not numeric. Totals and averages are unsupported; identifiers are not treated as measures.");
    const operation = /\b(average|mean)\b/.test(q) ? "average" : /\bmedian\b/.test(q) ? "median" : /\b(min|minimum|lowest)\b/.test(q) ? "min" : /\b(max|maximum|highest)\b/.test(q) ? "max" : "sum";
    const value = c[operation];
    if (value === undefined || !Number.isFinite(value)) return unsupported("This calculation is unavailable for the selected column.");
    return answer(`${c.name} — ${operation === "sum" ? "total" : operation}: ${formatNumber(value)} from ${c.numericCount} numeric values. Missing or invalid values are excluded; duplicates are included.`);
  }
  if (/\b(rows|records)\b/.test(q)) return answer(`This file contains ${a.rowCount} data rows, including ${a.emptyRows} empty rows and ${a.duplicateRows} duplicate rows.`);
  if (/\b(columns|types|schema)\b/.test(q)) return answer(a.columns.map((c) => `${c.name}: ${c.type}`).join("\n"));
  return unsupported("This question is not supported by the local calculation engine. Generative AI needs an authorized provider and secure server connection; no AI response has been simulated.");
}
