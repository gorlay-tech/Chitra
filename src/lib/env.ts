export class MissingEnvError extends Error {
  readonly missing: string[];

  constructor(missing: string[]) {
    super(
      `Missing required environment variable${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}. Set them from .env.example before retrying.`,
    );
    this.name = "MissingEnvError";
    this.missing = missing;
  }
}

function read(name: string): string | undefined {
  const value = process.env[name];
  if (!value || value.trim().length === 0) {
    return undefined;
  }
  return value.trim();
}

function readPublic(value: string | undefined): string | undefined {
  if (!value || value.trim().length === 0) {
    return undefined;
  }
  return value.trim();
}

export function requireEnv(names: string[]): Record<string, string> {
  const missing = names.filter((name) => !read(name));
  if (missing.length > 0) {
    throw new MissingEnvError(missing);
  }
  return Object.fromEntries(names.map((name) => [name, read(name)!]));
}

export function optionalEnv(name: string): string | undefined {
  return read(name);
}

export function getAppUrl(): string {
  return read("APP_URL") ?? read("NEXT_PUBLIC_APP_URL") ?? "http://localhost:3000";
}

export function getSupabaseUrl(): string {
  const value = readPublic(process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (!value) {
    throw new MissingEnvError(["NEXT_PUBLIC_SUPABASE_URL"]);
  }
  return value;
}

export function getSupabasePublishableKey(): string {
  const value =
    readPublic(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ??
    readPublic(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!value) {
    throw new MissingEnvError([
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    ]);
  }
  return value;
}

export function hasSupabasePublicConfig(): boolean {
  return Boolean(
    readPublic(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      (readPublic(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
        readPublic(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)),
  );
}

export function getServiceRoleKey(): string {
  const value = read("SUPABASE_SERVICE_ROLE_KEY");
  if (!value) {
    throw new MissingEnvError(["SUPABASE_SERVICE_ROLE_KEY"]);
  }
  return value;
}

export function getOpenRouterConfig(): { apiKey: string; model: string } {
  const { OPENROUTER_API_KEY } = requireEnv(["OPENROUTER_API_KEY"]);
  return {
    apiKey: OPENROUTER_API_KEY,
    model: read("OPENROUTER_MODEL") ?? "google/gemini-2.5-flash-lite",
  };
}

export function getFalKey(): string {
  return requireEnv(["FAL_KEY"]).FAL_KEY;
}

export function getCreditsPerVideoSecond(): number {
  const raw = read("CREDITS_PER_VIDEO_SECOND");
  const parsed = raw ? Number(raw) : 1;
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error("CREDITS_PER_VIDEO_SECOND must be a positive number");
  }
  return parsed;
}

export function getDraftCreditsPerSecond(): number {
  const raw = read("DRAFT_CREDITS_PER_SECOND");
  const parsed = raw ? Number(raw) : 2;
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error("DRAFT_CREDITS_PER_SECOND must be a positive number");
  }
  return parsed;
}

export function getFinalCreditsPerSecond(): number {
  const raw = read("FINAL_CREDITS_PER_SECOND");
  const parsed = raw ? Number(raw) : 8;
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error("FINAL_CREDITS_PER_SECOND must be a positive number");
  }
  return parsed;
}

export function jsonError(error: unknown, fallbackStatus = 500): Response {
  if (error instanceof MissingEnvError) {
    return Response.json(
      { error: error.message, missing: error.missing },
      { status: 503 },
    );
  }
  const message = error instanceof Error ? error.message : "Unexpected server error";
  const status =
    message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : fallbackStatus;
  return Response.json({ error: message }, { status });
}
