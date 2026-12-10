import { describe, expect, it } from "vitest";
import { analyzeCrossSheetSummaries } from "@/lib/cross-sheet-summaries";
import { answerCrossSheetQuestion } from "@/lib/data-questions";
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
  it("retains every group and computes grand totals across more than ten groups", () => {
    const customers = Array.from({ length: 12 }, (_, index) => [String(index + 1), "Country " + (index + 1)] as (string | number | null)[]);
    const transactions = Array.from({ length: 12 }, (_, index) => [String(index + 1), index === 11 ? 500 : 10] as (string | number | null)[]);
    const sheets = [sheet("customers", ["customer_id", "country"], customers), sheet("transactions", ["customer_id", "revenue"], transactions)];
    const result = analyzeCrossSheetSummaries(sheets);
    expect(result[0]?.groups).toHaveLength(12);
    expect(result[0]?.grandTotals).toEqual([{ measure: "revenue", sum: 610, validValues: 12 }]);
    expect(answerCrossSheetQuestion("highest revenue by country", sheets).text).toContain("Country 12");
    expect(answerCrossSheetQuestion("total revenue by country", sheets).text).toContain("610");
  });
  it("refuses joins with unmatched right-side keys or duplicate left keys", () => {
    expect(analyzeCrossSheetSummaries([
      sheet("customers", ["customer_id", "country"], [["1", "Egypt"], ["1", "Germany"]]),
      sheet("transactions", ["customer_id", "revenue"], [["1", 10], ["9", 20]]),
    ])).toEqual([]);
  });
});

describe("Cross-sheet deterministic questions", () => {
  it("answers an explicit Arabic highest-customer-revenue question", () => {
    const sheets = [
      sheet("customers", ["customer_id", "customer_name"], [["001", "Ahmed"], ["002", "Mona"]]),
      sheet("transactions", ["customer_id", "revenue"], [["001", 100], ["001", 50], ["002", 75]]),
    ];
    const result = answerCrossSheetQuestion("اعلى عميل من حيث الايرادات", sheets);
    expect(result.supported).toBe(true);
    expect(result.text).toContain("Ahmed");
    expect(result.text).toContain("150");
  });
  it("answers an explicit total revenue by country question", () => {
    const sheets = [
      sheet("customers", ["customer_id", "country"], [["001", "Egypt"], ["002", "Germany"]]),
      sheet("transactions", ["customer_id", "revenue"], [["001", 100], ["002", 75]]),
    ];
    const result = answerCrossSheetQuestion("إجمالي الإيرادات حسب الدولة", sheets);
    expect(result.supported).toBe(true);
    expect(result.text).toContain("175");
  });
});

describe("Financial measure semantics", () => {
  const makeSheets = (measure: string) => [
    sheet("customers", ["customer_id", "country"], [["1", "Egypt"], ["2", "Germany"]]),
    sheet("transactions", ["customer_id", measure], [["1", 120], ["2", 80]]),
  ];
  it("does not relabel generic transaction amounts as revenue", () => {
    const result = answerCrossSheetQuestion("total revenue by country", makeSheets("transaction_amount"));
    expect(result.supported).toBe(false);
  });
  it("answers collected payments separately from revenue", () => {
    const result = answerCrossSheetQuestion("total collected payments by country", makeSheets("payment_amount"));
    expect(result.supported).toBe(true);
    expect(result.text).toContain("200");
  });
  it("answers outstanding balances separately from collected payments", () => {
    const result = answerCrossSheetQuestion("total outstanding balance by country", makeSheets("outstanding_balance"));
    expect(result.supported).toBe(true);
    expect(result.text).toContain("200");
  });
  it("answers credit limits only from a credit limit column", () => {
    const result = answerCrossSheetQuestion("total credit limit by country", makeSheets("credit_limit"));
    expect(result.supported).toBe(true);
    expect(result.text).toContain("200");
  });
  it("requires explicit gross or net revenue when both measures exist", () => {
    const sheets = [
      sheet("customers", ["customer_id", "country"], [["1", "Egypt"], ["2", "Germany"]]),
      sheet("transactions", ["customer_id", "gross_revenue", "net_revenue"], [["1", 120, 100], ["2", 80, 70]]),
    ];
    expect(answerCrossSheetQuestion("total revenue by country", sheets).text).toContain("Both gross and net revenue");
    expect(answerCrossSheetQuestion("total gross revenue by country", sheets).text).toContain("200");
    expect(answerCrossSheetQuestion("total net revenue by country", sheets).text).toContain("170");
  });

  it("recognizes Arabic credit-limit and transaction-value labels with definite articles", () => {
    const credit = answerCrossSheetQuestion("إجمالي حد الائتمان حسب الدولة", makeSheets("حد الائتمان"));
    const transaction = answerCrossSheetQuestion("إجمالي قيمة المعاملة حسب الدولة", makeSheets("قيمة المعاملة"));
    expect(credit.supported).toBe(true);
    expect(credit.text).toContain("200");
    expect(transaction.supported).toBe(true);
    expect(transaction.text).toContain("200");
  });
  it("keeps Arabic gross and net revenue measures distinct", () => {
    const sheets = [
      sheet("customers", ["customer_id", "country"], [["1", "Egypt"], ["2", "Germany"]]),
      sheet("transactions", ["customer_id", "إيرادات إجمالية", "إيرادات صافية"], [["1", 120, 100], ["2", 80, 70]]),
    ];
    expect(answerCrossSheetQuestion("إجمالي الإيرادات حسب الدولة", sheets).text).toContain("Both gross and net revenue");
    expect(answerCrossSheetQuestion("إجمالي الإيرادات الإجمالية حسب الدولة", sheets).text).toContain("200");
    expect(answerCrossSheetQuestion("إجمالي الإيرادات الصافية حسب الدولة", sheets).text).toContain("170");
  });
  it("answers transaction value only from an explicitly named transaction value column", () => {
    const result = answerCrossSheetQuestion("total transaction value by country", makeSheets("transaction_value"));
    expect(result.supported).toBe(true);
    expect(result.text).toContain("200");
  });
});
