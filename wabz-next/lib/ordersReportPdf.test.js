import { describe, it, expect } from "vitest";
import { buildOrdersReportPdf } from "./ordersReportPdf.js";

describe("orders report PDF", () => {
  it("builds a branded multi-order report", () => {
    const orders = [
      {
        id: "ord_aaaa1111bbbb",
        customer_name: "Rozi",
        phone: "+256750260654",
        status: "preparing",
        total: 25000,
        created_date: "2026-09-16T10:00:00Z",
      },
      {
        id: "ord_cccc2222dddd",
        customer_name: "Guest",
        phone: "",
        status: "delivered",
        total_amount: 12000,
        created_at: "2026-09-15T14:30:00Z",
      },
    ];

    const { doc, filename } = buildOrdersReportPdf(orders, { periodLabel: "Last 7 days" });
    expect(filename).toMatch(/^wabz-foods-orders-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    const bytes = doc.output("arraybuffer");
    expect(bytes.byteLength).toBeGreaterThan(500);
  });

  it("handles an empty order list", () => {
    const { doc, filename } = buildOrdersReportPdf([]);
    expect(filename).toMatch(/^wabz-foods-orders-/);
    expect(doc.getNumberOfPages()).toBe(1);
  });

  it("paginates when there are many orders", () => {
    const orders = Array.from({ length: 40 }, (_, i) => ({
      id: `ord_${String(i).padStart(12, "0")}`,
      customer_name: `Customer ${i}`,
      phone: "+256700000000",
      status: "pending",
      total: 1000 + i,
      created_date: "2026-09-16T10:00:00Z",
    }));
    const { doc } = buildOrdersReportPdf(orders);
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  });
});
