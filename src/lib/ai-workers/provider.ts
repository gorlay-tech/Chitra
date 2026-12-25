import { optionalEnv, requireEnv } from "@/lib/env";

export type WorkerProvider = "fal" | "replicate" | "runpod";

export function getVideoProvider(): WorkerProvider {
  const value = (optionalEnv("VIDEO_PROVIDER") ?? "fal").toLowerCase();
  if (value === "replicate" || value === "runpod" || value === "fal") {
    return value;
  }
  throw new Error(`Unsupported VIDEO_PROVIDER: ${value}`);
}

export function requireVideoProviderConfig(): WorkerProvider {
  const provider = getVideoProvider();
  if (provider === "fal") {
    requireEnv(["FAL_KEY"]);
    return provider;
  }
  if (provider === "replicate") {
    requireEnv(["REPLICATE_API_TOKEN"]);
    return provider;
  }
  requireEnv(["RUNPOD_API_KEY"]);
  return provider;
}

export function webhookUrl(path: string): string {
  const base = optionalEnv("APP_URL") ?? optionalEnv("NEXT_PUBLIC_APP_URL");
  if (!base) {
    throw new Error("APP_URL or NEXT_PUBLIC_APP_URL is required for worker webhooks");
  }
  return `${base.replace(/\/$/, "")}${path}`;
}
