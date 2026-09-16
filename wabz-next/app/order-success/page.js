"use client";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { mapOrder, DEFAULT_SETTINGS, whatsappDigits } from "@/lib/supabase-data";
import LiveOrderTracker from "@/components/LiveOrderTracker";
import DownloadOrderPdfButton from "@/components/DownloadOrderPdfButton";
import FeedbackForm from "@/components/FeedbackForm";
import {
  CheckCircle2,
  Loader2,
  XCircle,
  ArrowRight,
  Soup,
  Flame,
  MessageCircle,
  Smartphone,
  Banknote,
  Copy,
} from "lucide-react";

/* ── Entrance animation hook ── */
function useInView(options = {}) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          obs.unobserve(el);
        }
      },
      { threshold: 0.1, ...options }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return [ref, inView];
}

function AnimatedSection({ children, className = "", delay = 0 }) {
  const [ref, inView] = useInView();
  return (
    <div
      ref={ref}
      className={`transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        inView ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
      } ${className}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

function paymentLabel(method) {
  if (method === "momo") return "MTN MoMo";
  if (method === "airtel") return "Airtel Money";
  if (method === "pay_on_delivery") return "Cash on Delivery";
  return method || "Pay on delivery";
}

export default function OrderSuccess() {
  const [state, setState] = useState("loading");
  const [orderId, setOrderId] = useState(null);
  const [order, setOrder] = useState(null);
  const [copied, setCopied] = useState(false);
  const [waNumber, setWaNumber] = useState(DEFAULT_SETTINGS.whatsapp);
  const nameMapRef = useRef({});

  useEffect(() => {
    supabase
      .from("site_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.whatsapp || data?.phone) {
          setWaNumber(data.whatsapp || data.phone);
        }
      })
      .catch(() => {});

    const params = new URLSearchParams(window.location.search);
    const session_id = params.get("session_id");
    if (!session_id) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sync from URL params after hydration
      setState("error");
      return;
    }
    setOrderId(session_id);

    supabase
      .from("food_items")
      .select("item_id, name")
      .then(({ data }) => {
        const m = {};
        (data || []).forEach((f) => {
          m[f.item_id] = f.name;
        });
        nameMapRef.current = m;
      })
      .catch(() => {});

    let cancelled = false;
    const load = () =>
      supabase
        .from("orders")
        .select("*, order_items(*)")
        .eq("order_id", session_id)
        .maybeSingle()
        .then(({ data }) => {
          if (cancelled) return;
          if (data) {
            setOrder(mapOrder(data, nameMapRef.current));
            setState("confirmed");
          } else {
            setState("error");
          }
        })
        .catch(() => {
          if (!cancelled) setState("error");
        });
    load();
    const interval = setInterval(load, 4000);
    const channel = supabase
      .channel(`order-success-${session_id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders", filter: `order_id=eq.${session_id}` },
        () => {
          if (!cancelled) load();
        }
      )
      .subscribe();
    return () => {
      cancelled = true;
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, []);

  const whatsappMessage = order
    ? `Hi Wabz Foods! I placed an order (${order.id}) for UGX ${Number(
        order.total
      ).toLocaleString()}. Please confirm.`
    : "";
  const waHref = order
    ? `https://wa.me/${whatsappDigits(waNumber)}?text=${encodeURIComponent(whatsappMessage)}`
    : null;

  const copySummary = async () => {
    if (!order) return;
    const lines = [
      `Wabz Foods order ${order.id}`,
      `Status: ${order.status.replace(/_/g, " ")}`,
      `Payment: ${paymentLabel(order.payment_method)}`,
      ...order.items.map((it) => `${it.qty}× ${it.name}`),
      `Total: UGX ${Number(order.total).toLocaleString()}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50/80 to-white px-5 py-24">
      <div className="w-full max-w-lg mx-auto text-center relative">
        {/* Decorative elements */}
        <div className="absolute top-0 left-0 w-32 h-32 bg-persimmon/5 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-40 h-40 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

        {state === "loading" && (
          <AnimatedSection>
            <div className="w-16 h-16 rounded-2xl bg-persimmon/10 flex items-center justify-center mx-auto mb-6">
              <Loader2 size={32} className="animate-spin text-persimmon" />
            </div>
            <h1 className="font-display text-3xl md:text-4xl font-light text-stone-900 tracking-tight">
              Confirming your order&hellip;
            </h1>
            <p className="text-stone-500 text-sm mt-3 max-w-xs mx-auto">
              Just a moment while we pull up your order details.
            </p>
          </AnimatedSection>
        )}

        {state === "confirmed" && order && (
          <>
            <AnimatedSection>
              <div className="w-20 h-20 rounded-2xl bg-emerald-50 flex items-center justify-center mx-auto mb-6 border-2 border-emerald-200">
                <CheckCircle2 size={44} className="text-emerald-500" />
              </div>
            </AnimatedSection>

            <AnimatedSection delay={100}>
              <span className="text-[11px] font-semibold uppercase tracking-[0.25em] text-emerald-600/70 mb-3 block">
                Order Received
              </span>
              <h1 className="font-display text-4xl md:text-5xl font-light text-stone-900 tracking-tight mb-4">
                Order confirmed!
              </h1>
              <p className="text-stone-500 text-sm md:text-base leading-relaxed max-w-sm mx-auto">
                Thanks! Your order is in — the kitchen is getting started. Track it live below.
              </p>
            </AnimatedSection>

            {/* Status timeline + payment */}
            <AnimatedSection delay={160}>
              <div className="mt-8 bg-white rounded-2xl border border-stone-200/80 shadow-xl shadow-stone-900/5 p-6 text-left">
                <div className="flex items-center justify-between mb-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-500">
                    Live Status
                  </p>
                  <span className="text-[10px] text-stone-400">
                    Order #{orderId?.slice(0, 8) || "————"}
                  </span>
                </div>
                <LiveOrderTracker status={order.status} />

                <div className="mt-6 pt-4 border-t border-stone-100 flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] px-3 py-1.5 rounded-full border ${
                      order.payment_status === "paid"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-amber-50 text-amber-700 border-amber-200"
                    }`}
                  >
                    {order.payment_status === "paid" ? "Paid" : paymentLabel(order.payment_method)}
                  </span>
                  {["momo", "airtel"].includes(order.payment_method) && order.payment_reference && (
                    <span className="inline-flex items-center gap-1.5 text-[10px] text-stone-500">
                      <Smartphone size={11} />
                      {order.payment_reference}
                    </span>
                  )}
                </div>

                <div className="mt-4 pt-4 border-t border-stone-100">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-500 mb-2">
                    Your Order
                  </p>
                  <ul className="text-sm text-stone-600 space-y-1">
                    {order.items?.map((it, i) => (
                      <li key={i} className="flex items-center justify-between gap-2">
                        <span>
                          {it.qty}× {it.name}
                        </span>
                        <span className="text-stone-400 tabular-nums">
                          UGX {(it.price * it.qty).toLocaleString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {order.discount_amount > 0 && (
                    <div className="flex items-center justify-between mt-2 text-sm text-emerald-600">
                      <span>
                        Discount
                        {order.promo_code ? ` (${order.promo_code})` : ""}
                      </span>
                      <span className="tabular-nums">
                        -UGX {Number(order.discount_amount).toLocaleString()}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-stone-100 font-semibold text-stone-900">
                    <span>Total</span>
                    <span className="tabular-nums">UGX {Number(order.total).toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </AnimatedSection>

            {/* Actions */}
            <AnimatedSection delay={220}>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-6">
                <Link
                  href="/track"
                  className="inline-flex items-center gap-2 bg-stone-900 text-white px-8 py-4 rounded-xl text-sm font-semibold hover:bg-persimmon transition-all duration-300 shadow-lg shadow-stone-900/10 group"
                >
                  Track Live
                  <ArrowRight
                    size={15}
                    className="transition-transform duration-300 group-hover:translate-x-1"
                  />
                </Link>
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-6 py-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-sm font-semibold hover:bg-emerald-100 transition-all duration-300"
                  >
                    <MessageCircle size={15} />
                    Confirm on WhatsApp
                  </a>
                )}
                <DownloadOrderPdfButton order={order} whatsapp={waNumber} />
                <button
                  onClick={copySummary}
                  className="inline-flex items-center gap-2 px-6 py-4 rounded-xl border border-stone-200 text-sm font-medium text-stone-600 hover:text-stone-900 hover:border-stone-400 transition-all duration-300"
                >
                  <Copy size={14} />
                  {copied ? "Copied!" : "Copy Summary"}
                </button>
              </div>
            </AnimatedSection>

            <AnimatedSection delay={260}>
              <div className="mt-8">
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 text-sm text-stone-500 hover:text-persimmon transition-colors"
                >
                  <Soup size={14} />
                  Browse Menu
                </Link>
              </div>
            </AnimatedSection>

            <AnimatedSection delay={280}>
              <div className="mt-10 max-w-md mx-auto text-left bg-white rounded-2xl border border-stone-200/80 p-5 shadow-sm">
                <FeedbackForm
                  title="How was your order?"
                  subtitle="A quick rating helps us keep improving."
                />
              </div>
            </AnimatedSection>

            <AnimatedSection delay={300}>
              <div className="mt-10 pt-8 border-t border-stone-100">
                <div className="flex items-center justify-center gap-2 text-xs text-stone-400">
                  <Flame size={12} className="text-persimmon" />
                  <span>
                    {order.payment_status === "paid"
                      ? "Payment confirmed"
                      : paymentLabel(order.payment_method)}
                    {" · "}
                    <Banknote size={11} className="inline" />
                    UGX {Number(order.total).toLocaleString()}
                  </span>
                </div>
              </div>
            </AnimatedSection>
          </>
        )}

        {state === "error" && (
          <AnimatedSection>
            <div className="w-16 h-16 rounded-2xl bg-red-50 flex items-center justify-center mx-auto mb-6 border-2 border-red-200">
              <XCircle size={32} className="text-red-500" />
            </div>
            <h1 className="font-display text-3xl md:text-4xl font-light text-stone-900 tracking-tight mb-3">
              Order not found
            </h1>
            <p className="text-stone-500 text-sm max-w-sm mx-auto">
              We couldn&apos;t find that order. If you just placed one, try refreshing in a moment
              or contact us directly.
            </p>
            <Link
              href="/"
              className="inline-block mt-8 text-persimmon font-medium hover:text-stone-900 transition-colors"
            >
              Back to menu →
            </Link>
          </AnimatedSection>
        )}
      </div>
    </div>
  );
}
