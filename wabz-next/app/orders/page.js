"use client";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebaseClient";
import { mapOrder, normalizeOrderStatus } from "@/lib/supabase-data";
import { useCart } from "@/components/CartContext";
import DownloadOrderPdfButton from "@/components/DownloadOrderPdfButton";
import {
  Package,
  ArrowRight,
  ShoppingBag,
  Check,
  CookingPot,
  Bike,
  Home,
  Clock,
  Phone,
  Soup,
  UserRound,
  RotateCcw,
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

/* ── Status step tracker (icon-based, reused from LiveOrderTracker) ── */
const STATUS_STEPS = [
  { key: "pending", label: "Order Placed", icon: ShoppingBag },
  { key: "preparing", label: "Preparing", icon: CookingPot },
  { key: "ready", label: "Ready", icon: Check },
  { key: "out_for_delivery", label: "Out for Delivery", icon: Bike },
  { key: "delivered", label: "Delivered", icon: Home },
];

function StatusTracker({ status }) {
  const normalized = normalizeOrderStatus(status);
  const orderIdx = STATUS_STEPS.findIndex((s) => s.key === normalized);
  const cancelled = normalized === "cancelled";

  if (cancelled) {
    return <p className="text-sm text-red-600 font-medium">Order cancelled.</p>;
  }

  return (
    <div className="flex items-center gap-2 mt-3">
      {STATUS_STEPS.map((s, i) => {
        const Icon = s.icon;
        const done = orderIdx >= 0 && i <= orderIdx;
        const active = i === orderIdx;
        return (
          <React.Fragment key={s.key}>
            <div className="flex flex-col items-center gap-1.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-300 ${
                  done
                    ? "bg-persimmon text-white shadow-sm shadow-persimmon/20"
                    : "bg-stone-100 text-stone-400 border border-stone-200"
                } ${active ? "ring-3 ring-persimmon/20 scale-110" : ""}`}
              >
                <Icon size={14} />
              </div>
              <span
                className={`text-[9px] font-medium uppercase tracking-[0.1em] text-center leading-tight ${
                  done ? "text-stone-700" : "text-stone-400"
                }`}
              >
                {s.label.split(" ")[0]}
              </span>
            </div>
            {i < STATUS_STEPS.length - 1 && (
              <div
                className={`flex-1 h-0.5 self-center transition-all duration-300 ${
                  orderIdx >= 0 && i < orderIdx ? "bg-persimmon" : "bg-stone-200"
                }`}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

export default function MyOrders() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [mode, setMode] = useState("phone"); // "account" (signed in) | "phone" (guest/fallback)
  const [phone, setPhone] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const nameMapRef = useRef({});
  const productsRef = useRef({}); // item_id -> full product, for reorder
  const { addItem, updateQty, setOpen } = useCart();

  // Re-add every item from a past order to the cart, preserving quantities.
  const reorder = (o) => {
    o.items?.forEach((it) => {
      const p = productsRef.current[it.item_id];
      if (!p) return;
      addItem(p);
      if (it.qty > 1) updateQty(p.id, it.qty - 1);
    });
    setOpen(true);
  };

  // Track the signed-in Google account; account mode is the default when signed in.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setMode(fbUser ? "account" : "phone");
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Restore the last phone used for "My Orders"
  useEffect(() => {
    try {
      const saved = localStorage.getItem("wabz_track_phone");
      if (saved) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- restore from localStorage after hydration
        setPhone(saved);
      }
    } catch {
      // localStorage unavailable — fall through to the phone prompt
    }
  }, []);

  const phoneKey = phone.replace(/\D/g, "").slice(-9);
  const accountKey = user?.uid || null;

  const changePhone = () => {
    setPhone("");
    setPhoneInput("");
    try {
      localStorage.removeItem("wabz_track_phone");
    } catch {
      // ignore
    }
  };

  const savePhone = () => {
    const cleaned = phoneInput.trim();
    if (!cleaned) return;
    try {
      localStorage.setItem("wabz_track_phone", cleaned);
    } catch {
      // ignore
    }
    setPhone(cleaned);
  };

  // Load orders by account (user_id) when signed in, or by phone number otherwise.
  useEffect(() => {
    if (mode === "account" && !accountKey) return;
    if (mode === "phone" && !phone) return;
    let cancelled = false;
    const load = () => {
      let query = supabase
        .from("orders")
        .select("*, order_items(*)")
        .order("created_at", { ascending: false })
        .limit(50);
      if (mode === "account") {
        query = query.eq("user_id", accountKey);
      } else {
        query = query.ilike("phone", `%${phoneKey}%`);
      }
      return query
        .then(({ data }) => {
          if (!cancelled) setOrders((data || []).map((o) => mapOrder(o, nameMapRef.current)));
        })
        .catch((err) => console.error("Orders fetch failed:", err));
    };
    supabase
      .from("food_items")
      .select("item_id, name, price, image_url")
      .then(({ data }) => {
        const m = {};
        const pm = {};
        (data || []).forEach((f) => {
          m[f.item_id] = f.name;
          pm[f.item_id] = {
            id: f.item_id,
            name: f.name,
            price: f.price,
            image_url: f.image_url || "",
          };
        });
        nameMapRef.current = m;
        productsRef.current = pm;
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          load();
          setLoading(false);
        }
      });
    const interval = setInterval(() => load(), 4000);
    const channel = supabase
      .channel(`my-orders-${mode}-${accountKey || phoneKey || "guest"}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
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
  }, [mode, accountKey, phone, phoneKey]);

  const inAccountMode = mode === "account" && !!accountKey;
  const showPhonePrompt = mode === "phone";

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50/80 to-white">
      <div className="max-w-4xl mx-auto px-5 md:px-8 py-12 md:py-16">
        {/* Header */}
        <AnimatedSection>
          <div className="flex items-start justify-between gap-4 mb-10">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.25em] text-persimmon/70 mb-3 block">
                Order Tracking
              </span>
              <h1 className="font-display text-4xl md:text-5xl font-light text-stone-900 tracking-tight">
                My Orders
              </h1>
              <p className="text-stone-500 text-sm mt-2 max-w-lg">
                Track your orders in real time — from the kitchen to your doorstep.
              </p>
            </div>
            {showPhonePrompt && phone && (
              <button
                onClick={changePhone}
                className="shrink-0 inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-persimmon transition-colors"
              >
                <Phone size={12} /> Change phone
              </button>
            )}
          </div>
        </AnimatedSection>

        {/* Mode switcher */}
        {authReady && (
          <AnimatedSection delay={40}>
            <div className="flex flex-wrap items-center gap-2 mb-6">
              {user ? (
                <>
                  <button
                    onClick={() => setMode("account")}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-full border transition-all duration-200 ${
                      inAccountMode
                        ? "bg-stone-900 text-white border-stone-900 shadow-sm"
                        : "bg-white text-stone-600 border-stone-200 hover:border-stone-400"
                    }`}
                  >
                    <UserRound size={13} /> My account orders
                  </button>
                  <button
                    onClick={() => setMode("phone")}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-full border transition-all duration-200 ${
                      mode === "phone"
                        ? "bg-stone-900 text-white border-stone-900 shadow-sm"
                        : "bg-white text-stone-600 border-stone-200 hover:border-stone-400"
                    }`}
                  >
                    <Phone size={13} /> Track by phone
                  </button>
                </>
              ) : null}
            </div>
          </AnimatedSection>
        )}

        {!authReady ? (
          /* Waiting for the auth state to resolve */
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <div
                key={i}
                className="h-44 bg-white rounded-2xl border border-stone-200 animate-pulse p-6"
              >
                <div className="h-4 w-1/3 bg-stone-100 rounded mb-4" />
                <div className="h-6 w-1/2 bg-stone-100 rounded mb-3" />
                <div className="h-3 w-full bg-stone-100 rounded" />
              </div>
            ))}
          </div>
        ) : showPhonePrompt && !phone ? (
          /* Phone prompt (guests, or signed-in users who chose "Track by phone") */
          <AnimatedSection delay={80}>
            <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xl shadow-stone-900/5 p-6 md:p-8 max-w-2xl">
              <div className="w-12 h-12 rounded-2xl bg-persimmon/10 flex items-center justify-center mb-4">
                <Phone size={22} className="text-persimmon" />
              </div>
              <h2 className="font-display text-xl font-semibold text-stone-900 mb-1">
                Find your orders
              </h2>
              <p className="text-sm text-stone-500 mb-5 max-w-sm">
                Enter the phone number you used when placing your orders.
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") savePhone();
                  }}
                  placeholder="+256 700 000 000"
                  inputMode="tel"
                  className="flex-1 px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-persimmon focus:ring-1 focus:ring-persimmon/20 transition-all"
                />
                <button
                  onClick={savePhone}
                  disabled={!phoneInput.trim()}
                  className="inline-flex items-center justify-center gap-2 bg-stone-900 text-white px-6 py-2.5 rounded-xl text-sm font-semibold hover:bg-persimmon disabled:opacity-50 transition-all duration-300"
                >
                  View Orders <ArrowRight size={15} />
                </button>
              </div>
              {user && (
                <p className="text-xs text-stone-400 mt-4">
                  Signed in as <span className="font-medium text-stone-600">{user.email}</span> —{" "}
                  <button
                    onClick={() => setMode("account")}
                    className="text-persimmon hover:underline font-medium"
                  >
                    view my account orders instead
                  </button>
                </p>
              )}
            </div>
          </AnimatedSection>
        ) : loading ? (
          /* Loading */
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <div
                key={i}
                className="h-44 bg-white rounded-2xl border border-stone-200 animate-pulse p-6"
              >
                <div className="h-4 w-1/3 bg-stone-100 rounded mb-4" />
                <div className="h-6 w-1/2 bg-stone-100 rounded mb-3" />
                <div className="h-3 w-full bg-stone-100 rounded" />
              </div>
            ))}
          </div>
        ) : orders.length === 0 ? (
          /* Empty state */
          <AnimatedSection delay={100}>
            <div className="flex flex-col items-center justify-center py-20 text-center max-w-md mx-auto">
              <div className="w-16 h-16 rounded-2xl bg-stone-100 flex items-center justify-center mb-6 border border-stone-200">
                <Package size={28} className="text-stone-400" />
              </div>
              <h2 className="font-display text-2xl font-light text-stone-900 mb-2">
                No orders yet
              </h2>
              <p className="text-sm text-stone-500 mb-8">
                {inAccountMode
                  ? "No orders have been placed from your account yet."
                  : `No orders found for ${phone}. Double-check the number you used when ordering.`}
              </p>
              <Link
                href="/"
                className="inline-flex items-center gap-2 bg-stone-900 text-white px-8 py-4 rounded-xl text-sm font-semibold hover:bg-persimmon transition-all duration-300 shadow-lg shadow-stone-900/10 group"
              >
                <Soup size={15} />
                Browse Menu
                <ArrowRight
                  size={15}
                  className="transition-transform duration-300 group-hover:translate-x-1"
                />
              </Link>
              <button
                onClick={() => (inAccountMode ? setMode("phone") : changePhone())}
                className="mt-4 text-xs text-stone-500 hover:text-persimmon transition-colors underline underline-offset-2"
              >
                {inAccountMode ? "Track by phone instead" : "Use a different phone number"}
              </button>
            </div>
          </AnimatedSection>
        ) : (
          /* Orders list */
          <div className="space-y-5">
            {inAccountMode && (
              <p className="text-xs text-stone-400 flex items-center gap-1.5">
                <UserRound size={12} />
                Signed in as <span className="font-medium text-stone-600">{user?.email}</span>
              </p>
            )}
            {orders.map((o, idx) => (
              <AnimatedSection key={o.id} delay={Math.min(idx * 80, 400)}>
                <div className="bg-white rounded-2xl border border-stone-200/80 shadow-md shadow-stone-900/5 p-5 md:p-6 hover:shadow-lg hover:border-stone-300 transition-all duration-300">
                  {/* Header */}
                  <div className="flex flex-wrap justify-between gap-3 items-start">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.15em] text-stone-400 flex items-center gap-1.5">
                        <Clock size={11} />
                        {new Date(o.created_date).toLocaleString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                          hour12: true,
                        })}
                      </p>
                      <h3 className="font-display text-xl font-semibold text-stone-900 mt-1">
                        Order &middot; UGX {Number(o.total).toLocaleString()}
                      </h3>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] px-3 py-1.5 rounded-full border ${
                        o.payment_status === "paid"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                      }`}
                    >
                      {o.payment_status === "paid"
                        ? "Paid"
                        : o.order_type === "delivery"
                          ? "Pay on delivery"
                          : "Pay on pickup"}
                    </span>
                  </div>

                  {/* Items */}
                  <ul className="mt-4 text-sm text-stone-600 space-y-1.5">
                    {o.items?.map((it, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <span className="text-stone-400">&bull;</span>
                        {it.qty}× {it.name}
                        <span className="text-stone-400 ml-auto tabular-nums">
                          UGX {(it.price * it.qty).toLocaleString()}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {/* Status tracker */}
                  <div className="mt-4 pt-4 border-t border-stone-100">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-stone-500 mb-1">
                      Status
                    </p>
                    <StatusTracker status={o.status} />
                  </div>

                  {/* Actions */}
                  <div className="mt-4 pt-4 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-stone-400">
                      {o.payment_status === "paid"
                        ? "Paid"
                        : o.payment_method === "momo"
                          ? "Pay via MTN MoMo"
                          : o.payment_method === "airtel"
                            ? "Pay via Airtel Money"
                            : o.order_type === "delivery"
                              ? "Pay on delivery"
                              : "Pay on pickup"}
                      {o.discount_amount > 0 &&
                        ` · ${o.promo_code ? o.promo_code + " " : ""}discount`}
                    </span>
                    <div className="flex items-center gap-2">
                      <DownloadOrderPdfButton order={o} variant="ghost" label="Download PDF" />
                      <button
                        onClick={() => reorder(o)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-persimmon hover:text-stone-900 border border-persimmon/30 hover:border-stone-900 px-4 py-2 rounded-xl transition-all duration-200"
                      >
                        <RotateCcw size={13} />
                        Order Again
                      </button>
                    </div>
                  </div>
                </div>
              </AnimatedSection>
            ))}
          </div>
        )}

        {/* Footer link */}
        <AnimatedSection delay={300}>
          <div className="mt-12 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm text-stone-500 hover:text-persimmon transition-colors group"
            >
              Back to menu{" "}
              <ArrowRight
                size={14}
                className="transition-transform duration-300 group-hover:translate-x-1"
              />
            </Link>
          </div>
        </AnimatedSection>
      </div>
    </div>
  );
}
