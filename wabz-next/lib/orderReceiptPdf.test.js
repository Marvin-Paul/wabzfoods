import { describe, it, expect } from "vitest";
import { buildOrderReceiptPdf, downloadOrderReceiptPdf } from "./orderReceiptPdf.js";

describe("order receipt PDF", () => {
  it("throws without an order", () => {
    expect(() => buildOrderReceiptPdf(null)).toThrow(/No order/);
  });

  it("builds a branded receipt for a sample order", () => {
    const order = {
      id: "ord_test_12345678",
      status: "preparing",
      payment_status: "unpaid",
      payment_method: "momo",
      payment_reference: "MOMO-99",
      order_type: "delivery",
      customer_name: "Rozi",
      phone: "+256750260654",
      address: "Plot 15, Kampala Road",
      created_date: "2026-09-16T10:00:00Z",
      total: 25000,
      discount_amount: 2000,
      promo_code: "WABZ10",
      items: [
        { name: "Rolex", qty: 2, price: 5000 },
        { name: "Chapati", qty: 1, price: 15000 },
      ],
    };

    const { doc, filename } = buildOrderReceiptPdf(order);
    expect(filename).toBe("wabz-foods-receipt-ORD_TEST.pdf");
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    const bytes = doc.output("arraybuffer");
    expect(bytes.byteLength).toBeGreaterThan(500);
  });

  it("downloadOrderReceiptPdf rejects without an order", async () => {
    await expect(downloadOrderReceiptPdf(null)).rejects.toThrow(/No order/);
  });
});
