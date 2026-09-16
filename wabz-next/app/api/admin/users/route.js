import { NextResponse } from "next/server";
import { verifyIdToken } from "@/lib/firebaseAdmin";
import { createServiceClient } from "@/lib/supabaseServer";

/**
 * List customer/admin profiles for the admin Users tab.
 * Auth is Firebase; app data lives in public.profiles (email-keyed), not Supabase Auth.
 */
export async function POST(request) {
  try {
    const { idToken } = await request.json();
    if (!idToken) {
      return NextResponse.json({ error: "Missing token." }, { status: 400 });
    }

    let decoded;
    try {
      decoded = await verifyIdToken(idToken);
    } catch (err) {
      const msg = String(err?.message || "");
      console.error("Admin users token verify failed:", err?.code || msg || err);
      if (/FIREBASE_SERVICE_ACCOUNT|not valid JSON|not configured|private_key/i.test(msg)) {
        return NextResponse.json(
          { error: "Server auth is misconfigured. Check FIREBASE_SERVICE_ACCOUNT." },
          { status: 500 }
        );
      }
      return NextResponse.json(
        { error: "Unauthorized or invalid request. Sign in again and retry." },
        { status: 401 }
      );
    }

    const callerEmail = decoded?.email?.trim().toLowerCase();
    if (!callerEmail) {
      return NextResponse.json({ error: "Your account has no email." }, { status: 403 });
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

    const { data: caller, error: profileError } = await supabase
      .from("profiles")
      .select("is_admin")
      .ilike("email", callerEmail)
      .maybeSingle();
    if (profileError) {
      console.error("Admin users profile lookup failed:", profileError);
      return NextResponse.json(
        { error: "Couldn't verify admin access. Try again." },
        { status: 500 }
      );
    }
    if (!caller?.is_admin) {
      return NextResponse.json({ error: "You don't have admin access." }, { status: 403 });
    }

    // Live DBs may lack profiles.phone until migration; never hard-require it.
    const baseSelect = "email, full_name, points, is_admin, created_at";
    let listed = await supabase
      .from("profiles")
      .select(`${baseSelect}, phone`)
      .order("created_at", { ascending: false })
      .limit(500);

    if (listed.error && /phone|42703|PGRST204/i.test(listed.error.message || "")) {
      listed = await supabase
        .from("profiles")
        .select(baseSelect)
        .order("created_at", { ascending: false })
        .limit(500);
    }
    if (listed.error) {
      console.error("Admin users list failed:", listed.error);
      return NextResponse.json({ error: listed.error.message }, { status: 400 });
    }

    const users = (listed.data || []).map((u) => ({
      email: u.email,
      full_name: u.full_name ?? null,
      phone: u.phone ?? null,
      points: u.points ?? 0,
      is_admin: u.is_admin === true,
      created_at: u.created_at ?? null,
    }));

    return NextResponse.json({ ok: true, users });
  } catch (err) {
    console.error("Admin users request failed:", err);
    const msg = String(err?.message || "");
    if (msg.includes("FIREBASE_SERVICE_ACCOUNT") || msg.includes("SUPABASE_SERVICE_ROLE")) {
      return NextResponse.json({ error: msg }, { status: 500 });
    }
    return NextResponse.json(
      { error: "Unauthorized or invalid request. Sign in again and retry." },
      { status: 401 }
    );
  }
}
