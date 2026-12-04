export const revenueSeries = [
  { month: "Jan", actual: 184, forecast: 190 },
  { month: "Feb", actual: 201, forecast: 198 },
  { month: "Mar", actual: 194, forecast: 205 },
  { month: "Apr", actual: 228, forecast: 216 },
  { month: "May", actual: 236, forecast: 231 },
  { month: "Jun", actual: 252, forecast: 246 },
  { month: "Jul", actual: 247, forecast: 259 },
  { month: "Aug", actual: 278, forecast: 270 },
  { month: "Sep", actual: 291, forecast: 284 },
  { month: "Oct", actual: 304, forecast: 300 },
  { month: "Nov", actual: 327, forecast: 319 },
  { month: "Dec", actual: 346, forecast: 338 },
];

export const channelMix = [
  { channel: "Direct", share: 38, revenue: "$1.08M", tone: "electric" },
  { channel: "Organic search", share: 27, revenue: "$764K", tone: "cyan" },
  { channel: "Paid social", share: 21, revenue: "$596K", tone: "violet" },
  { channel: "Referral", share: 14, revenue: "$397K", tone: "positive" },
] as const;

export const sourceRows = [
  { name: "Commerce sample", type: "Orders & customers", records: "18,420", updated: "Today, 9:42 AM", state: "Demo dataset" },
  { name: "Campaign sample", type: "Paid media", records: "6,208", updated: "Today, 8:16 AM", state: "Demo dataset" },
  { name: "Finance sample", type: "Revenue & costs", records: "2,841", updated: "Yesterday, 6:30 PM", state: "Demo dataset" },
  { name: "Product sample", type: "Events & sessions", records: "94,176", updated: "Yesterday, 4:12 PM", state: "Demo dataset" },
];

export const reportRows = [
  { title: "Executive performance brief", detail: "Revenue, retention, and growth overview", cadence: "Weekly", updated: "Today, 9:00 AM", icon: "brief" },
  { title: "Acquisition channel review", detail: "Spend efficiency across active channels", cadence: "Monthly", updated: "Nov 30, 2026", icon: "channels" },
  { title: "Customer health monitor", detail: "Engagement and churn indicators", cadence: "Daily", updated: "Nov 29, 2026", icon: "health" },
];

export const metricRows = [
  { label: "Gross revenue", value: "$2.84M", change: "+18.4%", note: "vs. previous period", tone: "positive" },
  { label: "Active customers", value: "42,891", change: "+8.2%", note: "vs. previous period", tone: "positive" },
  { label: "Average order value", value: "$116.40", change: "+3.1%", note: "vs. previous period", tone: "positive" },
  { label: "Return rate", value: "2.38%", change: "−0.4%", note: "vs. previous period", tone: "positive" },
] as const;