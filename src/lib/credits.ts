import { createAdminClient } from "@/lib/supabase/admin";
import { getCreditsPerVideoSecond } from "@/lib/env";

export function creditsForDuration(durationSec: number): number {
  return Math.ceil(durationSec * getCreditsPerVideoSecond() * 100) / 100;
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
