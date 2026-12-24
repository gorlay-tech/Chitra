import { createAdminClient } from "@/lib/supabase/admin";

export type StorageBucket =
  | "uploads"
  | "generated-clips"
  | "final-renders"
  | "loras";

export async function downloadToBuffer(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download ${url}: ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

export async function uploadBuffer(options: {
  bucket: StorageBucket;
  path: string;
  body: Buffer;
  contentType: string;
}): Promise<string> {
  const admin = createAdminClient();
  const { error } = await admin.storage.from(options.bucket).upload(options.path, options.body, {
    contentType: options.contentType,
    upsert: true,
  });
  if (error) {
    throw new Error(error.message);
  }

  const { data, error: signedError } = await admin.storage
    .from(options.bucket)
    .createSignedUrl(options.path, 60 * 60 * 24 * 7);

  if (signedError || !data?.signedUrl) {
    throw new Error(signedError?.message ?? "Failed to sign storage URL");
  }

  return data.signedUrl;
}

export async function createSignedUrl(
  bucket: StorageBucket,
  path: string,
  expiresIn = 60 * 60 * 24,
): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(bucket)
    .createSignedUrl(path, expiresIn);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? "Failed to sign storage URL");
  }
  return data.signedUrl;
}
