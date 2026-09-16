"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { auth } from "@/lib/firebaseClient";
import { onAuthStateChanged } from "firebase/auth";
import { DEFAULT_SETTINGS, LOYALTY, pointsForOrder, pointsToDiscount } from "@/lib/supabase-data";
import { useCart } from "@/components/CartContext";
import { Image } from "@/components/ui/image";
import {
  ArrowLeft,
  Loader2,
  Clock,
  Truck,
  Phone,
  AlertTriangle,
  ShoppingBag,
  Soup,
  ArrowRight,
  Smartphone,
  Banknote,
  BadgePercent,
  Gift,
  Check,
} from "lucide-react";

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

export default function Checkout() {
  const { items, total, clearCart } = useCart();
  const router = useRouter();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("site_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data) setSettings({ ...DEFAULT_SETTINGS, ...data });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const [form, setForm] = useState({
    customer_name: "",
    phone: "",
    address: "",
    notes: "",
    order_type: "delivery",
    payment_method: "pay_on_delivery",
    payment_reference: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Loyalty + saved addresses (signed-in customers only).
  const [profile, setProfile] = useState(null);
  const [redeemPoints, setRedeemPoints] = useState(false);

  // Promo code state.
  const [promoInput, setPromoInput] = useState("");
  const [promo, setPromo] = useState(null);
  const [promoError, setPromoError] = useState("");
  const [promoLoading, setPromoLoading] = useState(false);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  // Load the customer's loyalty balance and saved addresses when signed in.
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser?.email) {
        if (!cancelled) setProfile(null);
        return;
      }
      supabase
        .from("profiles")
        .select("points, addresses, full_name, phone")
        .ilike("email", fbUser.email)
        .maybeSingle()
        .then(async (res) => {
          let data = res.data;
          if (res.error && /phone|42703|PGRST204/i.test(res.error.message || "")) {
            const retry = await supabase
              .from("profiles")
              .select("points, addresses, full_name")
              .ilike("email", fbUser.email)
              .maybeSingle();
            data = retry.data;
          }
          if (cancelled || !data) return;
          setProfile(data);
          setForm((f) => ({
            ...f,
            customer_name: f.customer_name || data.full_name || "",
            phone: f.phone || data.phone || "",
          }));
        })
        .catch(() => {});
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // Delivery orders carry the configured delivery fee; pickup orders don't.
  const deliveryFee = form.order_type === "delivery" ? Number(settings?.delivery_fee) || 0 : 0;

  // Promo discount (validated against the promo_codes table).
  const promoDiscount = promo
    ? Math.min(
        promo.discount_type === "percent"
          ? Math.round(((total + deliveryFee) * promo.discount_value) / 100)
          : promo.discount_value,
        promo.max_discount || Number.MAX_SAFE_INTEGER
      )
    : 0;

  // Loyalty points: exchange 100 points for UGX 5,000 off.
  const balancePoints = Number(profile?.points) || 0;
  const pointsDiscount = redeemPoints ? pointsToDiscount(balancePoints) : 0;

  const discountTotal = promoDiscount + pointsDiscount;
  const grandTotal = Math.max(0, total + deliveryFee - discountTotal);

  const applyPromo = async () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    setPromoError("");
    setPromoLoading(true);
    try {
      const { data, error } = await supabase
        .from("promo_codes")
        .select("*")
        .eq("code", code)
        .maybeSingle();
      if (error || !data) {
        // PGRST205 = relation missing (migration not applied yet).
        if (/PGRST205|does not exist|schema cache/i.test(error?.message || error?.code || "")) {
          setPromoError("Promo codes aren't set up yet. Ask the kitchen to apply the latest SQL.");
        } else {
          setPromoError("That promo code doesn't exist.");
        }
        setPromo(null);
        return;
      }
      if (!data.active) {
        setPromoError("That promo code is no longer active.");
        setPromo(null);
        return;
      }
      if (data.expires_at && new Date(data.expires_at) < new Date()) {
        setPromoError("That promo code has expired.");
        setPromo(null);
        return;
      }
      if (data.max_uses && data.used_count >= data.max_uses) {
        setPromoError("That promo code has reached its usage limit.");
        setPromo(null);
        return;
      }
      const subtotal = total + deliveryFee;
      if (subtotal < Number(data.min_order || 0)) {
        setPromoError(
          `This code needs a minimum order of UGX ${Number(data.min_order).toLocaleString()}.`
        );
        setPromo(null);
        return;
      }
      setPromo(data);
      setPromoInput("");
    } catch {
      setPromoError("Couldn't validate that code. Please try again.");
      setPromo(null);
    } finally {
      setPromoLoading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (items.length === 0) return;
    if (!form.customer_name || !form.phone || (form.order_type === "delivery" && !form.address)) {
      setError("Please complete your name, phone and delivery address.");
      return;
    }
    if (
      ["momo", "airtel"].includes(form.payment_method) &&
      !form.payment_reference.replace(/\D/g, "")
    ) {
      setError("Enter the phone number you'll pay from for mobile money.");
      return;
    }
    setSubmitting(true);
    try {
      const orderId = "order_" + Date.now();
      const fbUser = auth.currentUser;
      const pointsEarned = pointsForOrder(total);
      const pointsUsed = redeemPoints
        ? Math.floor(balancePoints / LOYALTY.redeemUnit) * LOYALTY.redeemUnit
        : 0;
      const { error: orderError } = await supabase.from("orders").insert({
        order_id: orderId,
        user_id: fbUser?.uid || null,
        order_type: form.order_type,
        status: "pending",
        payment_status: "unpaid",
        payment_method: form.payment_method,
        payment_reference: form.payment_reference.trim(),
        promo_code: promo?.code || null,
        discount_amount: discountTotal,
        points_earned: pointsEarned,
        points_used: pointsUsed,
        total_amount: grandTotal,
        customer_name: form.customer_name,
        phone: form.phone,
        address: form.address,
        notes: form.notes,
        status_updated_at: new Date().toISOString(),
      });
      if (orderError) throw orderError;

      // Insert items into the order_items table (separate relation)
      if (items.length > 0) {
        const { error: itemsError } = await supabase.from("order_items").insert(
          items.map((i) => ({
            order_id: orderId,
            item_id: i.id,
            price: i.price,
            quantity: i.qty,
          }))
        );
        if (itemsError) throw itemsError;
      }

      // Bump promo usage. Firebase ≠ Supabase Auth, so anon RLS blocks UPDATEs;
      // /api/promo/claim uses the service role (and prefers claim_promo_code RPC).
      if (promo?.code) {
        const claimRes = await fetch("/api/promo/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: promo.code }),
        });
        if (!claimRes.ok) {
          console.warn("Promo claim failed after order insert:", await claimRes.text());
        }
      }

      // Update the customer's loyalty balance (earn minus redeemed).
      if (fbUser?.email) {
        await supabase
          .from("profiles")
          .update({ points: balancePoints - pointsUsed + pointsEarned })
          .ilike("email", fbUser.email);
      }

      clearCart();
      router.push("/order-success?session_id=" + orderId);
    } catch (err) {
      setError(err?.message || "Could not start checkout. Please try again.");
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-stone-50/80 to-white flex items-center justify-center px-5 py-24">
        <div className="text-center max-w-md">
          <div className="w-16 h-16 rounded-2xl bg-stone-100 flex items-center justify-center mx-auto mb-6">
            <ShoppingBag size={28} className="text-stone-400" />
          </div>
          <h1 className="font-display text-3xl md:text-4xl font-light text-stone-900 mb-3">
            Your cart is empty
          </h1>
          <p className="text-stone-500 text-sm mb-8">
            Add a few dishes before checking out. We have plenty of delicious options waiting for
            you!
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
        </div>
      </div>
    );
  }

  const openStatus = (() => {
    const { opening_time, closing_time } = settings || {};
    if (!opening_time || !closing_time) return null;
    const now = new Date();
    const cur = now.getHours() * 60 + now.getMinutes();
    const [oh, om] = opening_time.split(":").map(Number);
    const [ch, cm] = closing_time.split(":").map(Number);
    const open = oh * 60 + om;
    const close = ch * 60 + cm;
    const isOpen = close <= open ? cur >= open || cur < close : cur >= open && cur < close;
    let minsUntil = null;
    if (isOpen) {
      minsUntil = close > open ? close - cur : 24 * 60 - cur + close;
    }
    return {
      isOpen,
      minsUntil,
      hours: `${opening_time} \u2013 ${closing_time}`,
    };
  })();

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50/80 to-white">
      <div className="max-w-5xl mx-auto px-5 md:px-8 py-12 md:py-16">
        <AnimatedSection>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm text-stone-500 hover:text-persimmon transition-colors mb-8 group"
          >
            <ArrowLeft
              size={15}
              className="transition-transform duration-300 group-hover:-translate-x-1"
            />
            Back to menu
          </Link>
        </AnimatedSection>

        <AnimatedSection delay={50}>
          <div className="mb-10">
            <span className="text-[11px] font-semibold uppercase tracking-[0.25em] text-persimmon/70 mb-3 block">
              Checkout
            </span>
            <h1 className="font-display text-4xl md:text-5xl font-light text-stone-900 tracking-tight">
              Complete your order
            </h1>
            <p className="text-stone-500 text-sm mt-2 max-w-lg">
              Fill in your details and we&apos;ll take care of the rest. Fresh ingredients, cooked
              to order, delivered to your door.
            </p>
          </div>
        </AnimatedSection>

        {openStatus && (
          <AnimatedSection delay={80}>
            <div
              className={`mb-8 rounded-xl border px-5 py-3.5 flex items-center gap-3 text-sm ${
                openStatus.isOpen
                  ? openStatus.minsUntil <= 30
                    ? "bg-amber-50 border-amber-200 text-amber-800"
                    : "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-stone-100 border-stone-200 text-stone-600"
              }`}
            >
              <div
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  openStatus.isOpen
                    ? openStatus.minsUntil <= 30
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                    : "bg-stone-400"
                }`}
              />
              {openStatus.isOpen ? (
                <>
                  <span className="font-semibold">
                    {openStatus.minsUntil <= 30 ? "Closing soon!" : "We\u2019re open!"}
                  </span>
                  <span className="opacity-80">
                    {openStatus.minsUntil <= 30
                      ? `Order within ${openStatus.minsUntil} minutes.`
                      : `Open until ${settings?.closing_time || ""}.`}
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle size={16} className="shrink-0" />
                  <span className="font-semibold">We\u2019re closed</span>
                  <span className="opacity-80">
                    Open {openStatus.hours}. Orders will be processed when we reopen.
                  </span>
                </>
              )}
            </div>
          </AnimatedSection>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 lg:gap-12">
          <AnimatedSection delay={100} className="lg:col-span-3">
            <form
              onSubmit={submit}
              className="bg-white rounded-2xl border border-stone-200/80 shadow-xl shadow-stone-900/5 p-6 md:p-8 space-y-5"
            >
              <h2 className="font-display text-xl font-semibold text-stone-900 mb-2">
                Your Details
              </h2>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-500">
                    Full Name
                  </label>
                  <input
                    value={form.customer_name}
                    onChange={(e) => set("customer_name", e.target.value)}
                    placeholder="e.g. John Doe"
                    className="mt-1.5 w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-persimmon focus:ring-1 focus:ring-persimmon/20 transition-all"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-500">
                    Phone
                  </label>
                  <input
                    value={form.phone}
                    onChange={(e) => set("phone", e.target.value)}
                    placeholder="+256 700 000 000"
                    className="mt-1.5 w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-persimmon focus:ring-1 focus:ring-persimmon/20 transition-all"
                  />
                </div>
              </div>

              <div className="flex gap-2">
                {["delivery", "pickup"].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => set("order_type", t)}
                    className={`flex-1 py-3 rounded-xl text-sm font-medium capitalize transition-all duration-200 ${
                      form.order_type === t
                        ? "bg-stone-900 text-white shadow-lg shadow-stone-900/10"
                        : "bg-stone-50 border border-stone-200 text-stone-600 hover:border-stone-400"
                    }`}
                  >
                    {t === "delivery" ? (
                      <>
                        <Truck size={13} className="inline mr-1.5" />
                        {t}
                      </>
                    ) : (
                      t
                    )}
                  </button>
                ))}
              </div>

              {form.order_type === "delivery" && (
                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-500">
                    Delivery Address
                  </label>
                  <textarea
                    value={form.address}
                    onChange={(e) => set("address", e.target.value)}
                    rows={2}
                    placeholder="Street, building, landmark…"
                    className="mt-1.5 w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-persimmon focus:ring-1 focus:ring-persimmon/20 transition-all resize-none"
                  />
                </div>
              )}

              <div>
                <label className="text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-500">
                  Notes <span className="font-normal normal-case text-stone-400">(optional)</span>
                </label>
                <input
                  value={form.notes}
                  onChange={(e) => set("notes", e.target.value)}
                  placeholder="Allergies, gate instructions, special requests…"
                  className="mt-1.5 w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-persimmon focus:ring-1 focus:ring-persimmon/20 transition-all"
                />
              </div>

              {/* Payment method */}
              <div>
                <label className="text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-500">
                  Payment Method
                </label>
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    {
                      key: "pay_on_delivery",
                      label: "Cash on Delivery",
                      icon: Banknote,
                    },
                    {
                      key: "momo",
                      label: "MTN MoMo",
                      icon: Smartphone,
                      activeClass:
                        "bg-[#003057] text-[#FFC400] border-[#003057] shadow-lg shadow-[#003057]/20",
                      inactiveClass:
                        "bg-[#FFC400]/10 border border-[#FFC400]/50 text-stone-700 hover:border-[#FFC400]",
                      iconClass: "text-[#FFC400]",
                    },
                    {
                      key: "airtel",
                      label: "Airtel Money",
                      icon: Smartphone,
                      activeClass:
                        "bg-[#E20010] text-white border-[#E20010] shadow-lg shadow-[#E20010]/20",
                      inactiveClass:
                        "bg-red-50 border border-red-200 text-stone-700 hover:border-[#E20010]/60",
                      iconClass: "text-[#E20010]",
                    },
                  ].map((m) => {
                    const Icon = m.icon;
                    const active = form.payment_method === m.key;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => set("payment_method", m.key)}
                        className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border text-sm font-medium transition-all duration-200 ${
                          active
                            ? m.activeClass ||
                              "bg-stone-900 text-white border-stone-900 shadow-lg shadow-stone-900/10"
                            : m.inactiveClass ||
                              "bg-stone-50 border border-stone-200 text-stone-600 hover:border-stone-400"
                        }`}
                      >
                        <Icon size={16} className={active ? m.iconClass || "text-persimmon" : ""} />
                        {m.label}
                        {active && (
                          <Check
                            size={14}
                            className={`ml-auto ${m.key === "pay_on_delivery" ? "text-persimmon" : m.key === "momo" ? "text-[#FFC400]" : "text-white"}`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {["momo", "airtel"].includes(form.payment_method) && (
                  <div
                    className={`mt-3 p-4 rounded-xl border ${
                      form.payment_method === "momo"
                        ? "bg-[#FFC400]/10 border-[#FFC400]/40"
                        : "bg-red-50 border-red-200"
                    }`}
                  >
                    <label className="text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600">
                      {form.payment_method === "momo" ? "MTN MoMo" : "Airtel Money"} Number
                    </label>
                    <input
                      value={form.payment_reference}
                      onChange={(e) => set("payment_reference", e.target.value)}
                      inputMode="tel"
                      placeholder="+256 700 000 000"
                      className="mt-1.5 w-full px-3 py-2.5 bg-white border border-stone-200 rounded-xl text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-persimmon focus:ring-1 focus:ring-persimmon/20 transition-all"
                    />
                    <p className="text-[11px] text-stone-500 mt-1.5">
                      We&apos;ll confirm payment by sending a mobile money request to this number.
                    </p>
                  </div>
                )}
              </div>

              {/* Promo code */}
              <div>
                <label className="text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-500 flex items-center gap-1.5">
                  <BadgePercent size={13} /> Promo Code{" "}
                  <span className="font-normal normal-case text-stone-400">(optional)</span>
                </label>
                {promo ? (
                  <div className="mt-2 flex items-center justify-between p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="flex items-center gap-2.5">
                      <BadgePercent size={16} className="text-emerald-600" />
                      <div>
                        <p className="text-sm font-semibold text-emerald-800">{promo.code}</p>
                        <p className="text-[11px] text-emerald-700">
                          {promo.discount_type === "percent"
                            ? `${promo.discount_value}% off applied`
                            : `UGX ${Number(promo.discount_value).toLocaleString()} off applied`}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPromo(null)}
                      className="text-xs font-medium text-emerald-700 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <div className="mt-2 flex gap-2">
                    <input
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          applyPromo();
                        }
                      }}
                      placeholder="e.g. WELCOME10"
                      className="flex-1 px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm text-stone-900 uppercase placeholder:text-stone-400 placeholder:normal-case focus:outline-none focus:border-persimmon focus:ring-1 focus:ring-persimmon/20 transition-all"
                    />
                    <button
                      type="button"
                      onClick={applyPromo}
                      disabled={promoLoading || !promoInput.trim()}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl border border-stone-300 text-sm font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50 transition-all"
                    >
                      {promoLoading ? <Loader2 size={14} className="animate-spin" /> : "Apply"}
                    </button>
                  </div>
                )}
                {promoError && <p className="text-xs text-red-600 mt-1.5">{promoError}</p>}
              </div>

              {/* Loyalty points */}
              {profile && balancePoints >= LOYALTY.redeemUnit && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Gift size={16} className="text-amber-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-amber-900">
                        {balancePoints.toLocaleString()} loyalty points
                      </p>
                      <p className="text-[11px] text-amber-800 mt-0.5">
                        Redeem for UGX {pointsToDiscount(balancePoints).toLocaleString()} off this
                        order.
                      </p>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-medium text-amber-900 shrink-0">
                    Use
                    <input
                      type="checkbox"
                      checked={redeemPoints}
                      onChange={(e) => setRedeemPoints(e.target.checked)}
                      className="w-4 h-4 accent-amber-500"
                    />
                  </label>
                </div>
              )}

              {error && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-stone-900 text-white py-4 rounded-xl text-sm font-semibold uppercase tracking-[0.15em] hover:bg-persimmon disabled:opacity-60 transition-all duration-300 flex items-center justify-center gap-2 shadow-lg shadow-stone-900/10"
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" /> Placing order&hellip;
                  </>
                ) : (
                  `Place Order · UGX ${grandTotal.toLocaleString()}`
                )}
              </button>
              <p className="text-[11px] text-stone-400 text-center">
                {form.payment_method === "pay_on_delivery"
                  ? "Pay in cash on delivery or pickup."
                  : `You'll get a ${form.payment_method === "momo" ? "MTN MoMo" : "Airtel Money"} payment request at ${form.payment_reference || "your number"}.`}
              </p>
            </form>
          </AnimatedSection>

          <aside className="lg:col-span-2 space-y-5">
            <AnimatedSection delay={150}>
              <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xl shadow-stone-900/5 p-6">
                <h2 className="font-display text-lg font-semibold text-stone-900 mb-5 flex items-center gap-2">
                  <ShoppingBag size={16} className="text-persimmon" />
                  Order Summary
                </h2>
                <ul className="space-y-4">
                  {items.map((i) => (
                    <li key={i.id} className="flex gap-3">
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-stone-100 shrink-0 border border-stone-200">
                        <Image
                          src={i.image_url}
                          alt={i.name}
                          fittingType="fill"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-stone-900 truncate">
                          {i.qty}× {i.name}
                        </p>
                        <p className="text-xs text-stone-500 mt-0.5">
                          UGX {(i.price * i.qty).toLocaleString()}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="mt-5 pt-4 border-t border-stone-100 space-y-1.5">
                  <div className="flex items-center justify-between text-sm text-stone-500">
                    <span>Subtotal</span>
                    <span className="tabular-nums">UGX {total.toLocaleString()}</span>
                  </div>
                  {form.order_type === "delivery" && deliveryFee > 0 && (
                    <div className="flex items-center justify-between text-sm text-stone-500">
                      <span>Delivery fee</span>
                      <span className="tabular-nums">UGX {deliveryFee.toLocaleString()}</span>
                    </div>
                  )}
                  {promoDiscount > 0 && (
                    <div className="flex items-center justify-between text-sm text-emerald-600">
                      <span>Promo ({promo.code})</span>
                      <span className="tabular-nums">-UGX {promoDiscount.toLocaleString()}</span>
                    </div>
                  )}
                  {pointsDiscount > 0 && (
                    <div className="flex items-center justify-between text-sm text-amber-600">
                      <span>Points discount</span>
                      <span className="tabular-nums">-UGX {pointsDiscount.toLocaleString()}</span>
                    </div>
                  )}
                  {pointsForOrder(total) > 0 && (
                    <div className="flex items-center justify-between text-xs text-stone-400">
                      <span>You&apos;ll earn</span>
                      <span className="tabular-nums">+{pointsForOrder(total)} points</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-sm font-medium text-stone-600">Total</span>
                    <span className="font-display text-2xl font-semibold text-stone-900 tabular-nums">
                      UGX {grandTotal.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            </AnimatedSection>

            {settings && (
              <AnimatedSection delay={200}>
                <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xl shadow-stone-900/5 p-6">
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-500 mb-4">
                    {settings.name || "Restaurant"}
                  </h3>
                  <div className="space-y-3.5">
                    {settings.opening_time && settings.closing_time && (
                      <div className="flex items-center gap-3 text-sm text-stone-600">
                        <div className="w-8 h-8 rounded-lg bg-stone-100 flex items-center justify-center shrink-0">
                          <Clock size={14} className="text-stone-500" />
                        </div>
                        <span>
                          Open{" "}
                          <span className="font-medium text-stone-900">
                            {settings.opening_time} &ndash; {settings.closing_time}
                          </span>
                        </span>
                      </div>
                    )}
                    {Number(settings.delivery_fee) > 0 && (
                      <div className="flex items-center gap-3 text-sm text-stone-600">
                        <div className="w-8 h-8 rounded-lg bg-stone-100 flex items-center justify-center shrink-0">
                          <Truck size={14} className="text-stone-500" />
                        </div>
                        <span>
                          Delivery{" "}
                          <span className="font-medium text-stone-900">
                            UGX {Number(settings.delivery_fee).toLocaleString()}
                          </span>
                        </span>
                      </div>
                    )}
                    {settings.phone && (
                      <div className="flex items-center gap-3 text-sm text-stone-600">
                        <div className="w-8 h-8 rounded-lg bg-stone-100 flex items-center justify-center shrink-0">
                          <Phone size={14} className="text-stone-500" />
                        </div>
                        <a
                          href={`tel:${settings.phone}`}
                          className="font-medium text-stone-900 hover:text-persimmon transition-colors"
                        >
                          {settings.phone}
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </AnimatedSection>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
