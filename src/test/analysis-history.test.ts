import { describe, expect, it } from "vitest";
import { serializeAnalysisForHistory } from "@/lib/analysis-history";
import type { ReadAnalysisResult } from "@/lib/file-analysis";

describe("analysis history serialization", () => {
  it("stores computed summaries but never raw rows or preview samples", () => {
    const result = {
      table: { headers: ["customer_id", "revenue"], rows: [["001", 100]] },
      analysis: {} as ReadAnalysisResult["analysis"],
      sheets: [{
        name: "Sales",
        table: { headers: ["customer_id", "revenue"], rows: [["001", 100]] },
        analysis: {
          rowCount: 1, columnCount: 2,
          columns: [{ name: "revenue", type: "number", filled: 1, missing: 0, distinct: 1, sum: 100, average: 100 }],
          duplicateRows: 0, duplicateIdentifiers: [], comparisons: [], emptyRows: 0,
          missingCells: 0, totalCells: 2, trend: null, categoryChart: null,
          correlations: [], limitations: [], issues: [], findings: ["Revenue is 100"],
          recommendations: ["Review sales"], previewRows: [["001", 100]],
        },
      }],
    } as unknown as ReadAnalysisResult;
    const saved = serializeAnalysisForHistory(result);
    const serialized = JSON.stringify(saved);
    expect(saved.row_count).toBe(1);
    expect(serialized).toContain("Revenue is 100");
    expect(serialized).not.toContain("001");
    expect(serialized).not.toContain("previewRows");
    expect(serialized).not.toContain('"rows"');
  });
});
