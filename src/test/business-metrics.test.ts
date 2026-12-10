import { describe, expect, it } from "vitest";
import { calculateBusinessMetrics } from "@/lib/business-metrics";

describe("calculateBusinessMetrics", () => {
  it("calculates profit, margin, order value and cash coverage from entered figures", () => {
    expect(calculateBusinessMetrics({
      monthlyRevenue: 120000,
      monthlyCosts: 90000,
      cashBalance: 180000,
      customersCount: 300,
      ordersCount: 600,
    })).toEqual({
      netOperatingResult: 30000,
      profitMarginPct: 25,
      averageOrderValue: 200,
      revenuePerCustomer: 400,
      expenseRatioPct: 75,
      cashCoverageMonths: 2,
    });
  });

  it("keeps negative operating results visible", () => {
    const result = calculateBusinessMetrics({
      monthlyRevenue: 50000,
      monthlyCosts: 65000,
      cashBalance: 130000,
      customersCount: 0,
      ordersCount: 0,
    });
    expect(result.netOperatingResult).toBe(-15000);
    expect(result.profitMarginPct).toBe(-30);
    expect(result.averageOrderValue).toBeNull();
    expect(result.revenuePerCustomer).toBeNull();
    expect(result.cashCoverageMonths).toBe(2);
  });

  it("handles zero revenue and zero costs without NaN or Infinity", () => {
    const result = calculateBusinessMetrics({
      monthlyRevenue: 0,
      monthlyCosts: 0,
      cashBalance: 0,
      customersCount: 0,
      ordersCount: 0,
    });
    expect(Object.values(result).every((value) => value === null || Number.isFinite(value))).toBe(true);
    expect(result.profitMarginPct).toBe(0);
    expect(result.expenseRatioPct).toBeNull();
    expect(result.cashCoverageMonths).toBeNull();
  });
});
