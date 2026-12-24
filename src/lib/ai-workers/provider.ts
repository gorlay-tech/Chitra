import { optionalEnv } from "@/lib/env";

export type WorkerProvider = "fal" | "replicate" | "runpod";

export function getVideoProvider(): WorkerProvider {
  const value = (optionalEnv("VIDEO_PROVIDER") ?? "fal").toLowerCase();
  if (value === "replicate" || value === "runpod" || value === "fal") {
    return value;
  }
  throw new Error(`Unsupported VIDEO_PROVIDER: ${value}`);
}

export function webhookUrl(path: string): string {
  const base = optionalEnv("APP_URL") ?? optionalEnv("NEXT_PUBLIC_APP_URL");
  if (!base) {
    throw new Error("APP_URL or NEXT_PUBLIC_APP_URL is required for worker webhooks");
  }
  return `${base.replace(/\/$/, "")}${path}`;
}
