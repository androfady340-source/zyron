import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { revenueSeries } from "@/lib/zyron-demo-data";

const revenueConfig = {
  actual: { label: "Revenue", color: "var(--color-electric)" },
  forecast: { label: "Forecast", color: "var(--color-violet)" },
} satisfies ChartConfig;

export function RevenueTrend({ months = revenueSeries.length }: { months?: number }) {
  return (
    <ChartContainer
      config={revenueConfig}
      className="aspect-auto h-[260px] w-full"
      aria-label="Sample monthly revenue and forecast"
    >
      <LineChart data={revenueSeries.slice(0, months)} accessibilityLayer>
        <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
        <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={10} />
        <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={(value: number) => `$${value}K`} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Line type="monotone" dataKey="actual" stroke="var(--color-actual)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
        <Line type="monotone" dataKey="forecast" stroke="var(--color-forecast)" strokeWidth={2} strokeDasharray="5 5" dot={false} isAnimationActive={false} />
      </LineChart>
    </ChartContainer>
  );
}