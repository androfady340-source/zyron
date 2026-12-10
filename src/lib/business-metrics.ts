export type BusinessMetricsInput = {
  monthlyRevenue: number;
  monthlyCosts: number;
  cashBalance: number;
  customersCount: number;
  ordersCount: number;
};

export type CalculatedBusinessMetrics = {
  netOperatingResult: number;
  profitMarginPct: number;
  averageOrderValue: number | null;
  revenuePerCustomer: number | null;
  expenseRatioPct: number | null;
  cashCoverageMonths: number | null;
};

export function calculateBusinessMetrics(input: BusinessMetricsInput): CalculatedBusinessMetrics {
  const netOperatingResult = input.monthlyRevenue - input.monthlyCosts;
  return {
    netOperatingResult,
    profitMarginPct: input.monthlyRevenue > 0 ? netOperatingResult / input.monthlyRevenue * 100 : 0,
    averageOrderValue: input.ordersCount > 0 ? input.monthlyRevenue / input.ordersCount : null,
    revenuePerCustomer: input.customersCount > 0 ? input.monthlyRevenue / input.customersCount : null,
    expenseRatioPct: input.monthlyRevenue > 0 ? input.monthlyCosts / input.monthlyRevenue * 100 : null,
    cashCoverageMonths: input.monthlyCosts > 0 ? input.cashBalance / input.monthlyCosts : null,
  };
}
