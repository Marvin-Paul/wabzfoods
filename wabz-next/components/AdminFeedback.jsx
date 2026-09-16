"use client";

import React, { useEffect, useState } from "react";
import { adminRead, adminWrite } from "@/lib/adminApi";
import { useToast } from "@/components/ui/use-toast";
import {
  AlertCircle,
  Check,
  Globe,
  GlobeLock,
  Loader2,
  MessageSquareText,
  Star,
  Trash2,
} from "lucide-react";

function formatWhen(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function Stars({ rating }) {
  const n = Number(rating) || 0;
  if (n < 1) return <span className="text-xs text-ink-faint">No rating</span>;
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${n} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          size={12}
          className={i <= n ? "text-accent-tomato fill-accent-tomato" : "text-ink-faint"}
        />
      ))}
    </span>
  );
}

export default function AdminFeedback() {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const supportsRead = rows.some((r) => Object.prototype.hasOwnProperty.call(r, "is_read"));
  const supportsPublish = rows.some((r) => Object.prototype.hasOwnProperty.call(r, "is_published"));

  const load = async () => {
    try {
      setError("");
      const data = await adminRead("feedback", {
        select: "*",
        order: { column: "created_at", ascending: false },
        limit: 200,
      });
      setRows(data || []);
      setSelected(new Set());
    } catch (err) {
      console.error("Admin feedback fetch failed:", err);
      const msg = err?.message || "Couldn't load feedback.";
      setError(
        /relation|does not exist|feedback/i.test(msg)
          ? "Feedback table missing. Run supabase/setup.sql (feedback section) in the SQL editor."
          : msg
      );
      setRows([]);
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

  const markRead = async (id) => {
    setBusyId(id);
    try {
      await adminWrite("feedback", "update", { is_read: true }, { id });
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, is_read: true } : r)));
      toast({ title: "Marked as read" });
    } catch (err) {
      const msg = err?.message || "Couldn't update.";
      toast({
        title: "Couldn't mark as read",
        description: /is_read|column/i.test(msg)
          ? "Run supabase/migrations/20260328_feedback_is_read.sql to add is_read."
          : msg,
      });
    } finally {
      setBusyId(null);
    }
  };

  const setPublished = async (id, is_published) => {
    setBusyId(id);
    try {
      const payload = { is_published };
      if (is_published && supportsRead) payload.is_read = true;
      await adminWrite("feedback", "update", payload, { id });
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...payload } : r)));
      toast({
        title: is_published ? "Published to website" : "Unpublished",
        description: is_published
          ? "This review now appears in the home testimonials."
          : "Removed from the public testimonials section.",
      });
    } catch (err) {
      const msg = err?.message || "Couldn't update.";
      toast({
        title: "Couldn't update publish status",
        description: /is_published|column/i.test(msg)
          ? "Run supabase/migrations/20260328_feedback_is_published.sql to add is_published."
          : msg,
      });
    } finally {
      setBusyId(null);
    }
  };

  const toggleSelect = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selected.size === rows.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(rows.map((r) => r.id)));
    }
  };

  const bulkSetPublished = async (is_published) => {
    const ids = [...selected];
    if (ids.length === 0) return;
    setBulkBusy(true);
    try {
      for (const id of ids) {
        const payload = { is_published };
        if (is_published && supportsRead) payload.is_read = true;
        await adminWrite("feedback", "update", payload, { id });
      }
      setRows((prev) =>
        prev.map((r) =>
          selected.has(r.id)
            ? { ...r, is_published, ...(is_published && supportsRead ? { is_read: true } : {}) }
            : r
        )
      );
      setSelected(new Set());
      toast({
        title: is_published
          ? `Published ${ids.length} review${ids.length === 1 ? "" : "s"}`
          : `Unpublished ${ids.length} review${ids.length === 1 ? "" : "s"}`,
      });
    } catch (err) {
      const msg = err?.message || "Couldn't update.";
      toast({
        title: "Bulk update failed",
        description: /is_published|column/i.test(msg)
          ? "Run supabase/migrations/20260328_feedback_is_published.sql to add is_published."
          : msg,
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const remove = async (id) => {
    if (!window.confirm("Delete this feedback?")) return;
    setBusyId(id);
    try {
      await adminWrite("feedback", "delete", null, { id });
      setRows((prev) => prev.filter((r) => r.id !== id));
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      toast({ title: "Feedback deleted" });
    } catch (err) {
      toast({
        title: "Couldn't delete",
        description: err?.message || "Try again.",
      });
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 size={20} className="animate-spin text-ink-mute" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-canvas border border-hairline rounded-sm p-5 flex items-start gap-3">
        <AlertCircle size={16} className="text-accent-tomato shrink-0 mt-0.5" />
        <div>
          <p className="text-sm text-ink">{error}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              load().finally(() => setLoading(false));
            }}
            className="mt-3 text-xs text-emerald-deep hover:underline"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="bg-canvas border border-hairline rounded-sm p-8 text-center">
        <MessageSquareText size={22} className="mx-auto text-ink-faint mb-3" />
        <p className="text-sm text-ink font-medium">No feedback yet</p>
        <p className="text-xs text-ink-mute mt-1.5 max-w-sm mx-auto leading-relaxed">
          Customers can submit reviews from the site footer or after placing an order. New messages
          will show up here. Use Publish to website to feature a review on the home page.
        </p>
      </div>
    );
  }

  const unread = supportsRead ? rows.filter((r) => !r.is_read).length : 0;
  const publishedCount = supportsPublish ? rows.filter((r) => r.is_published).length : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-mute">
          {rows.length} message{rows.length === 1 ? "" : "s"}
          {supportsRead && unread > 0 ? ` · ${unread} unread` : ""}
          {supportsPublish ? ` · ${publishedCount} on website` : ""}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {supportsPublish && selected.size > 0 && (
            <>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => bulkSetPublished(true)}
                className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 border border-emerald/40 rounded-sm text-emerald-deep hover:bg-emerald/5 disabled:opacity-50"
              >
                {bulkBusy ? <Loader2 size={12} className="animate-spin" /> : <Globe size={12} />}
                Publish selected ({selected.size})
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => bulkSetPublished(false)}
                className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 border border-hairline-strong rounded-sm text-ink-mute hover:text-ink disabled:opacity-50"
              >
                {bulkBusy ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <GlobeLock size={12} />
                )}
                Unpublish
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              load().finally(() => setLoading(false));
            }}
            className="text-xs text-ink-mute hover:text-ink transition-colors"
          >
            Refresh
          </button>
        </div>
      </div>

      {!supportsPublish && (
        <div className="bg-canvas border border-hairline rounded-sm p-3 flex items-start gap-2">
          <AlertCircle size={14} className="text-ink-mute shrink-0 mt-0.5" />
          <p className="text-xs text-ink-mute leading-relaxed">
            Publish to website needs the <code className="text-[11px]">is_published</code> column.
            Run{" "}
            <code className="text-[11px]">
              supabase/migrations/20260328_feedback_is_published.sql
            </code>{" "}
            in the Supabase SQL Editor, then refresh.
          </p>
        </div>
      )}

      {supportsPublish && (
        <label className="inline-flex items-center gap-2 text-xs text-ink-mute cursor-pointer select-none">
          <input
            type="checkbox"
            checked={selected.size === rows.length && rows.length > 0}
            onChange={toggleSelectAll}
            className="rounded-sm border-hairline-strong"
          />
          Select all
        </label>
      )}

      <ul className="space-y-3">
        {rows.map((row) => {
          const unreadRow = supportsRead && !row.is_read;
          const published = supportsPublish && !!row.is_published;
          const busy = busyId === row.id;
          return (
            <li
              key={row.id}
              className={`bg-canvas border rounded-sm p-4 ${
                unreadRow ? "border-emerald/40" : "border-hairline"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 flex gap-3">
                  {supportsPublish && (
                    <input
                      type="checkbox"
                      checked={selected.has(row.id)}
                      onChange={() => toggleSelect(row.id)}
                      className="mt-1 rounded-sm border-hairline-strong shrink-0"
                      aria-label={`Select feedback from ${row.name || "Anonymous"}`}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span className="text-sm font-medium text-ink truncate">
                        {row.name?.trim() || "Anonymous"}
                      </span>
                      <Stars rating={row.rating} />
                      {unreadRow && (
                        <span className="text-[10px] uppercase tracking-wider text-emerald-deep bg-emerald/10 px-1.5 py-0.5 rounded-sm">
                          New
                        </span>
                      )}
                      {published && (
                        <span className="text-[10px] uppercase tracking-wider text-emerald-deep bg-emerald/10 px-1.5 py-0.5 rounded-sm inline-flex items-center gap-1">
                          <Globe size={10} />
                          On website
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-ink leading-relaxed whitespace-pre-wrap">
                      {row.message}
                    </p>
                    <p className="text-[11px] text-ink-mute mt-2">
                      {formatWhen(row.created_at)}
                      {row.phone ? ` · ${row.phone}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {supportsPublish && (
                    <button
                      type="button"
                      disabled={busy || bulkBusy}
                      onClick={() => setPublished(row.id, !published)}
                      className={`inline-flex items-center gap-1 text-xs px-2.5 py-1.5 border rounded-sm disabled:opacity-50 ${
                        published
                          ? "border-hairline-strong text-ink-mute hover:text-ink"
                          : "border-emerald/40 text-emerald-deep hover:bg-emerald/5"
                      }`}
                    >
                      {busy ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : published ? (
                        <GlobeLock size={12} />
                      ) : (
                        <Globe size={12} />
                      )}
                      {published ? "Unpublish" : "Publish to website"}
                    </button>
                  )}
                  {supportsRead && !row.is_read && (
                    <button
                      type="button"
                      disabled={busy || bulkBusy}
                      onClick={() => markRead(row.id)}
                      className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 border border-hairline-strong rounded-sm text-ink-mute hover:text-ink hover:border-emerald disabled:opacity-50"
                    >
                      {busy ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                      Mark read
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy || bulkBusy}
                    onClick={() => remove(row.id)}
                    className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 border border-hairline-strong rounded-sm text-accent-tomato hover:bg-accent-tomato/5 disabled:opacity-50"
                    aria-label="Delete feedback"
                  >
                    {busy ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                    Delete
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
