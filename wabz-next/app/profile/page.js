"use client";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebaseClient";
import { mapOrder, LOYALTY, pointsToDiscount } from "@/lib/supabase-data";
import { useCart } from "@/components/CartContext";
import {
  Gift,
  MapPin,
  Plus,
  Trash2,
  Loader2,
  Package,
  ArrowRight,
  Mail,
  RotateCcw,
  CheckCircle2,
} from "lucide-react";

function getAvatarColor(str) {
  if (!str) return "#e34234";
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = ((hash % 360) + 360) % 360;
  return `hsl(${hue}, 50%, 50%)`;
}

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const [addrLabel, setAddrLabel] = useState("");
  const [addrText, setAddrText] = useState("");
  const [savingAddr, setSavingAddr] = useState(false);
  const [addrMsg, setAddrMsg] = useState("");

  const nameMapRef = useRef({});
  const productsRef = useRef({});
  const { addItem, updateQty, setOpen } = useCart();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser) {
        router.replace("/login");
        return;
      }
      setUser(fbUser);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, [router]);

  // Load profile (points + addresses) and this account's order history.
  useEffect(() => {
    if (!user?.email) return;
    let cancelled = false;

    const loadProfile = async () => {
      const email = String(user.email).trim().toLowerCase();
      let { data, error } = await supabase
        .from("profiles")
        .select("points, addresses, full_name, phone")
        .ilike("email", email)
        .maybeSingle();
      if (error && /phone|42703|PGRST204/i.test(error.message || "")) {
        ({ data, error } = await supabase
          .from("profiles")
          .select("points, addresses, full_name")
          .ilike("email", email)
          .maybeSingle());
      }
      if (cancelled) return;
      if (data) {
        setProfile(data);
      } else {
        await supabase
          .from("profiles")
          .insert({ email, full_name: user.displayName || "" })
          .select()
          .then(({ data: d }) => {
            if (!cancelled && d) setProfile(d[0]);
          });
      }
    };

    Promise.all([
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
        .catch(() => {}),
      loadProfile(),
      supabase
        .from("orders")
        .select("*, order_items(*)")
        .eq("user_id", user.uid)
        .order("created_at", { ascending: false })
        .limit(10)
        .then(({ data }) => {
          if (!cancelled && data)
            setOrders((data || []).map((o) => mapOrder(o, nameMapRef.current)));
        })
        .catch(() => {}),
    ]).finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const addAddress = async (e) => {
    e.preventDefault();
    if (!addrText.trim()) return;
    setSavingAddr(true);
    setAddrMsg("");
    const list = Array.isArray(profile?.addresses) ? profile.addresses : [];
    const next = [...list, { label: addrLabel.trim() || "Home", text: addrText.trim() }];
    const { error } = await supabase
      .from("profiles")
      .update({ addresses: next })
      .ilike("email", user.email);
    if (error) {
      setAddrMsg("Couldn't save that address. Please try again.");
    } else {
      setProfile((p) => ({ ...p, addresses: next }));
      setAddrLabel("");
      setAddrText("");
      setAddrMsg("Address saved.");
    }
    setSavingAddr(false);
  };

  const removeAddress = async (index) => {
    const list = Array.isArray(profile?.addresses) ? profile.addresses : [];
    const next = list.filter((_, i) => i !== index);
    await supabase.from("profiles").update({ addresses: next }).ilike("email", user.email);
    setProfile((p) => ({ ...p, addresses: next }));
  };

  const reorder = (o) => {
    o.items?.forEach((it) => {
      const p = productsRef.current[it.item_id];
      if (!p) return;
      addItem(p);
      if (it.qty > 1) updateQty(p.id, it.qty - 1);
    });
    setOpen(true);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-stone-50/80 to-white flex items-center justify-center">
        <Loader2 size={20} className="animate-spin text-persimmon" />
      </div>
    );
  }

  const addresses = Array.isArray(profile?.addresses) ? profile.addresses : [];
  const points = Number(profile?.points) || 0;
  const nextReward =
    Math.floor(points / LOYALTY.redeemUnit) * LOYALTY.redeemUnit + LOYALTY.redeemUnit;

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50/80 to-white">
      <div className="max-w-4xl mx-auto px-5 md:px-8 py-12 md:py-16">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-stone-500 hover:text-persimmon transition-colors mb-8"
        >
          <ArrowRight size={14} className="rotate-180" />
          Back to menu
        </Link>

        {/* Profile header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 mb-10">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center text-xl font-bold text-white shrink-0"
            style={{ backgroundColor: getAvatarColor(user?.email || "") }}
          >
            {(user?.displayName || user?.email || "?").charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-3xl md:text-4xl font-light text-stone-900 tracking-tight">
              {user?.displayName || "My Account"}
            </h1>
            <p className="text-sm text-stone-500 flex items-center gap-2 mt-1">
              <Mail size={12} /> {user?.email}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Points card */}
          <div className="md:col-span-1 bg-white rounded-2xl border border-stone-200/80 shadow-xl shadow-stone-900/5 p-6">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center">
                <Gift size={16} className="text-amber-600" />
              </div>
              <h2 className="font-display text-lg font-semibold text-stone-900">Loyalty Points</h2>
            </div>
            <p className="font-display text-4xl font-semibold text-stone-900 tabular-nums">
              {points.toLocaleString()}
            </p>
            <p className="text-xs text-stone-500 mt-1">
              Earn 1 point per UGX {LOYALTY.earnPerUgx.toLocaleString()} spent.
            </p>
            {points >= LOYALTY.redeemUnit ? (
              <p className="text-xs text-emerald-700 mt-3 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                Redeem {LOYALTY.redeemUnit} points for UGX {LOYALTY.redeemValue.toLocaleString()}{" "}
                off at checkout.
              </p>
            ) : (
              <p className="text-xs text-stone-400 mt-3">
                {nextReward - points} more points until your next UGX{" "}
                {LOYALTY.redeemValue.toLocaleString()} reward.
              </p>
            )}
            <p className="text-[11px] text-stone-400 mt-3">
              {pointsToDiscount(points).toLocaleString()} UGX currently redeemable.
            </p>
          </div>

          {/* Saved addresses */}
          <div className="md:col-span-2 bg-white rounded-2xl border border-stone-200/80 shadow-xl shadow-stone-900/5 p-6">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-9 h-9 rounded-xl bg-persimmon/10 border border-persimmon/20 flex items-center justify-center">
                <MapPin size={16} className="text-persimmon" />
              </div>
              <h2 className="font-display text-lg font-semibold text-stone-900">Saved Addresses</h2>
            </div>

            {addresses.length > 0 ? (
              <ul className="space-y-2 mb-4">
                {addresses.map((a, i) => (
                  <li
                    key={i}
                    className="flex items-center justify-between gap-3 bg-stone-50 border border-stone-200 rounded-xl px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-stone-900">{a.label}</p>
                      <p className="text-sm text-stone-500 truncate">{a.text}</p>
                    </div>
                    <button
                      onClick={() => removeAddress(i)}
                      className="shrink-0 p-2 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                      aria-label="Remove address"
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-stone-400 mb-4">
                No saved addresses yet. Add one and it&apos;ll be ready to pick at checkout.
              </p>
            )}

            <form
              onSubmit={addAddress}
              className="grid grid-cols-1 sm:grid-cols-[1fr_2fr_auto] gap-2"
            >
              <input
                value={addrLabel}
                onChange={(e) => setAddrLabel(e.target.value)}
                placeholder="Label (e.g. Work)"
                className="px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-persimmon focus:ring-1 focus:ring-persimmon/20 transition-all"
              />
              <input
                value={addrText}
                onChange={(e) => setAddrText(e.target.value)}
                placeholder="Street, building, landmark…"
                className="px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-persimmon focus:ring-1 focus:ring-persimmon/20 transition-all"
              />
              <button
                type="submit"
                disabled={savingAddr || !addrText.trim()}
                className="inline-flex items-center justify-center gap-1.5 bg-stone-900 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-persimmon disabled:opacity-50 transition-all duration-300"
              >
                {savingAddr ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                Add
              </button>
            </form>
            {addrMsg && (
              <p
                className={`text-xs mt-2 flex items-center gap-1 ${
                  addrMsg === "Address saved." ? "text-emerald-600" : "text-red-600"
                }`}
              >
                <CheckCircle2 size={12} />
                {addrMsg}
              </p>
            )}
          </div>
        </div>

        {/* Order history */}
        <div className="mt-8 bg-white rounded-2xl border border-stone-200/80 shadow-xl shadow-stone-900/5 p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-stone-100 border border-stone-200 flex items-center justify-center">
                <Package size={16} className="text-stone-600" />
              </div>
              <h2 className="font-display text-lg font-semibold text-stone-900">Order History</h2>
            </div>
            <Link
              href="/orders"
              className="text-xs font-semibold text-persimmon hover:text-stone-900 transition-colors"
            >
              Track live →
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-16 bg-stone-100 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <p className="text-sm text-stone-400 py-8 text-center">
              No orders from this account yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {orders.map((o) => (
                <li
                  key={o.id}
                  className="flex flex-wrap items-center justify-between gap-3 bg-stone-50 border border-stone-200 rounded-xl px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-stone-900">
                      UGX {Number(o.total).toLocaleString()}
                    </p>
                    <p className="text-[11px] text-stone-400">
                      {new Date(o.created_date).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                      {" · "}
                      {o.items?.length || 0} items · {o.status.replace(/_/g, " ")}
                    </p>
                  </div>
                  <button
                    onClick={() => reorder(o)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-persimmon hover:text-stone-900 border border-persimmon/30 hover:border-stone-900 px-3 py-1.5 rounded-lg transition-all duration-200"
                  >
                    <RotateCcw size={12} />
                    Order Again
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
