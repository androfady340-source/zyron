import { describe, expect, it } from "vitest";
import { analyzeCrossSheetSummaries } from "@/lib/cross-sheet-summaries";
import type { AnalyzedSheet } from "@/lib/file-analysis";
function sheet(name: string, headers: string[], rows: (string | number | null)[][]): AnalyzedSheet {
  const columns = headers.map((column, index) => {
    const values = rows.map((row) => row[index]).filter((value) => value != null);
    return { name: column, type: values.every((value) => typeof value === "number") ? "number" as const : "text" as const, distinct: new Set(values).size };
  });
  return { name, table: { headers, rows }, analysis: { columns } as AnalyzedSheet["analysis"] };
}
describe("Cross-sheet business summaries", () => {
  it("groups transaction measures by customer dimensions and excludes identifier fields", () => {
    const result = analyzeCrossSheetSummaries([
      sheet("customers", ["customer_id", "country"], [["001", "Egypt"], ["002", "Germany"]]),
      sheet("transactions", ["customer_id", "transaction_id", "revenue"], [["001", "9001", 100], ["001", "9002", 50], ["002", "9003", 75]]),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]?.groups).toEqual([
      { value: "Egypt", rows: 2, totals: [{ measure: "revenue", sum: 150, validValues: 2 }] },
      { value: "Germany", rows: 1, totals: [{ measure: "revenue", sum: 75, validValues: 1 }] },
    ]);
    expect(result[0]?.measures).not.toContain("transaction_id");
  });
  it("refuses joins with unmatched right-side keys or duplicate left keys", () => {
    expect(analyzeCrossSheetSummaries([
      sheet("customers", ["customer_id", "country"], [["1", "Egypt"], ["1", "Germany"]]),
      sheet("transactions", ["customer_id", "revenue"], [["1", 10], ["9", 20]]),
    ])).toEqual([]);
  });
});
