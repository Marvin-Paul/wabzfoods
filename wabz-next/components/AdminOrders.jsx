"use client";

import React, { useEffect, useState, useRef } from "react";
import { adminRead, adminWrite } from "@/lib/adminApi";
import { mapOrder, ORDER_STATUSES, normalizeOrderStatus } from "@/lib/supabase-data";
import { useToast } from "@/components/ui/use-toast";
import DownloadOrderPdfButton from "@/components/DownloadOrderPdfButton";
import { Trash2 } from "lucide-react";

const STATUSES = ORDER_STATUSES;

const STATUS_STYLE = {
  pending: "bg-canvas-soft text-ink-mute border-hairline-strong",
  preparing: "bg-emerald/10 text-emerald-deep border-emerald/20",
  ready: "bg-accent-purple/10 text-accent-purple border-accent-purple/20",
  out_for_delivery: "bg-[#644fc1]/10 text-[#644fc1] border-[#644fc1]/20",
  delivered: "bg-emerald/10 text-emerald-deep border-emerald/20",
  cancelled: "bg-accent-tomato/10 text-accent-tomato border-accent-tomato/20",
};

export default function AdminOrders() {
  const { toast } = useToast();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const nameMapRef = useRef({});

  const load = async () => {
    try {
      const data = await adminRead("orders", {
        select: "*, order_items(*)",
        order: { column: "created_at", ascending: false },
        limit: 100,
      });
      setOrders((data || []).map((o) => mapOrder(o, nameMapRef.current)));
    } catch (err) {
      console.error("Admin orders fetch failed:", err);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Resolve food names before the first orders paint so list + PDF show dish names.
      try {
        const data = await adminRead("food_items", { select: "item_id, name" });
        const m = {};
        (data || []).forEach((f) => {
          m[f.item_id] = f.name;
        });
        if (!cancelled) nameMapRef.current = m;
      } catch {
        /* names fall back to item_id */
      }
      if (!cancelled) {
        await load();
        setLoading(false);
      }
    })();
    const interval = setInterval(() => load(), 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const updateStatus = async (id, nextStatus) => {
    const status = normalizeOrderStatus(nextStatus);
    const previous = orders.find((o) => o.id === id)?.status;
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));
    try {
      try {
        await adminWrite(
          "orders",
          "update",
          { status, status_updated_at: new Date().toISOString() },
          { order_id: id }
        );
      } catch (err) {
        // Older DBs may lack status_updated_at — still update status.
        if (!/status_updated_at/i.test(err?.message || "")) throw err;
        await adminWrite("orders", "update", { status }, { order_id: id });
      }
      await load();
      toast({
        title: "Order updated",
        description: `Status set to ${status.replace(/_/g, " ")}.`,
      });
    } catch (err) {
      console.error("Failed to update order status:", err.message);
      if (previous) {
        setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status: previous } : o)));
      }
      toast({
        title: "Couldn't update order",
        description: err?.message || "Sign in as admin and try again.",
      });
    }
  };

  const removeOrder = async (o) => {
    if (!confirm(`Delete order for ${o.customer_name || "customer"}? This cannot be undone.`)) {
      return;
    }
    try {
      // order_items cascade via order_items_order_id_fkey when present.
      await adminWrite("orders", "delete", null, { order_id: o.id });
      setOrders((prev) => prev.filter((x) => x.id !== o.id));
      toast({ title: "Order deleted", description: "Removed from the database." });
    } catch (err) {
      toast({
        title: "Couldn't delete order",
        description: err?.message || "Try again.",
      });
    }
  };

  const visible = orders.filter((o) => (filter === "all" ? true : o.status === filter));

  return (
    <div>
      <div className="flex gap-1.5 mb-6 overflow-x-auto pb-1 scrollbar-hide">
        {["all", ...STATUSES].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-3 py-1.5 rounded-[4px] text-[11px] font-medium capitalize whitespace-nowrap transition-all duration-150 border ${
              filter === s
                ? "bg-emerald text-on-emerald border-emerald"
                : "bg-canvas text-ink-mute border-hairline hover:border-hairline-strong hover:text-ink"
            }`}
          >
            {s.replace(/_/g, " ")}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className="h-32 bg-canvas-soft rounded-sm animate-pulse border border-hairline-cool"
            />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <p className="text-sm text-ink-mute-2 py-16 text-center">No orders to display.</p>
      ) : (
        <div className="space-y-3">
          {visible.map((o) => (
            <div
              key={o.id}
              className="bg-canvas border border-hairline rounded-sm p-5 hover:shadow-level-1 transition-shadow"
            >
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-ink-mute">
                    {new Date(o.created_date).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                      hour12: true,
                    })}
                  </p>
                  <h3 className="text-[18px] font-medium text-ink mt-1 tracking-tight">
                    {o.customer_name || "Customer"}
                  </h3>
                  <p className="text-xs text-ink-mute mt-0.5">
                    {o.phone} · {o.order_type}
                  </p>
                  {o.address && <p className="text-xs text-ink-mute mt-0.5">{o.address}</p>}
                  {o.notes && (
                    <p className="text-xs text-ink-mute-2 italic mt-1">&ldquo;{o.notes}&rdquo;</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-xl font-medium text-ink tabular-nums">
                    UGX {Number(o.total).toLocaleString()}
                  </p>
                  <span
                    className={`inline-block mt-1 text-[10px] font-medium uppercase tracking-wide px-2 py-0.5 rounded-[4px] border ${
                      o.payment_status === "paid"
                        ? "bg-emerald/10 text-emerald-deep border-emerald/20"
                        : "bg-accent-tomato/10 text-accent-tomato border-accent-tomato/20"
                    }`}
                  >
                    {o.payment_status}
                  </span>
                </div>
              </div>

              <ul className="mt-3 text-xs text-ink-mute space-y-0.5">
                {o.items?.map((it, i) => (
                  <li key={i} className="tabular-nums">
                    {it.qty}× {it.name}
                  </li>
                ))}
              </ul>

              <div className="mt-4 pt-4 border-t border-hairline-cool flex flex-wrap items-center gap-3">
                <span
                  className={`text-[10px] font-medium uppercase tracking-wide px-2.5 py-1 rounded-[4px] border ${STATUS_STYLE[o.status]}`}
                >
                  {o.status.replace(/_/g, " ")}
                </span>
                <DownloadOrderPdfButton
                  order={o}
                  variant="admin"
                  label="Download PDF"
                  className="border-emerald/30 text-emerald-deep hover:text-ink hover:border-emerald"
                />
                <select
                  value={o.status}
                  onChange={(e) => updateStatus(o.id, e.target.value)}
                  className="ml-auto text-xs border border-hairline-strong rounded-[4px] px-3 py-1.5 bg-canvas text-ink focus:outline-none focus:border-emerald focus:ring-1 focus:ring-emerald/20 transition-all"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => removeOrder(o)}
                  className="p-1.5 rounded-[4px] text-ink-faint hover:text-accent-tomato hover:bg-red-50 transition-all"
                  aria-label={`Delete order ${o.id}`}
                  title="Delete order"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
