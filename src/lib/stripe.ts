import Stripe from "stripe";
import { optionalEnv, requireEnv } from "@/lib/env";

export function getStripe(): Stripe {
  const { STRIPE_SECRET_KEY } = requireEnv(["STRIPE_SECRET_KEY"]);
  return new Stripe(STRIPE_SECRET_KEY);
}

export type CheckoutItem = {
  id: string;
  name: string;
  description: string;
  priceEnv: string;
  creditsEnv: string;
  mode: "subscription" | "payment";
  fallbackCredits: number;
};

export const CHECKOUT_ITEMS: CheckoutItem[] = [
  {
    id: "starter",
    name: "Starter",
    description: "Monthly plan with 200 generation credits.",
    priceEnv: "STRIPE_PRICE_STARTER",
    creditsEnv: "STARTER_PLAN_CREDITS",
    mode: "subscription",
    fallbackCredits: 200,
  },
  {
    id: "pro",
    name: "Pro",
    description: "Monthly plan with 800 generation credits.",
    priceEnv: "STRIPE_PRICE_PRO",
    creditsEnv: "PRO_PLAN_CREDITS",
    mode: "subscription",
    fallbackCredits: 800,
  },
  {
    id: "studio",
    name: "Studio",
    description: "Monthly plan with 2500 generation credits.",
    priceEnv: "STRIPE_PRICE_STUDIO",
    creditsEnv: "STUDIO_PLAN_CREDITS",
    mode: "subscription",
    fallbackCredits: 2500,
  },
  {
    id: "credits_100",
    name: "100 credits",
    description: "One-time credit pack.",
    priceEnv: "STRIPE_PRICE_CREDITS_100",
    creditsEnv: "PACK_100_CREDITS",
    mode: "payment",
    fallbackCredits: 100,
  },
  {
    id: "credits_500",
    name: "500 credits",
    description: "One-time credit pack.",
    priceEnv: "STRIPE_PRICE_CREDITS_500",
    creditsEnv: "PACK_500_CREDITS",
    mode: "payment",
    fallbackCredits: 500,
  },
  {
    id: "credits_1500",
    name: "1500 credits",
    description: "One-time credit pack.",
    priceEnv: "STRIPE_PRICE_CREDITS_1500",
    creditsEnv: "PACK_1500_CREDITS",
    mode: "payment",
    fallbackCredits: 1500,
  },
];

export function getCheckoutItem(id: string): CheckoutItem {
  const item = CHECKOUT_ITEMS.find((entry) => entry.id === id);
  if (!item) {
    throw new Error(`Unknown checkout item: ${id}`);
  }
  return item;
}

export function creditsForPriceId(priceId: string): number | null {
  for (const item of CHECKOUT_ITEMS) {
    if (optionalEnv(item.priceEnv) === priceId) {
      const configured = optionalEnv(item.creditsEnv);
      return configured ? Number(configured) : item.fallbackCredits;
    }
  }
  return null;
}

export function requirePriceId(item: CheckoutItem): string {
  return requireEnv([item.priceEnv])[item.priceEnv];
}
