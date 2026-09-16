/**
 * Branded Wabz Foods order receipt PDF (client-side via jspdf).
 * Visual language matches site brand: persimmon accent, stone ink, wordmark.
 */

import { jsPDF } from "jspdf";
import { DEFAULT_SETTINGS } from "./supabase-data.js";

const BRAND = {
  persimmon: [227, 66, 52], // #e34234
  amber: [251, 191, 36], // #fbbf24
  carbon: [28, 25, 23], // #1c1917
  stone600: [87, 83, 78],
  stone400: [168, 162, 158],
  stone200: [231, 229, 228],
  parchment: [250, 250, 249], // #fafaf9
  white: [255, 255, 255],
  emerald: [16, 185, 129],
};

function paymentLabel(method) {
  if (method === "momo") return "MTN MoMo";
  if (method === "airtel") return "Airtel Money";
  if (method === "pay_on_delivery") return "Cash on Delivery";
  return method ? String(method).replace(/_/g, " ") : "Pay on delivery";
}

function formatMoney(n) {
  return `UGX ${Number(n || 0).toLocaleString("en-UG")}`;
}

function formatDate(value) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString("en-UG", {
      weekday: "short",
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

function formatWhatsApp(value) {
  const digits = String(value || DEFAULT_SETTINGS.whatsapp).replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("256")) {
    return `+${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`;
  }
  return value || DEFAULT_SETTINGS.phone;
}

function shortId(id) {
  const s = String(id || "");
  return s.length > 10 ? s.slice(0, 8).toUpperCase() : s.toUpperCase() || "————";
}

/**
 * @param {object} order - mapped order from mapOrder()
 * @param {{ contactPhone?: string, whatsapp?: string, businessName?: string, address?: string }} [options]
 * @returns {{ doc: import("jspdf").jsPDF, filename: string }}
 */
export function buildOrderReceiptPdf(order, options = {}) {
  if (!order) throw new Error("No order to export");

  const businessName = options.businessName || DEFAULT_SETTINGS.name;
  const contactPhone = options.contactPhone || DEFAULT_SETTINGS.phone;
  const whatsapp = formatWhatsApp(options.whatsapp || DEFAULT_SETTINGS.whatsapp);
  const bizAddress = options.address || DEFAULT_SETTINGS.address;

  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 18;
  const contentW = pageW - margin * 2;
  let y = 0;

  // Full-bleed parchment wash
  doc.setFillColor(...BRAND.parchment);
  doc.rect(0, 0, pageW, doc.internal.pageSize.getHeight(), "F");

  // Top accent bar (persimmon → amber)
  doc.setFillColor(...BRAND.persimmon);
  doc.rect(0, 0, pageW * 0.62, 4.5, "F");
  doc.setFillColor(...BRAND.amber);
  doc.rect(pageW * 0.62, 0, pageW * 0.38, 4.5, "F");

  y = 18;

  // Brand wordmark
  doc.setTextColor(...BRAND.carbon);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("Wabz", margin, y);
  const wabzW = doc.getTextWidth("Wabz");
  doc.setTextColor(...BRAND.persimmon);
  doc.text(" Foods", margin + wabzW, y);

  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.stone600);
  doc.text("Local  ·  Fast  ·  Crafted Fresh", margin, y);

  y += 4;
  doc.setDrawColor(...BRAND.stone200);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageW - margin, y);

  y += 10;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...BRAND.persimmon);
  doc.text("ORDER RECEIPT", margin, y);

  y += 8;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...BRAND.carbon);
  doc.text(`Order #${shortId(order.id)}`, margin, y);

  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...BRAND.stone600);
  doc.text(formatDate(order.created_date || order.created_at), margin, y);

  // Status + payment chips (right column)
  const statusLabel = String(order.status || "pending").replace(/_/g, " ");
  const payLabel =
    order.payment_status === "paid" ? "Paid" : paymentLabel(order.payment_method);
  const orderType =
    order.order_type === "delivery"
      ? "Delivery"
      : order.order_type === "pickup"
        ? "Pickup"
        : order.order_type
          ? String(order.order_type)
          : "Order";

  const chipY = y - 14;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.stone600);
  doc.text(orderType.toUpperCase(), pageW - margin, chipY, { align: "right" });

  doc.setFontSize(10);
  doc.setTextColor(...BRAND.carbon);
  doc.text(statusLabel.replace(/\b\w/g, (c) => c.toUpperCase()), pageW - margin, chipY + 5, {
    align: "right",
  });

  doc.setFontSize(8);
  doc.setTextColor(
    ...(order.payment_status === "paid" ? BRAND.emerald : [180, 83, 9])
  );
  doc.text(payLabel, pageW - margin, chipY + 10, { align: "right" });

  y += 8;
  doc.setDrawColor(...BRAND.stone200);
  doc.line(margin, y, pageW - margin, y);
  y += 8;

  // Customer block
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.stone400);
  doc.text("CUSTOMER", margin, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(...BRAND.carbon);
  doc.text(order.customer_name || "Guest", margin, y);
  y += 5;
  doc.setFontSize(9);
  doc.setTextColor(...BRAND.stone600);
  if (order.phone) {
    doc.text(order.phone, margin, y);
    y += 4.5;
  }
  if (order.order_type === "delivery" && order.address) {
    const addrLines = doc.splitTextToSize(order.address, contentW);
    doc.text(addrLines, margin, y);
    y += addrLines.length * 4.2;
  }
  if (order.payment_reference) {
    y += 1;
    doc.setTextColor(...BRAND.stone400);
    doc.setFontSize(8);
    doc.text(`Ref: ${order.payment_reference}`, margin, y);
    y += 4;
  }

  y += 4;
  doc.setDrawColor(...BRAND.stone200);
  doc.line(margin, y, pageW - margin, y);
  y += 8;

  // Items header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.stone400);
  doc.text("ITEM", margin, y);
  doc.text("QTY", margin + contentW * 0.58, y);
  doc.text("AMOUNT", pageW - margin, y, { align: "right" });
  y += 3;
  doc.setDrawColor(...BRAND.persimmon);
  doc.setLineWidth(0.45);
  doc.line(margin, y, pageW - margin, y);
  y += 6;
  doc.setLineWidth(0.3);

  const items = order.items || [];
  items.forEach((it) => {
    if (y > 250) {
      doc.addPage();
      doc.setFillColor(...BRAND.parchment);
      doc.rect(0, 0, pageW, doc.internal.pageSize.getHeight(), "F");
      y = 20;
    }
    const name = it.name || "Item";
    const qty = Number(it.qty) || 1;
    const lineTotal = (Number(it.price) || 0) * qty;
    const nameLines = doc.splitTextToSize(name, contentW * 0.55);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...BRAND.carbon);
    doc.text(nameLines, margin, y);

    doc.setFontSize(9);
    doc.setTextColor(...BRAND.stone600);
    doc.text(String(qty), margin + contentW * 0.58, y);
    doc.text(formatMoney(lineTotal), pageW - margin, y, { align: "right" });

    y += Math.max(nameLines.length * 4.5, 6) + 2;
  });

  y += 2;
  doc.setDrawColor(...BRAND.stone200);
  doc.line(margin, y, pageW - margin, y);
  y += 7;

  // Totals
  const subtotal =
    items.reduce((sum, it) => sum + (Number(it.price) || 0) * (Number(it.qty) || 1), 0) ||
    Number(order.total) ||
    0;
  const discount = Number(order.discount_amount) || 0;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...BRAND.stone600);
  doc.text("Subtotal", margin, y);
  doc.text(formatMoney(subtotal), pageW - margin, y, { align: "right" });
  y += 5;

  if (discount > 0) {
    doc.setTextColor(...BRAND.emerald);
    const discLabel = order.promo_code ? `Discount (${order.promo_code})` : "Discount";
    doc.text(discLabel, margin, y);
    doc.text(`-${formatMoney(discount)}`, pageW - margin, y, { align: "right" });
    y += 5;
  }

  y += 2;
  doc.setFillColor(...BRAND.carbon);
  doc.roundedRect(margin, y - 5, contentW, 12, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...BRAND.white);
  doc.text("Total", margin + 4, y + 2.5);
  doc.text(formatMoney(order.total ?? order.total_amount), pageW - margin - 4, y + 2.5, {
    align: "right",
  });
  y += 16;

  // Contact / thank-you
  doc.setDrawColor(...BRAND.stone200);
  doc.line(margin, y, pageW - margin, y);
  y += 8;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...BRAND.carbon);
  doc.text("Thank you for ordering with Wabz Foods", margin, y);
  y += 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.stone600);
  doc.text(`WhatsApp  ${whatsapp}`, margin, y);
  y += 4;
  doc.text(`Phone  ${contactPhone}`, margin, y);
  if (bizAddress) {
    y += 4;
    doc.text(bizAddress, margin, y);
  }

  y += 10;
  doc.setFontSize(7);
  doc.setTextColor(...BRAND.stone400);
  doc.text(
    `${businessName}  ·  Order confirmation slip  ·  ${shortId(order.id)}`,
    margin,
    y
  );

  // Bottom accent
  const pageH = doc.internal.pageSize.getHeight();
  doc.setFillColor(...BRAND.persimmon);
  doc.rect(0, pageH - 3, pageW, 3, "F");

  const filename = `wabz-foods-receipt-${shortId(order.id)}.pdf`;
  return { doc, filename };
}

/**
 * Build and download a branded order receipt PDF.
 * @param {object} order
 * @param {object} [options]
 */
export async function downloadOrderReceiptPdf(order, options = {}) {
  const { doc, filename } = buildOrderReceiptPdf(order, options);
  doc.save(filename);
  return filename;
}
