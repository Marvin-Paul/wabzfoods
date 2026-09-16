"use client";

import React, { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { downloadOrderReceiptPdf } from "@/lib/orderReceiptPdf";
import { DEFAULT_SETTINGS } from "@/lib/supabase-data";

/**
 * Download a branded Wabz Foods order receipt as PDF.
 */
export default function DownloadOrderPdfButton({
  order,
  contactPhone,
  whatsapp,
  className = "",
  variant = "outline", // "outline" | "ghost" | "solid" | "admin"
  label = "Download PDF",
}) {
  const [busy, setBusy] = useState(false);

  if (!order) return null;

  const onClick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await downloadOrderReceiptPdf(order, {
        contactPhone: contactPhone || DEFAULT_SETTINGS.phone,
        whatsapp: whatsapp || DEFAULT_SETTINGS.whatsapp,
      });
    } catch (err) {
      console.error("PDF download failed:", err);
    } finally {
      setBusy(false);
    }
  };

  const base =
    "inline-flex items-center gap-2 text-sm font-semibold transition-all duration-300 disabled:opacity-60";
  const variants = {
    outline:
      "px-6 py-4 rounded-xl border border-stone-200 text-stone-600 hover:text-stone-900 hover:border-stone-400",
    ghost:
      "px-4 py-2 rounded-xl border border-persimmon/30 text-persimmon hover:text-stone-900 hover:border-stone-900 text-xs",
    solid:
      "px-6 py-4 rounded-xl bg-stone-900 text-white hover:bg-persimmon shadow-lg shadow-stone-900/10",
    admin:
      "px-3 py-1.5 rounded-[4px] border border-hairline text-[11px] font-medium text-ink-mute hover:text-ink hover:border-hairline-strong",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className={`${base} ${variants[variant] || variants.outline} ${className}`}
      aria-label={`Download PDF receipt for order ${order.id}`}
      title="Download order receipt as PDF"
    >
      {busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
      {busy ? "Preparing…" : label}
    </button>
  );
}
