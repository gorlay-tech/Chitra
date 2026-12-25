import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const { supabase, userId } = await requireUser();
    const form = await request.formData();
    const file = form.get("file");
    const bucket = String(form.get("bucket") ?? "uploads");
    if (!(file instanceof File)) {
      return Response.json({ error: "file is required" }, { status: 400 });
    }
    if (bucket !== "uploads" && bucket !== "loras") {
      return Response.json({ error: "Unsupported upload bucket" }, { status: 400 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const objectPath = `${userId}/${Date.now()}-${safeName}`;
    const { error } = await supabase.storage.from(bucket).upload(objectPath, bytes, {
      contentType: file.type || "application/octet-stream",
      upsert: true,
    });
    if (error) throw new Error(error.message);

    const { data, error: signedError } = await supabase.storage
      .from(bucket)
      .createSignedUrl(objectPath, 60 * 60 * 24 * 7);
    if (signedError || !data?.signedUrl) {
      throw new Error(signedError?.message ?? "Failed to sign upload URL");
    }

    return Response.json({ url: data.signedUrl, path: objectPath, bucket });
  } catch (error) {
    return jsonError(error);
  }
}
