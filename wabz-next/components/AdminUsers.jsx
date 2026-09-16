"use client";

import React, { useEffect, useState } from "react";
import { adminListUsers, adminPromoteUser } from "@/lib/adminApi";
import { useToast } from "@/components/ui/use-toast";
import {
  AlertCircle,
  Loader2,
  Mail,
  Shield,
  UserCheck,
  UserPlus,
} from "lucide-react";

function formatJoined(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

export default function AdminUsers() {
  const { toast } = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [promotingEmail, setPromotingEmail] = useState(null);
  const [promoteInput, setPromoteInput] = useState("");
  const [promoteBusy, setPromoteBusy] = useState(false);
  const [promoteResult, setPromoteResult] = useState(null);

  const load = async () => {
    try {
      setError("");
      const rows = await adminListUsers();
      setUsers(rows || []);
    } catch (err) {
      console.error("Admin users fetch failed:", err);
      setError(err?.message || "Couldn't load users.");
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await load();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const promote = async (email) => {
    const target = String(email || "").trim().toLowerCase();
    if (!target) return;
    setPromotingEmail(target);
    setPromoteBusy(true);
    setPromoteResult(null);
    try {
      await adminPromoteUser(target);
      setPromoteResult({
        type: "success",
        message: `${target} is now an admin.`,
      });
      setPromoteInput("");
      toast({
        title: "Admin promoted",
        description: `${target} can access the admin panel.`,
      });
      await load();
    } catch (err) {
      setPromoteResult({
        type: "error",
        message: err?.message || "Couldn't promote that account.",
      });
      toast({
        title: "Couldn't promote",
        description: err?.message || "Try again.",
      });
    } finally {
      setPromotingEmail(null);
      setPromoteBusy(false);
    }
  };

  const q = query.trim().toLowerCase();
  const visible = users.filter((u) => {
    if (!q) return true;
    return (
      String(u.email || "")
        .toLowerCase()
        .includes(q) ||
      String(u.full_name || "")
        .toLowerCase()
        .includes(q) ||
      String(u.phone || "")
        .toLowerCase()
        .includes(q) // phone optional until profiles.phone migration
    );
  });

  return (
    <div className="space-y-6">
      <div className="bg-canvas border border-hairline rounded-sm p-5">
        <h3 className="text-[15px] font-medium text-ink flex items-center gap-2">
          <Shield size={16} className="text-ink-mute" />
          Promote to admin
        </h3>
        <p className="text-xs text-ink-mute mt-1 mb-4 leading-relaxed">
          Accounts appear here after someone signs in with Google. Promote an
          existing profile so they can open this panel.
        </p>
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <div className="relative flex-1 w-full">
            <Mail
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint"
            />
            <input
              value={promoteInput}
              onChange={(e) => setPromoteInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  promote(promoteInput);
                }
              }}
              placeholder="user@example.com"
              type="email"
              className="w-full pl-9 pr-3 py-2 bg-canvas border border-hairline-strong rounded-sm text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:border-emerald focus:ring-1 focus:ring-emerald/20 transition-all"
            />
          </div>
          <button
            type="button"
            onClick={() => promote(promoteInput)}
            disabled={promoteBusy || !promoteInput.trim()}
            className="inline-flex items-center justify-center gap-2 text-sm px-4 py-2 font-medium text-on-emerald bg-emerald hover:bg-emerald-deep transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed rounded-sm"
          >
            {promoteBusy && !promotingEmail ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <UserPlus size={14} />
            )}
            Make Admin
          </button>
        </div>
        {promoteResult && (
          <div
            className={`mt-3 flex items-center gap-2 text-sm rounded-sm px-4 py-2.5 border ${
              promoteResult.type === "success"
                ? "bg-emerald/5 text-emerald-deep border-emerald/20"
                : "bg-accent-tomato/5 text-accent-tomato border-accent-tomato/20"
            }`}
          >
            {promoteResult.type === "success" ? (
              <UserCheck size={14} />
            ) : (
              <AlertCircle size={14} />
            )}
            {promoteResult.message}
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <p className="text-xs text-ink-mute">
          {loading ? "Loading…" : `${visible.length} of ${users.length} accounts`}
        </p>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name or email…"
          className="w-full sm:w-72 px-3 py-2 bg-canvas border border-hairline-strong rounded-sm text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:border-emerald focus:ring-1 focus:ring-emerald/20 transition-all"
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className="h-20 bg-canvas-soft rounded-sm animate-pulse border border-hairline-cool"
            />
          ))}
        </div>
      ) : error ? (
        <div className="bg-canvas border border-hairline rounded-sm p-6 flex items-start gap-3">
          <AlertCircle size={16} className="text-accent-tomato mt-0.5 shrink-0" />
          <p className="text-sm text-ink-mute leading-relaxed">{error}</p>
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-canvas border border-hairline rounded-sm p-6">
          <p className="text-sm text-ink-mute leading-relaxed">
            {users.length === 0
              ? "No profiles yet. Customer accounts are created in the profiles table when someone signs in with Google (Firebase Auth) — they are not stored in Supabase Auth."
              : "No accounts match that search."}
          </p>
        </div>
      ) : (
        <div className="bg-canvas border border-hairline rounded-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-hairline bg-canvas-soft/60">
                  <th className="px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-ink-mute">
                    Name
                  </th>
                  <th className="px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-ink-mute">
                    Email
                  </th>
                  <th className="px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-ink-mute">
                    Phone
                  </th>
                  <th className="px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-ink-mute">
                    Points
                  </th>
                  <th className="px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-ink-mute">
                    Role
                  </th>
                  <th className="px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-ink-mute">
                    Joined
                  </th>
                  <th className="px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-ink-mute">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((u) => {
                  const email = String(u.email || "");
                  const isAdmin = u.is_admin === true;
                  const busy = promotingEmail === email.toLowerCase();
                  return (
                    <tr
                      key={email}
                      className="border-b border-hairline last:border-0 hover:bg-canvas-soft/40 transition-colors"
                    >
                      <td className="px-4 py-3 text-ink font-medium">
                        {u.full_name || "—"}
                      </td>
                      <td className="px-4 py-3 text-ink-mute">{email}</td>
                      <td className="px-4 py-3 text-ink-mute">{u.phone || "—"}</td>
                      <td className="px-4 py-3 text-ink tabular-nums">
                        {Number(u.points || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block text-[10px] font-medium uppercase tracking-wide px-2 py-0.5 rounded-[4px] border ${
                            isAdmin
                              ? "bg-emerald/10 text-emerald-deep border-emerald/20"
                              : "bg-canvas-soft text-ink-mute border-hairline-strong"
                          }`}
                        >
                          {isAdmin ? "Admin" : "Customer"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-ink-mute whitespace-nowrap">
                        {formatJoined(u.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        {isAdmin ? (
                          <span className="text-xs text-ink-faint">—</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => promote(email)}
                            disabled={busy || promoteBusy}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-deep hover:text-ink disabled:opacity-50 transition-colors"
                          >
                            {busy ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <UserPlus size={12} />
                            )}
                            Make admin
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
