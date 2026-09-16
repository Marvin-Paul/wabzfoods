/**
 * Branded Wabz Foods multi-order summary PDF (client-side via jspdf).
 * Matches receipt visual language: persimmon/amber, parchment, wordmark.
 */

import { jsPDF } from "jspdf";
import { DEFAULT_SETTINGS } from "./supabase-data.js";

const BRAND = {
  persimmon: [227, 66, 52],
  amber: [251, 191, 36],
  carbon: [28, 25, 23],
  stone600: [87, 83, 78],
  stone400: [168, 162, 158],
  stone200: [231, 229, 228],
  parchment: [250, 250, 249],
  white: [255, 255, 255],
  rowAlt: [245, 244, 242],
};

function formatMoney(n) {
  return `UGX ${Number(n || 0).toLocaleString("en-UG")}`;
}

function formatDate(value) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString("en-UG", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return String(value);
  }
}

function shortId(id) {
  const s = String(id || "");
  return s.length > 10 ? s.slice(0, 8).toUpperCase() : s.toUpperCase() || "————";
}

function orderId(o) {
  return o?.id ?? o?.order_id ?? "";
}

function orderTotal(o) {
  const n = Number(o?.total ?? o?.total_amount ?? o?.amount ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function orderCreatedRaw(o) {
  return o?.created_date || o?.created_at || null;
}

function statusLabel(status) {
  return String(status || "pending")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function fillPageBackground(doc) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  doc.setFillColor(...BRAND.parchment);
  doc.rect(0, 0, pageW, pageH, "F");
  doc.setFillColor(...BRAND.persimmon);
  doc.rect(0, 0, pageW * 0.62, 4.5, "F");
  doc.setFillColor(...BRAND.amber);
  doc.rect(pageW * 0.62, 0, pageW * 0.38, 4.5, "F");
  doc.setFillColor(...BRAND.persimmon);
  doc.rect(0, pageH - 3, pageW, 3, "F");
}

function drawWordmark(doc, margin, y) {
  doc.setTextColor(...BRAND.carbon);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Wabz", margin, y);
  const wabzW = doc.getTextWidth("Wabz");
  doc.setTextColor(...BRAND.persimmon);
  doc.text(" Foods", margin + wabzW, y);
}

/**
 * @param {object[]} orders - visible/filtered orders (same set as CSV export)
 * @param {{ periodLabel?: string, businessName?: string }} [options]
 * @returns {{ doc: import("jspdf").jsPDF, filename: string }}
 */
export function buildOrdersReportPdf(orders, options = {}) {
  const list = Array.isArray(orders) ? orders : [];
  const businessName = options.businessName || DEFAULT_SETTINGS.name;
  const periodText = options.periodLabel || "selected period";
  const stamp = new Date().toISOString().slice(0, 10);

  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;

  // Column layout: id, customer, phone, status, total, date
  const cols = [
    { key: "id", label: "ORDER", x: margin, w: 24 },
    { key: "customer", label: "CUSTOMER", x: margin + 26, w: 48 },
    { key: "phone", label: "PHONE", x: margin + 76, w: 36 },
    { key: "status", label: "STATUS", x: margin + 114, w: 32 },
    { key: "total", label: "TOTAL", x: margin + 148, w: 38, align: "right" },
    { key: "date", label: "DATE", x: margin + 188, w: contentW - 188 },
  ];

  const revenue = list.reduce((s, o) => s + orderTotal(o), 0);
  const rowH = 8;
  const footerY = pageH - 10;
  const maxContentY = pageH - 16;

  const drawHeader = (pageNum) => {
    fillPageBackground(doc);
    let y = 16;
    drawWordmark(doc, margin, y);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...BRAND.stone600);
    doc.text("Orders summary report", pageW - margin, y - 2, { align: "right" });
    doc.text(periodText, pageW - margin, y + 2.5, { align: "right" });

    y += 6;
    doc.setDrawColor(...BRAND.stone200);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageW - margin, y);

    y += 8;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...BRAND.persimmon);
    doc.text("ORDERS REPORT", margin, y);

    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...BRAND.stone600);
    doc.text(
      `${list.length} order${list.length === 1 ? "" : "s"}  ·  ${formatMoney(revenue)} total  ·  Generated ${formatDate(new Date())}`,
      margin,
      y
    );

    y += 7;
    doc.setFillColor(...BRAND.carbon);
    doc.roundedRect(margin, y - 4.5, contentW, 8, 1.2, 1.2, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...BRAND.white);
    for (const col of cols) {
      const tx = col.align === "right" ? col.x + col.w - 2 : col.x + 2;
      doc.text(col.label, tx, y, col.align === "right" ? { align: "right" } : undefined);
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...BRAND.stone400);
    doc.text(`${businessName}  ·  Admin orders export  ·  Page ${pageNum}`, margin, footerY);

    return y + 6;
  };

  let pageNum = 1;
  let y = drawHeader(pageNum);

  if (list.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...BRAND.stone600);
    doc.text("No orders in this period.", margin, y + 4);
  }

  list.forEach((o, idx) => {
    if (y + rowH > maxContentY) {
      doc.addPage();
      pageNum += 1;
      y = drawHeader(pageNum);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(...BRAND.rowAlt);
      doc.rect(margin, y - 4.2, contentW, rowH, "F");
    }

    const cells = {
      id: shortId(orderId(o)),
      customer: String(o.customer_name || "Guest"),
      phone: String(o.phone || "—"),
      status: statusLabel(o.status),
      total: formatMoney(orderTotal(o)),
      date: formatDate(orderCreatedRaw(o)),
    };

    for (const col of cols) {
      let text = cells[col.key];
      const maxW = col.w - 4;
      doc.setFont("helvetica", col.key === "total" ? "bold" : "normal");
      doc.setFontSize(8);
      doc.setTextColor(...(col.key === "status" ? BRAND.stone600 : BRAND.carbon));
      while (doc.getTextWidth(text) > maxW && text.length > 3) {
        text = `${text.slice(0, -2)}…`;
      }
      const tx = col.align === "right" ? col.x + col.w - 2 : col.x + 2;
      doc.text(text, tx, y, col.align === "right" ? { align: "right" } : undefined);
    }

    y += rowH;
  });

  doc.setDrawColor(...BRAND.persimmon);
  doc.setLineWidth(0.4);
  doc.line(margin, Math.min(y - 2, maxContentY), pageW - margin, Math.min(y - 2, maxContentY));

  // Back-fill total page count on each footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFillColor(...BRAND.parchment);
    doc.rect(margin, footerY - 3, contentW * 0.55, 5, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...BRAND.stone400);
    doc.text(
      `${businessName}  ·  Admin orders export  ·  Page ${p}/${totalPages}`,
      margin,
      footerY
    );
  }

  const filename = `wabz-foods-orders-${stamp}.pdf`;
  return { doc, filename };
}

/**
 * Build and download a branded orders summary PDF.
 * @param {object[]} orders
 * @param {object} [options]
 */
export async function downloadOrdersReportPdf(orders, options = {}) {
  const { doc, filename } = buildOrdersReportPdf(orders, options);
  doc.save(filename);
  return filename;
}
