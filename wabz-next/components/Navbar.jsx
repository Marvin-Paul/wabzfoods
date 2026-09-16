"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Menu,
  X,
  ShoppingCart,
  User,
  LogOut,
  ShieldCheck,
  ChevronDown,
  Package,
} from "lucide-react";
import { useCart } from "@/components/CartContext";
import { onAuthStateChanged, signOut as firebaseSignOut } from "firebase/auth";
import { auth } from "@/lib/firebaseClient";
import { ensureAdminBootstrap } from "@/lib/ensureAdminBootstrap";
import { ensureProfile } from "@/lib/profile";
import { adminSession } from "@/lib/adminApi";

/* ── Generate a unique HSL color from any string (email, name) ── */
function getAvatarColor(str) {
  if (!str) return "#e34234";
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = ((hash % 360) + 360) % 360;
  // Use a moderate saturation (45-55%) and lightness (45-55%) for soft, readable colors
  return `hsl(${hue}, 50%, 50%)`;
}

// Renders the authenticated user's Google profile photo (user.photoURL).
// Falls back to a clean default avatar (initial letter colored by email)
// whenever there is no photo or the photo fails to load.
function Avatar({ user, photoFailed = false, onError, size = "w-8 h-8", textSize = "text-xs" }) {
  const showPhoto = !!user.photoURL && !photoFailed;
  if (showPhoto) {
    return (
      <img
        src={user.photoURL}
        alt={user.email || "Profile"}
        referrerPolicy="no-referrer"
        onError={onError}
        className={`rounded-full object-cover shrink-0 ring-2 ring-white shadow-sm ${size}`}
      />
    );
  }
  return (
    <div
      className={`rounded-full flex items-center justify-center font-bold text-white shrink-0 ring-2 ring-white shadow-sm ${size} ${textSize}`}
      style={{ backgroundColor: getAvatarColor(user.email || user.displayName) }}
      title={user.email || user.displayName}
    >
      {(user.displayName || user.email || "?").charAt(0).toUpperCase()}
    </div>
  );
}

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const avatarRef = React.useRef(null);
  const { setOpen: setCartOpen, count } = useCart();

  // Close avatar dropdown on outside click or Escape
  useEffect(() => {
    if (!avatarOpen) return;
    const handleClick = (e) => {
      if (avatarRef.current && !avatarRef.current.contains(e.target)) {
        setAvatarOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setAvatarOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [avatarOpen]);

  const handleSignOut = async () => {
    setAvatarOpen(false);
    await firebaseSignOut(auth);
    window.location.href = "/";
  };

  // Track the Firebase authenticated user; reset photo fallback on change.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      setPhotoFailed(false);
      setIsAdmin(false);
      if (fbUser?.email) {
        await ensureProfile(fbUser);
        await ensureAdminBootstrap(fbUser);
        // Same-origin /api/admin/me — avoids flaky browser→Supabase CORS-null.
        try {
          const session = await adminSession();
          setIsAdmin(session?.isAdmin === true);
        } catch {
          setIsAdmin(false);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  const links = [
    { href: "/", label: "Menu" },
    { href: "/orders", label: "My Orders" },
    { href: "/track", label: "Track" },
  ];

  const displayUser = photoFailed ? { ...user, photoURL: null } : user;

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-stone-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Three-zone layout: logo | centered links | actions — never overlaps */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center h-16 gap-4">
          {/* Logo — far left */}
          <Link href="/" className="shrink-0 justify-self-start" aria-label="Wabz Foods home">
            <img
              src="/wabzfoodz-logo-sm.png"
              alt="Wabz Foods Logo"
              className="h-9 w-auto object-contain"
            />
          </Link>

          {/* Navigation — centered (hidden on mobile, shown via hamburger) */}
          <nav className="hidden md:flex items-center gap-8 justify-self-center">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-sm font-medium text-stone-500 transition-colors duration-300 hover:text-persimmon"
              >
                {l.label}
              </Link>
            ))}
          </nav>

          {/* Actions — far right */}
          <div className="flex items-center gap-1.5 justify-self-end min-w-0">
            {user ? (
              <div className="relative flex items-center" ref={avatarRef}>
                <button
                  onClick={() => setAvatarOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-stone-50 focus:outline-none"
                  aria-label="User menu"
                  aria-expanded={avatarOpen}
                >
                  <Avatar
                    user={displayUser}
                    photoFailed={photoFailed}
                    onError={() => setPhotoFailed(true)}
                  />
                  <span className="text-sm font-medium text-stone-700 max-w-[110px] sm:max-w-[140px] truncate">
                    {user.displayName || user.email?.split("@")[0] || "User"}
                  </span>
                  <ChevronDown
                    size={14}
                    className={`text-stone-400 shrink-0 transition-transform duration-150 ${
                      avatarOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {/* Dropdown */}
                {avatarOpen && (
                  <div className="absolute top-full right-0 mt-2 w-52 bg-white border border-stone-200 rounded-xl shadow-xl shadow-stone-900/10 py-1.5 z-50 origin-top-right">
                    <div className="px-4 py-3 border-b border-stone-100 flex items-center gap-3">
                      <Avatar
                        user={displayUser}
                        photoFailed={photoFailed}
                        onError={() => setPhotoFailed(true)}
                        size="w-9 h-9"
                        textSize="text-sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-stone-900 truncate">
                          {user.displayName || "User"}
                        </p>
                        <p className="text-[10px] text-stone-400 truncate">{user.email || ""}</p>
                      </div>
                    </div>
                    <Link
                      href="/profile"
                      onClick={() => setAvatarOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-stone-600 hover:text-persimmon hover:bg-stone-50 transition-colors"
                    >
                      <User size={15} />
                      My Profile
                    </Link>
                    <Link
                      href="/orders"
                      onClick={() => setAvatarOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-stone-600 hover:text-persimmon hover:bg-stone-50 transition-colors"
                    >
                      <Package size={15} />
                      My Orders
                    </Link>
                    {isAdmin && (
                      <Link
                        href="/admin"
                        onClick={() => setAvatarOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-stone-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors"
                      >
                        <ShieldCheck size={15} />
                        Admin Panel
                      </Link>
                    )}
                    <button
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-stone-600 hover:text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <LogOut size={15} />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 hover:text-persimmon transition-colors px-2 py-1.5"
              >
                <User size={16} />
                Sign In
              </Link>
            )}

            {/* Vertical divider before the cart */}
            <div className="w-px h-6 bg-stone-200 mx-1" aria-hidden="true" />

            {/* Cart — far right */}
            <button
              onClick={() => setCartOpen(true)}
              className="relative p-2.5 rounded-xl flex items-center justify-center hover:bg-stone-100 transition-colors"
              aria-label="Open cart"
            >
              <ShoppingCart className="w-5 h-5 text-stone-700" />
              {count > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-5 h-5 rounded-full bg-persimmon text-white text-[10px] font-bold flex items-center justify-center shadow-md shadow-persimmon/30 tabular-nums">
                  {count > 9 ? "9+" : count}
                </span>
              )}
            </button>

            {/* Mobile hamburger */}
            <button
              onClick={() => setOpen((v) => !v)}
              className="md:hidden p-2.5 rounded-xl flex items-center justify-center hover:bg-stone-100 transition-colors"
              aria-label="Toggle menu"
            >
              {open ? (
                <X className="w-5 h-5 text-stone-700" />
              ) : (
                <Menu className="w-5 h-5 text-stone-700" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile navigation */}
        {open && (
          <nav className="md:hidden pb-4 border-t border-stone-100 pt-4">
            <div className="flex flex-col gap-1">
              {links.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="text-sm font-medium text-stone-500 transition-colors duration-300 py-2.5 px-2 rounded-lg hover:bg-stone-50 hover:text-persimmon"
                >
                  {l.label}
                </Link>
              ))}
            </div>
          </nav>
        )}
      </div>
    </header>
  );
}
