import type { Json } from "@/integrations/supabase/types";
import type { ReadAnalysisResult } from "@/lib/file-analysis";

export interface AnalysisHistoryPayload {
  analysis_results: Json;
  charts: Json;
  findings: Json;
  recommendations: Json;
  row_count: number;
}

/**
 * Persist computed analysis only. Never store workbook rows, preview samples,
 * source bytes, or uploaded file contents in account history.
 */
export function serializeAnalysisForHistory(result: ReadAnalysisResult): AnalysisHistoryPayload {
  const sheets = result.sheets.map(({ name, analysis }) => ({
    name,
    rowCount: analysis.rowCount,
    columnCount: analysis.columnCount,
    columns: analysis.columns.map((column) => ({
      name: column.name,
      type: column.type,
      filled: column.filled,
      missing: column.missing,
      distinct: column.distinct,
      ...(column.sum !== undefined ? { sum: column.sum } : {}),
      ...(column.average !== undefined ? { average: column.average } : {}),
      ...(column.min !== undefined ? { min: column.min } : {}),
      ...(column.max !== undefined ? { max: column.max } : {}),
      ...(column.median !== undefined ? { median: column.median } : {}),
      ...(column.standardDeviation !== undefined ? { standardDeviation: column.standardDeviation } : {}),
      ...(column.numericCount !== undefined ? { numericCount: column.numericCount } : {}),
      ...(column.outliers !== undefined ? { outliers: column.outliers } : {}),
      ...(column.firstDate !== undefined ? { firstDate: column.firstDate } : {}),
      ...(column.lastDate !== undefined ? { lastDate: column.lastDate } : {}),
      ...(column.topValues !== undefined ? { topValues: column.topValues } : {}),
    })),
    duplicateRows: analysis.duplicateRows,
    duplicateIdentifiers: analysis.duplicateIdentifiers,
    emptyRows: analysis.emptyRows,
    missingCells: analysis.missingCells,
    totalCells: analysis.totalCells,
    trend: analysis.trend,
    categoryChart: analysis.categoryChart,
    correlations: analysis.correlations,
    limitations: analysis.limitations,
    issues: analysis.issues,
    findings: analysis.findings,
    recommendations: analysis.recommendations,
  }));
  const charts = result.sheets.map(({ name, analysis }) => ({
    sheet: name,
    trend: analysis.trend,
    categoryChart: analysis.categoryChart,
    comparisons: analysis.comparisons,
  }));
  return {
    analysis_results: JSON.parse(JSON.stringify({ version: 1, sheets })) as Json,
    charts: JSON.parse(JSON.stringify(charts)) as Json,
    findings: JSON.parse(JSON.stringify(result.sheets.flatMap(({ name, analysis }) =>
      analysis.findings.map((finding) => `[${name}] ${finding}`),
    ))) as Json,
    recommendations: JSON.parse(JSON.stringify(result.sheets.flatMap(({ name, analysis }) =>
      analysis.recommendations.map((recommendation) => `[${name}] ${recommendation}`),
    ))) as Json,
    row_count: result.sheets.reduce((sum, sheet) => sum + sheet.analysis.rowCount, 0),
  };
}
