"use client";

import React, { useMemo } from "react";
import {
  TrendingUp,
  ShoppingBag,
  Clock,
  DollarSign,
  Users,
  Flame,
  UtensilsCrossed,
  ArrowUpRight,
  ArrowDownRight,
  Loader2,
  ChevronRight,
  CircleDollarSign,
  Download,
} from "lucide-react";
import DownloadOrderPdfButton from "@/components/DownloadOrderPdfButton";
import { downloadOrdersReportPdf } from "@/lib/ordersReportPdf";


/* ── Helpers ── */

function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

function formatCurrency(n) {
  return `UGX ${Number(n || 0).toLocaleString()}`;
}

/** Prefer mapped UI fields, fall back to raw Supabase column names. */
function orderId(o) {
  return o?.id ?? o?.order_id ?? "";
}

function orderTotal(o) {
  const v = o?.total ?? o?.total_amount ?? o?.amount ?? 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function orderCreatedAt(o) {
  const raw = o?.created_date || o?.created_at;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function lineQty(it) {
  const n = Number(it?.qty ?? it?.quantity ?? 1);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function lineName(it) {
  return String(it?.name || it?.item_id || "Item");
}

function linePrice(it) {
  const n = Number(it?.price ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function periodCutoff(period) {
  if (period === "all") return null;
  const days = period === "7d" ? 7 : period === "14d" ? 14 : 30;
  // Start of local day so "7 days" means the last 7 calendar days including today.
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - (days - 1));
  return cutoff;
}

function periodLabel(period) {
  if (period === "all") return "all time";
  if (period === "7d") return "7 days";
  if (period === "14d") return "14 days";
  return "30 days";
}

function pctChange(current, previous) {
  if (!(previous > 0)) return undefined;
  return Math.round(((current - previous) / previous) * 100);
}

/* ── Stat Card ── */

function StatCard({ icon: Icon, value, label, trend, trendLabel, color = "text-ink" }) {
  const isUp = trend > 0;
  return (
    <div className="bg-canvas border border-hairline rounded-sm p-5 hover:shadow-level-1 transition-shadow relative overflow-hidden group">
      <div className="flex items-start justify-between mb-3">
        <div className="w-10 h-10 rounded-[4px] bg-canvas-soft flex items-center justify-center border border-hairline-cool group-hover:bg-ink transition-colors duration-300">
          <Icon
            size={18}
            className="text-ink-mute group-hover:text-canvas transition-colors duration-300"
          />
        </div>
        {trend !== undefined && trend !== null && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-[4px]",
              isUp ? "bg-emerald/10 text-emerald-deep" : "bg-accent-tomato/10 text-accent-tomato"
            )}
          >
            {isUp ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
            {Math.abs(trend)}%
          </span>
        )}
      </div>
      <p className={cn("text-2xl font-medium tracking-tight tabular-nums", color)}>{value}</p>
      <div className="flex items-center justify-between mt-0.5">
        <p className="text-xs text-ink-mute">{label}</p>
        {trendLabel && <p className="text-[10px] text-ink-faint">{trendLabel}</p>}
      </div>
    </div>
  );
}

/* ── Section components ── */

function SectionHeader({ title, description, action }) {
  return (
    <div className="flex items-center justify-between mb-5">
      <div>
        <h2 className="text-[18px] font-medium text-ink tracking-tight">{title}</h2>
        {description && <p className="text-xs text-ink-mute mt-0.5">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

function Empty({ message, icon: Icon }) {
  return (
    <div className="bg-canvas border border-hairline rounded-sm py-14 text-center">
      {Icon && (
        <div className="w-12 h-12 rounded-[4px] bg-canvas-soft flex items-center justify-center mx-auto mb-3 border border-hairline-cool">
          <Icon size={20} className="text-ink-faint" />
        </div>
      )}
      <p className="text-sm text-ink-mute-2">{message}</p>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   SVG CHART COMPONENTS
 ═══════════════════════════════════════════════════════════════ */

/* ── Revenue Bar Chart ── */
function RevenueChart({ data, period, emptyMessage }) {
  const hasRevenue = data?.some((d) => d.revenue > 0 || d.orders > 0);
  if (!data || data.length === 0 || !hasRevenue) {
    return <Empty message={emptyMessage || "No revenue in this period"} icon={DollarSign} />;
  }

  const maxRevenue = Math.max(...data.map((d) => d.revenue), 1);
  const barWidth = Math.max(24, Math.min(48, 600 / data.length - 8));
  const chartHeight = 180;
  const chartWidth = data.length * (barWidth + 8) + 40;

  return (
    <div className="bg-canvas border border-hairline rounded-sm p-5">
      <div className="flex items-center justify-between mb-5">
        <div>
          <SectionHeader title="Revenue Trend" description={`Daily revenue (${period})`} />
        </div>
        <div className="flex items-center gap-4 text-[11px] text-ink-mute">
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-[2px] bg-emerald" />
            <span>Revenue</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-[2px] bg-ink-mute-2/40" />
            <span>Orders</span>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto pb-2 scrollbar-hide">
        <svg width={chartWidth} height={chartHeight + 36} className="block">
          {/* Y-axis grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = chartHeight - frac * chartHeight;
            return (
              <g key={frac}>
                <line x1={0} y1={y} x2={chartWidth} y2={y} stroke="#efefef" strokeWidth={1} />
                <text x={chartWidth + 6} y={y + 3} fill="#b2b2b2" fontSize={10} textAnchor="start">
                  {formatCurrency(Math.round(maxRevenue * frac))}
                </text>
              </g>
            );
          })}

          {/* Bars */}
          {data.map((d, i) => {
            const x = i * (barWidth + 8) + 20;
            const barH = (d.revenue / maxRevenue) * (chartHeight - 10);
            const y = chartHeight - barH;
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={y}
                  width={barWidth * 0.55}
                  height={Math.max(barH, 0)}
                  rx={3}
                  fill="#24b47e"
                  className="hover:opacity-80 transition-opacity cursor-pointer"
                >
                  <title>
                    {d.dateStr}: {formatCurrency(d.revenue)}
                  </title>
                </rect>
                {/* Orders dot */}
                <circle
                  cx={x + barWidth * 0.75}
                  cy={chartHeight - d.orders / (maxRevenue / 25000)}
                  r={3}
                  fill="#b2b2b2"
                  opacity={0.5}
                />
                {/* Date label */}
                <text
                  x={x + barWidth / 2}
                  y={chartHeight + 16}
                  fill="#b2b2b2"
                  fontSize={9}
                  textAnchor="middle"
                >
                  {d.dayName}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/* ── Order Status Distribution ── */
function StatusDistribution({ orders }) {
  const statuses = ["pending", "preparing", "ready", "out_for_delivery", "delivered", "cancelled"];
  const labels = ["Pending", "Preparing", "Ready", "Out for Delivery", "Delivered", "Cancelled"];
  const colors = ["#b2b2b2", "#24b47e", "#6b01c2", "#644fc1", "#3ecf8e", "#ff2201"];

  if (!orders.length) {
    return <Empty message="No orders in this period" icon={ShoppingBag} />;
  }

  const counts = statuses.map((s) => orders.filter((o) => o.status === s).length);
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const maxCount = Math.max(...counts, 1);

  return (
    <div className="bg-canvas border border-hairline rounded-sm p-5">
      <SectionHeader title="Order Status" description="Distribution for selected period" />
      <div className="space-y-2.5">
        {statuses.map((s, i) => {
          const count = counts[i];
          const pct = Math.round((count / total) * 100);
          return (
            <div key={s} className="flex items-center gap-3">
              <span className="w-28 text-[11px] font-medium text-ink-mute capitalize truncate shrink-0">
                {labels[i]}
              </span>
              <div className="flex-1 h-5 bg-canvas-soft rounded-[3px] overflow-hidden border border-hairline-cool">
                <div
                  className="h-full rounded-[3px] transition-all duration-500"
                  style={{
                    width: `${Math.max((count / maxCount) * 100, count > 0 ? 4 : 0)}%`,
                    backgroundColor: colors[i],
                    opacity: 0.85,
                  }}
                />
              </div>
              <span className="w-12 text-right text-xs font-medium text-ink tabular-nums shrink-0">
                {count}
              </span>
              <span className="w-10 text-right text-[10px] text-ink-faint tabular-nums shrink-0">
                {pct}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Top Items Chart ── */
function TopItemsChart({ items }) {
  if (!items || items.length === 0) {
    return <Empty message="No item sales in this period" icon={Flame} />;
  }
  const maxOrders = Math.max(...items.map((i) => i.orders), 1);

  return (
    <div className="bg-canvas border border-hairline rounded-sm p-5">
      <SectionHeader title="Top Selling Items" description="By order volume" />
      <div className="space-y-3">
        {items.map((item, i) => (
          <div key={item.name} className="flex items-center gap-3">
            <span className="w-5 text-center text-[10px] font-bold text-ink-faint shrink-0">
              {i + 1}
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-ink truncate">{item.name}</span>
                <span className="text-[10px] text-ink-mute tabular-nums shrink-0 ml-2">
                  {item.orders} orders
                </span>
              </div>
              <div className="h-4 bg-canvas-soft rounded-[3px] overflow-hidden border border-hairline-cool">
                <div
                  className="h-full rounded-[3px] bg-gradient-to-r from-emerald to-emerald-deep"
                  style={{ width: `${(item.orders / maxOrders) * 100}%`, opacity: 0.85 }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Category Distribution (pie-like horizontal bars) ── */
function CategoryDistribution({ products }) {
  const cats = useMemo(() => {
    const map = {};
    for (const p of products) {
      const c = p.category || "Other";
      map[c] = (map[c] || 0) + 1;
    }
    return Object.entries(map)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [products]);

  const total = cats.reduce((s, c) => s + c.count, 0) || 1;
  const maxCount = Math.max(...cats.map((c) => c.count), 1);

  const labelMap = { local: "Local Foods", fast: "Fast Foods", drinks: "Drinks" };
  const colorMap = { local: "#fb923c", fast: "#ef4444", drinks: "#38bdf8" };

  if (!products.length) {
    return <Empty message="No menu items yet" icon={UtensilsCrossed} />;
  }

  return (
    <div className="bg-canvas border border-hairline rounded-sm p-5">
      <SectionHeader title="Menu by Category" description={`${products.length} total items`} />
      <div className="space-y-3">
        {cats.map((cat) => {
          const pct = Math.round((cat.count / total) * 100);
          return (
            <div key={cat.name} className="flex items-center gap-3">
              <div
                className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                style={{ backgroundColor: colorMap[cat.name] || "#b2b2b2" }}
              />
              <span className="text-xs font-medium text-ink w-24 truncate shrink-0">
                {labelMap[cat.name] || cat.name}
              </span>
              <div className="flex-1 h-4 bg-canvas-soft rounded-[3px] overflow-hidden border border-hairline-cool">
                <div
                  className="h-full rounded-[3px] transition-all duration-500"
                  style={{
                    width: `${Math.max((cat.count / maxCount) * 100, 4)}%`,
                    backgroundColor: colorMap[cat.name] || "#b2b2b2",
                    opacity: 0.8,
                  }}
                />
              </div>
              <span className="w-8 text-right text-xs font-medium text-ink tabular-nums shrink-0">
                {cat.count}
              </span>
              <span className="w-10 text-right text-[10px] text-ink-faint tabular-nums shrink-0">
                {pct}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   MAIN DASHBOARD COMPONENT
 ═══════════════════════════════════════════════════════════════ */

export default function AdminDashboard({
  products = [],
  orders = [],
  onNavigate,
  loading = false,
  loadError = "",
}) {
  // Default to all-time — live orders often sit outside a 7-day window.
  const [period, setPeriod] = React.useState("all");

  const effectiveOrders = useMemo(() => {
    return [...orders].sort((a, b) => {
      const da = orderCreatedAt(a)?.getTime() || 0;
      const db = orderCreatedAt(b)?.getTime() || 0;
      return db - da;
    });
  }, [orders]);

  const effectiveProducts = useMemo(() => {
    if (products.length > 0) return products;
    return [];
  }, [products]);

  const cutoff = useMemo(() => periodCutoff(period), [period]);

  const periodOrders = useMemo(() => {
    if (!cutoff) return effectiveOrders;
    return effectiveOrders.filter((o) => {
      const d = orderCreatedAt(o);
      return d && d >= cutoff;
    });
  }, [effectiveOrders, cutoff]);

  // Computed metrics
  const metrics = useMemo(() => {
    const totalRevenue = periodOrders.reduce((s, o) => s + orderTotal(o), 0);
    const totalOrders = periodOrders.length;
    const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
    const pendingCount = periodOrders.filter((o) => o.status === "pending").length;
    const deliveredCount = periodOrders.filter((o) => o.status === "delivered").length;
    const preparingCount = periodOrders.filter((o) => o.status === "preparing").length;

    let revenueTrend;
    let orderTrend;
    if (period !== "all" && cutoff) {
      const days = period === "7d" ? 7 : period === "14d" ? 14 : 30;
      const prevEnd = new Date(cutoff);
      const prevCutoff = new Date(cutoff);
      prevCutoff.setDate(prevCutoff.getDate() - days);
      const prevOrders = effectiveOrders.filter((o) => {
        const d = orderCreatedAt(o);
        return d && d >= prevCutoff && d < prevEnd;
      });
      const prevRevenue = prevOrders.reduce((s, o) => s + orderTotal(o), 0);
      revenueTrend = pctChange(totalRevenue, prevRevenue);
      orderTrend = pctChange(totalOrders, prevOrders.length);
    }

    return {
      totalRevenue,
      totalOrders,
      avgOrderValue,
      pendingCount,
      deliveredCount,
      preparingCount,
      revenueTrend,
      orderTrend,
    };
  }, [periodOrders, effectiveOrders, period, cutoff]);

  // Trend data for revenue chart (real orders when available)
  const trendData = useMemo(() => {
    if (period === "all") {
      // Bucket by calendar day across the span of known orders (cap at 30 buckets).
      if (periodOrders.length === 0) return [];
      const newest = orderCreatedAt(periodOrders[0]) || new Date();
      const oldest =
        orderCreatedAt(periodOrders[periodOrders.length - 1]) ||
        new Date(newest.getTime() - 6 * 86400000);
      const spanDays = Math.min(
        30,
        Math.max(1, Math.ceil((newest - oldest) / 86400000) + 1)
      );
      const buckets = new Map();
      for (let i = spanDays - 1; i >= 0; i--) {
        const d = new Date(newest);
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() - i);
        buckets.set(d.toDateString(), {
          date: d,
          dayName: d.toLocaleDateString("en-US", { weekday: "short" }),
          dateStr: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
          revenue: 0,
          orders: 0,
        });
      }
      for (const o of periodOrders) {
        const d = orderCreatedAt(o);
        if (!d) continue;
        const key = new Date(d);
        key.setHours(0, 0, 0, 0);
        const bucket = buckets.get(key.toDateString());
        if (!bucket) continue;
        bucket.revenue += orderTotal(o);
        bucket.orders += 1;
      }
      return [...buckets.values()];
    }

    const days = period === "7d" ? 7 : period === "14d" ? 14 : 30;
    const buckets = new Map();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      buckets.set(d.toDateString(), {
        date: d,
        dayName: d.toLocaleDateString("en-US", { weekday: "short" }),
        dateStr: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        revenue: 0,
        orders: 0,
      });
    }
    for (const o of periodOrders) {
      const d = orderCreatedAt(o);
      if (!d) continue;
      const key = new Date(d);
      key.setHours(0, 0, 0, 0);
      const bucket = buckets.get(key.toDateString());
      if (!bucket) continue;
      bucket.revenue += orderTotal(o);
      bucket.orders += 1;
    }
    return [...buckets.values()];
  }, [periodOrders, period]);

  // Top items from real order line items (within selected period)
  const topItems = useMemo(() => {
    const counts = new Map();
    for (const o of periodOrders) {
      for (const it of o.items || o.order_items || []) {
        const name = lineName(it);
        const cur = counts.get(name) || { orders: 0, revenue: 0 };
        const qty = lineQty(it);
        cur.orders += qty;
        cur.revenue += qty * linePrice(it);
        counts.set(name, cur);
      }
    }
    return [...counts.entries()]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.orders - a.orders)
      .slice(0, 8);
  }, [periodOrders]);

  const recentOrders = useMemo(() => periodOrders.slice(0, 5), [periodOrders]);

  // CSV / PDF export of the current period order set
  const exportCsv = () => {
    const headers = [
      "Order ID",
      "Customer",
      "Phone",
      "Order Type",
      "Items",
      "Payment Method",
      "Payment Status",
      "Status",
      "Total (UGX)",
      "Created",
    ];
    const rows = periodOrders.map((o) => [
      orderId(o),
      o.customer_name || "",
      o.phone || "",
      o.order_type || "",
      (o.items || o.order_items || [])
        .map((i) => `${lineQty(i)}x ${lineName(i)}`)
        .join(" | "),
      (o.payment_method || "").replace(/_/g, " "),
      o.payment_status || "",
      o.status || "",
      orderTotal(o),
      orderCreatedAt(o)?.toISOString() || "",
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `wabz-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportPdf = async () => {
    try {
      await downloadOrdersReportPdf(periodOrders, {
        periodLabel:
          period === "all" ? "All time" : `Last ${periodLabel(period)}`,
      });
    } catch (err) {
      console.error("Orders PDF export failed:", err);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 size={20} className="animate-spin text-ink-mute" />
      </div>
    );
  }

  const olderOutsidePeriod =
    period !== "all" && periodOrders.length === 0 && effectiveOrders.length > 0;

  return (
    <div className="space-y-6">
      {/* ── Period selector ── */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[22px] font-medium text-ink tracking-tight">Dashboard</h2>
          <p className="text-sm text-ink-mute mt-0.5">
            Real-time overview of your restaurant&apos;s performance
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportPdf}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium px-3 py-1.5 rounded-[3px] bg-ink text-canvas hover:bg-ink/90 transition-all duration-150"
            title="Export visible orders as PDF"
          >
            <Download size={12} />
            Export PDF
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium px-3 py-1.5 rounded-[3px] bg-canvas border border-hairline text-ink-mute hover:text-ink hover:border-hairline-strong transition-all duration-150"
            title="Export visible orders as CSV"
          >
            <Download size={12} />
            Export CSV
          </button>
          <div className="flex items-center gap-1 bg-canvas border border-hairline rounded-sm p-0.5">
            {[
              { value: "7d", label: "7 Days" },
              { value: "14d", label: "14 Days" },
              { value: "30d", label: "30 Days" },
              { value: "all", label: "All" },
            ].map((p) => (
              <button
                key={p.value}
                onClick={() => setPeriod(p.value)}
                className={cn(
                  "px-3 py-1.5 text-[11px] font-medium rounded-[3px] transition-all duration-150",
                  period === p.value
                    ? "bg-ink text-canvas shadow-sm"
                    : "text-ink-mute hover:text-ink"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loadError ? (
        <div className="bg-accent-tomato/10 border border-accent-tomato/20 text-accent-tomato text-sm rounded-sm px-4 py-3">
          Couldn&apos;t load orders for stats: {loadError}
        </div>
      ) : null}

      {olderOutsidePeriod ? (
        <div className="bg-canvas-soft border border-hairline text-ink-mute text-sm rounded-sm px-4 py-3">
          No orders in the last {periodLabel(period)}. {effectiveOrders.length} older order
          {effectiveOrders.length === 1 ? "" : "s"} exist — switch to{" "}
          <button
            type="button"
            onClick={() => setPeriod("all")}
            className="font-medium text-emerald-deep hover:underline"
          >
            All
          </button>{" "}
          to include them.
        </div>
      ) : null}

      {/* ── Stats Row ── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard
          icon={DollarSign}
          value={formatCurrency(metrics.totalRevenue)}
          label="Total Revenue"
          trend={metrics.revenueTrend}
          trendLabel={metrics.revenueTrend !== undefined ? `vs prev ${period}` : undefined}
          color="text-emerald-deep"
        />
        <StatCard
          icon={ShoppingBag}
          value={metrics.totalOrders}
          label="Total Orders"
          trend={metrics.orderTrend}
          trendLabel={metrics.orderTrend !== undefined ? `vs prev ${period}` : undefined}
        />
        <StatCard
          icon={CircleDollarSign}
          value={formatCurrency(metrics.avgOrderValue)}
          label="Avg. Order Value"
        />
        <StatCard
          icon={Clock}
          value={metrics.pendingCount + metrics.preparingCount}
          label="In Progress"
        />
        <StatCard icon={Flame} value={metrics.deliveredCount} label="Delivered" />
        <StatCard icon={Users} value={products.length} label="Menu Items" />
      </div>

      {/* ── Revenue Chart + Status Distribution ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <RevenueChart
            data={trendData}
            period={periodLabel(period)}
            emptyMessage={
              olderOutsidePeriod
                ? `No revenue in the last ${periodLabel(period)}`
                : "No orders yet — revenue will appear here"
            }
          />
        </div>
        <div>
          <StatusDistribution orders={periodOrders} />
        </div>
      </div>

      {/* ── Top Items + Category Distribution + Recent Orders ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div>
          <TopItemsChart items={topItems} />
        </div>
        <div>
          <CategoryDistribution products={effectiveProducts} />
        </div>
        <div className="bg-canvas border border-hairline rounded-sm p-5">
          <SectionHeader
            title="Recent Orders"
            description={`Latest in ${periodLabel(period)}`}
            action={
              <button
                onClick={() => onNavigate && onNavigate("orders")}
                className="text-[11px] font-medium text-emerald-deep hover:text-ink transition-colors inline-flex items-center gap-0.5"
              >
                View All <ChevronRight size={12} />
              </button>
            }
          />
          {recentOrders.length === 0 ? (
            <Empty
              message={
                olderOutsidePeriod
                  ? `No orders in the last ${periodLabel(period)}`
                  : "No orders yet"
              }
              icon={ShoppingBag}
            />
          ) : (
            <div className="space-y-2">
              {recentOrders.map((o) => {
                const created = orderCreatedAt(o);
                return (
                  <div
                    key={orderId(o)}
                    className="flex items-center justify-between gap-2 py-2.5 border-b border-hairline-cool last:border-b-0"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-ink truncate">
                        {o.customer_name || "Guest"}
                      </p>
                      <p className="text-[10px] text-ink-faint mt-0.5">
                        {(o.items || o.order_items || []).length || 0} items
                        {created ? ` · ${created.toLocaleDateString()}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <p className="text-xs font-medium text-ink tabular-nums">
                          {formatCurrency(orderTotal(o))}
                        </p>
                        <span
                          className={cn(
                            "inline-block text-[9px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded-[3px] mt-0.5",
                            o.status === "delivered"
                              ? "bg-emerald/10 text-emerald-deep"
                              : o.status === "pending"
                                ? "bg-stone-100 text-stone-500"
                                : o.status === "preparing"
                                  ? "bg-emerald/10 text-emerald-deep"
                                  : o.status === "cancelled"
                                    ? "bg-red-50 text-red-500"
                                    : "bg-canvas-soft text-ink-mute"
                          )}
                        >
                          {String(o.status || "pending").replace(/_/g, " ")}
                        </span>
                      </div>
                      <DownloadOrderPdfButton
                        order={o}
                        variant="admin"
                        label="PDF"
                        className="px-2 py-1 text-[10px] border-emerald/30 text-emerald-deep"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Quick actions ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-gradient-to-br from-ink to-ink-secondary rounded-sm p-5 text-canvas">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-9 h-9 rounded-[4px] bg-canvas/10 flex items-center justify-center">
              <UtensilsCrossed size={16} className="text-canvas/70" />
            </div>
            <div>
              <h3 className="text-sm font-medium">Menu Management</h3>
              <p className="text-[11px] text-canvas/60 mt-0.5">
                {products.length} dishes · {products.filter((p) => p.available).length} visible
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate && onNavigate("menu")}
            className="inline-flex items-center gap-2 text-xs font-medium bg-canvas/10 hover:bg-canvas/20 transition-colors px-4 py-2 rounded-sm"
          >
            Manage Menu <ArrowUpRight size={12} />
          </button>
        </div>
        <div className="bg-gradient-to-br from-ink to-ink-secondary rounded-sm p-5 text-canvas">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-9 h-9 rounded-[4px] bg-canvas/10 flex items-center justify-center">
              <TrendingUp size={16} className="text-canvas/70" />
            </div>
            <div>
              <h3 className="text-sm font-medium">Settings</h3>
              <p className="text-[11px] text-canvas/60 mt-0.5">Hours, delivery, contact info</p>
            </div>
          </div>
          <button
            onClick={() => onNavigate && onNavigate("settings")}
            className="inline-flex items-center gap-2 text-xs font-medium bg-canvas/10 hover:bg-canvas/20 transition-colors px-4 py-2 rounded-sm"
          >
            Edit Settings <ArrowUpRight size={12} />
          </button>
        </div>
      </div>
    </div>
  );
}
