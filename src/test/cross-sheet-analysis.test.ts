import { describe, expect, it } from "vitest";
import { analyzeSheetRelationships } from "@/lib/cross-sheet-analysis";
import type { AnalyzedSheet } from "@/lib/file-analysis";
function sheet(name: string, headers: string[], rows: (string | number | null)[][]): AnalyzedSheet {
  return { name, table: { headers, rows }, analysis: {} as AnalyzedSheet["analysis"] };
}
describe("Cross-sheet relationship diagnostics", () => {
  it("validates a shared customer key and reports duplicate and unmatched keys", () => {
    const result = analyzeSheetRelationships([
      sheet("customers", ["customer_id", "name"], [["1", "A"], ["2", "B"], ["3", "C"]]),
      sheet("transactions", ["رقم العميل", "amount"], [["1", 10], ["1", 20], ["4", 40]]),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      leftSheet: "customers", rightSheet: "transactions", leftColumn: "customer_id",
      rightColumn: "رقم العميل", matchedRows: 1, unmatchedLeftRows: 2, unmatchedRightRows: 1,
      duplicateLeftKeys: 0, duplicateRightKeys: 1, validated: false,
    });
  });
  it("does not invent relationships from unrelated text columns", () => {
    const result = analyzeSheetRelationships([
      sheet("one", ["name", "amount"], [["A", 1]]),
      sheet("two", ["name", "amount"], [["A", 2]]),
    ]);
    expect(result).toEqual([]);
  });
  it("marks a complete unique-key relationship as validated", () => {
    const result = analyzeSheetRelationships([
      sheet("customers", ["customer_id"], [["001"], ["002"]]),
      sheet("orders", ["customer_id"], [["001"], ["002"]]),
    ]);
    expect(result[0]?.validated).toBe(true);
    expect(result[0]?.matchedRows).toBe(2);
  });
});
