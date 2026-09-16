"use client";

import React, { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Loader2, Send, Star } from "lucide-react";

export default function FeedbackForm({
  compact = false,
  className = "",
  title = "Send feedback",
  subtitle = "Tell us how we did — ratings help us improve.",
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    const text = message.trim();
    if (!text) {
      setError("Please write a short message.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error: insertError } = await supabase.from("feedback").insert({
        name: name.trim() || null,
        phone: phone.trim() || null,
        rating: Number(rating) || null,
        message: text,
      });
      if (insertError) throw insertError;
      setDone(true);
      setName("");
      setPhone("");
      setRating(5);
      setMessage("");
    } catch (err) {
      const msg = err?.message || "Couldn't send feedback.";
      setError(
        /relation|does not exist/i.test(msg)
          ? "Feedback isn't set up yet. Please try again later."
          : msg
      );
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className={`rounded-sm border border-emerald/30 bg-emerald/5 p-4 ${className}`}>
        <p className="text-sm font-medium text-emerald-deep">Thanks for your feedback!</p>
        <p className="text-xs text-ink-mute mt-1">We read every message.</p>
        <button
          type="button"
          onClick={() => setDone(false)}
          className="mt-3 text-xs text-ink-mute hover:text-ink underline"
        >
          Send another
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className={`space-y-3 ${className}`}>
      {!compact && (
        <div>
          <h3 className="text-sm font-medium text-ink">{title}</h3>
          {subtitle && <p className="text-xs text-ink-mute mt-0.5 leading-relaxed">{subtitle}</p>}
        </div>
      )}

      <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name (optional)"
          className="w-full px-3 py-2 bg-canvas border border-hairline-strong rounded-sm text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:border-emerald focus:ring-1 focus:ring-emerald/20"
        />
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Phone (optional)"
          className="w-full px-3 py-2 bg-canvas border border-hairline-strong rounded-sm text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:border-emerald focus:ring-1 focus:ring-emerald/20"
        />
      </div>

      <div className="flex items-center gap-1.5" role="group" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setRating(n)}
            className="p-0.5"
            aria-label={`${n} star${n === 1 ? "" : "s"}`}
            aria-pressed={rating === n}
          >
            <Star
              size={18}
              className={
                n <= rating ? "text-accent-tomato fill-accent-tomato" : "text-ink-faint"
              }
            />
          </button>
        ))}
        <span className="text-xs text-ink-mute ml-1">{rating}/5</span>
      </div>

      <textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        rows={compact ? 3 : 4}
        required
        placeholder="How was your experience?"
        className="w-full px-3 py-2 bg-canvas border border-hairline-strong rounded-sm text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:border-emerald focus:ring-1 focus:ring-emerald/20 resize-none"
      />

      {error && <p className="text-xs text-accent-tomato">{error}</p>}

      <button
        type="submit"
        disabled={busy}
        className="inline-flex items-center justify-center gap-2 text-sm px-4 py-2 font-medium text-on-emerald bg-emerald hover:bg-emerald-deep rounded-sm disabled:opacity-50"
      >
        {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
        {busy ? "Sending…" : "Submit feedback"}
      </button>
    </form>
  );
}
