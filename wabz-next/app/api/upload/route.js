import { NextResponse } from "next/server";
import { createAnonServerClient, getSupabaseUrl } from "@/lib/supabaseServer";

const BUCKET = "Wabzfoods";

// Files are stored in Supabase Storage (not the server filesystem) so uploads
// survive on serverless hosts like Netlify. The bucket + upload policies come
// from scripts/setup-storage.sql.
export async function POST(request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file) {
      return NextResponse.json({ error: "No file provided." }, { status: 400 });
    }

    // Validate file type
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: "Invalid file type. Allowed: JPG, PNG, WEBP, GIF, AVIF." },
        { status: 400 }
      );
    }

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      return NextResponse.json({ error: "File too large. Maximum size is 5MB." }, { status: 400 });
    }

    // Create safe filename
    const ext = file.name.split(".").pop().toLowerCase();
    const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
    const storagePath = `uploads/${safeName}`;

    const arrayBuffer = await file.arrayBuffer();
    const supabaseUrl = getSupabaseUrl();
    const supabase = createAnonServerClient();
    const { error } = await supabase.storage.from(BUCKET).upload(storagePath, arrayBuffer, {
      contentType: file.type,
      upsert: true,
    });
    if (error) throw new Error(error.message);

    return NextResponse.json({
      url: `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${storagePath}`,
      filename: safeName,
    });
  } catch (err) {
    console.error("Upload error:", err);
    return NextResponse.json(
      {
        error:
          "Upload failed: " +
          (err.message || "Unknown error") +
          ". If storage isn't configured yet, run scripts/setup-storage.sql in Supabase.",
      },
      { status: 500 }
    );
  }
}
