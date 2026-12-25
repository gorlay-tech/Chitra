import { createAdminClient } from "@/lib/supabase/admin";
import { getDraftCreditsPerSecond, getFinalCreditsPerSecond } from "@/lib/env";
import type { SceneResolution } from "@/lib/types";

export function creditsPerSecond(resolution: SceneResolution): number {
  return resolution === "1080p" ? getFinalCreditsPerSecond() : getDraftCreditsPerSecond();
}

export function creditsForDuration(
  durationSec: number,
  resolution: SceneResolution = "480p",
): number {
  return Math.ceil(durationSec * creditsPerSecond(resolution) * 100) / 100;
}

export function upgradeCreditsForDuration(durationSec: number): number {
  const difference = getFinalCreditsPerSecond() - getDraftCreditsPerSecond();
  return Math.ceil(durationSec * Math.max(difference, 0) * 100) / 100;
}

export async function deductCredits(
  userId: string,
  amount: number,
  description: string,
): Promise<number> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("deduct_credits", {
    user_uuid: userId,
    amount,
    description,
  });

  if (error) {
    if (error.message.toLowerCase().includes("insufficient credits")) {
      throw new Error("Insufficient credits");
    }
    throw new Error(error.message);
  }

  return Number(data);
}

export async function addCredits(
  userId: string,
  amount: number,
  description: string,
  stripeEventId?: string,
): Promise<number> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("add_credits", {
    user_uuid: userId,
    amount,
    description,
    stripe_event_id: stripeEventId ?? null,
  });

  if (error) {
    throw new Error(error.message);
  }

  return Number(data);
}
