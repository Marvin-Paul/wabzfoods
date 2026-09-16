import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabaseServer";

/**
 * Bump promo_codes.used_count after a successful checkout.
 * Firebase Auth ≠ Supabase Auth, so the browser anon key cannot UPDATE
 * promo_codes under RLS. This route uses the service role (or falls back
 * to claim_promo_code() once that RPC is applied on the project).
 */
export async function POST(request) {
  try {
    const { code } = await request.json();
    const promoCode = String(code || "")
      .trim()
      .toUpperCase();
    if (!promoCode) {
      return NextResponse.json({ error: "Missing promo code." }, { status: 400 });
    }

    let supabase;
    try {
      supabase = createServiceClient();
    } catch {
      return NextResponse.json(
        { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." },
        { status: 500 }
      );
    }

    // Prefer the security-definer RPC when present (atomic + validates active/expiry).
    const { error: rpcError } = await supabase.rpc("claim_promo_code", { p_code: promoCode });
    if (!rpcError) {
      return NextResponse.json({ ok: true, via: "rpc" });
    }

    // RPC missing or failed — direct service-role bump (bypasses RLS).
    const { data: row, error: readError } = await supabase
      .from("promo_codes")
      .select("code, used_count, active, max_uses, expires_at")
      .ilike("code", promoCode)
      .maybeSingle();

    if (readError || !row) {
      return NextResponse.json(
        { error: rpcError?.message || readError?.message || "Promo not found." },
        { status: 404 }
      );
    }
    if (!row.active) {
      return NextResponse.json({ error: "Promo inactive." }, { status: 400 });
    }
    if (row.expires_at && new Date(row.expires_at) < new Date()) {
      return NextResponse.json({ error: "Promo expired." }, { status: 400 });
    }
    if (row.max_uses != null && row.used_count >= row.max_uses) {
      return NextResponse.json({ error: "Promo usage limit reached." }, { status: 400 });
    }

    const { data: updated, error: updateError } = await supabase
      .from("promo_codes")
      .update({ used_count: (row.used_count || 0) + 1 })
      .eq("code", row.code)
      .select("code, used_count");

    if (updateError || !updated?.length) {
      return NextResponse.json(
        { error: updateError?.message || "Could not claim promo." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, via: "service", data: updated[0] });
  } catch (err) {
    console.error("Promo claim failed:", err);
    return NextResponse.json({ error: "Could not claim promo." }, { status: 500 });
  }
}
