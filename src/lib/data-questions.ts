import { formatNumber, type AnalyzedSheet, type FileAnalysis } from "@/lib/file-analysis";
import { analyzeCrossSheetSummaries } from "@/lib/cross-sheet-summaries";

export interface DataAnswer { supported: boolean; text: string; }

function clean(value: string): string {
  return value.normalize("NFKC").toLowerCase()
    .replace(/\u0640/g, "")
    .replace(/\p{M}/gu, "")
    .replace(/[\u0649]/g, "ي")
    .replace(/[أإآ]/g, "ا")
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

/** Answers only explicit grouped-measure questions supported by a complete validated cross-sheet join. */
export function answerCrossSheetQuestion(question: string, sheets: AnalyzedSheet[]): DataAnswer {
  const q = clean(question);
  const summaries = analyzeCrossSheetSummaries(sheets);
  if (!summaries.length) return { supported: false, text: "No complete, unambiguous many-to-one worksheet relationship supports a cross-sheet calculation." };
  const wantsAggregate = /(total|sum|اجمالي|مجموع|ايراد|ايرادات|مبيعات|مبلغ)/.test(q);
  const wantsHigh = /(highest|maximum|top|most|اعلي|اكبر|اكثر)/.test(q);
  const wantsLow = /(lowest|minimum|اقل|اصغر|ادني)/.test(q);
  if (!wantsAggregate && !wantsHigh && !wantsLow) return { supported: false, text: "Supported cross-sheet questions must request a total, highest group, or lowest group." };
  const measureIntent = /(outstanding|receivable|balance due|unpaid|amount due|مستحق|متبقي|غير مدفوع|رصيد مستحق)/.test(q) ? "outstanding"
    : /(collected|payments received|paid amount|payment|collection|تحصيل|مدفوعات|المدفوع|المحصل)/.test(q) ? "collected"
    : /(credit limit|حد\\s+(?:ال)?ائتمان(?:ي)?)/.test(q) ? "credit"
    : /(transaction value|transaction amount|transaction total|قيمة المعاملة|قيمة العملية|قيمة الصفقة)/.test(q) ? "transaction"
    : /(gross|اجمالية|الاجمالية)/.test(q) ? "gross_revenue"
    : /(net|صافية|الصافية)/.test(q) ? "net_revenue"
    : /(revenue|sales|ايراد|ايرادات|مبيعات)/.test(q) ? "revenue" : "";
  if (!measureIntent) return { supported: false, text: "Specify the measure: revenue, collected payments, outstanding balance, credit limit, or transaction value." };
  const measurePatterns: Record<string, RegExp> = {
    outstanding: /(outstanding|receivable|balance due|due amount|unpaid|مستحق|متبقي|غير مدفوع|رصيد)/,
    collected: /(collected|payment|paid amount|amount paid|received amount|collection|تحصيل|مدفوعات|المحصل|المدفوع)/,
    credit: /(credit limit|limit credit|حد\s+(?:ال)?ائتمان(?:ي)?)/,
    transaction: /(transaction value|transaction amount|transaction total|قيمة\s+(?:ال)?معاملة|قيمة\s+(?:ال)?عملية|قيمة\s+(?:ال)?صفقة)/,
    gross_revenue: /(gross revenue|gross sales|مبيعات\s+اجمالية|ايرادات\s+اجمالية|الايرادات\s+الاجمالية)/,
    net_revenue: /(net revenue|net sales|مبيعات\s+صافية|ايرادات\s+صافية|الايرادات\s+الصافية)/,
    revenue: /(revenue|sales|مبيعات|ايراد|ايرادات)/,
  };
  const allMeasures = summaries.flatMap((summary) => summary.measures.map((measure) => ({ summary, measure })));
  const grossNetAmbiguous = measureIntent === "revenue"
    && allMeasures.some(({ measure }) => measurePatterns.gross_revenue.test(clean(measure)))
    && allMeasures.some(({ measure }) => measurePatterns.net_revenue.test(clean(measure)));
  if (grossNetAmbiguous) return { supported: false, text: "Both gross and net revenue columns exist. Specify gross revenue or net revenue; they will not be combined or chosen automatically." };
  const metric = allMeasures.filter(({ measure }) => measurePatterns[measureIntent]?.test(clean(measure)) ?? false);
  if (!metric.length) return { supported: false, text: "No column explicitly matching the requested measure exists in the related worksheets. A different financial field will not be substituted." };
  const dimensionHint = /(country|nation|بلد|دوله|دولة|الدوله|الدولة)/.test(q) ? "country"
    : /(region|منطقه|منطقة|اقليم|إقليم)/.test(q) ? "region"
    : /(product|منتج|صنف)/.test(q) ? "product"
    : /(customer|client|عميل|عملاء)/.test(q) ? "customer" : "";
  const choices = metric.filter(({ summary }) => {
    if (!dimensionHint) return false;
    const dimension = clean(summary.dimension);
    const left = clean(summary.leftSheet);
    if (dimensionHint === "country") return /(country|nation|بلد|دوله)/.test(dimension);
    if (dimensionHint === "region") return /(region|area|منطقه|اقليم)/.test(dimension);
    if (dimensionHint === "product") return /(product|item|منتج|صنف)/.test(dimension) || /(product|item)/.test(left);
    return /(customer|client|عميل)/.test(dimension) || /(customer|client|عميل)/.test(left);
  });
  if (!dimensionHint) return { supported: false, text: "Specify the grouping dimension (customer, country, region, or product) so the engine does not guess." };
  if (!choices.length) return { supported: false, text: "The requested grouping dimension is not available in the validated worksheet relationships." };

  const selected = choices[0];
  if (!selected) return { supported: false, text: "No compatible measure was found." };
  const groups = selected.summary.groups.map((group) => ({
    ...group, amount: group.totals.find((total) => total.measure === selected.measure),
  })).filter((group) => group.amount && group.amount.validValues > 0);
  if (!groups.length) return { supported: false, text: "No valid numeric values were available for this grouped calculation." };
  if (wantsHigh || wantsLow) {
    groups.sort((a, b) => (a.amount?.sum ?? 0) - (b.amount?.sum ?? 0));
    const group = wantsHigh ? groups.at(-1) : groups[0];
    if (!group?.amount) return { supported: false, text: "The requested ranking could not be calculated." };
    return { supported: true, text: `${group.value} has the ${wantsHigh ? "highest" : "lowest"} ${selected.measure}: ${formatNumber(group.amount.sum)} across ${group.rows} related records. This is a deterministic local aggregation, not an AI-generated answer.` };
  }
  const grandTotal = selected.summary.grandTotals.find((item) => item.measure === selected.measure);
  const total = grandTotal?.sum ?? 0;
  return { supported: true, text: `Total ${selected.measure} across all ${dimensionHint} groups: ${formatNumber(total)} from ${grandTotal?.validValues ?? 0} valid values. This uses only matched records in the validated relationship; no currency conversion was applied.` };
}
