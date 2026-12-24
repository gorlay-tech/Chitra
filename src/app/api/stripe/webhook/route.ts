import { addCredits } from "@/lib/credits";
import { jsonError, requireEnv } from "@/lib/env";
import { creditsForPriceId, getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import type Stripe from "stripe";

export const runtime = "nodejs";

async function creditFromCheckout(session: Stripe.Checkout.Session, eventId: string) {
  const userId = session.metadata?.userId;
  if (!userId) {
    throw new Error("Checkout session is missing userId metadata");
  }

  const stripe = getStripe();
  const full = await stripe.checkout.sessions.retrieve(session.id, {
    expand: ["line_items.data.price"],
  });
  const priceId = full.line_items?.data[0]?.price?.id;
  if (!priceId) {
    throw new Error("Checkout session has no price");
  }
  const credits = creditsForPriceId(priceId);
  if (!credits) {
    throw new Error(`No credit mapping for Stripe price ${priceId}`);
  }

  await addCredits(
    userId,
    credits,
    `Stripe checkout ${session.id}`,
    eventId,
  );

  if (session.customer && typeof session.customer === "string") {
    const admin = createAdminClient();
    await admin
      .from("profiles")
      .update({ stripe_customer_id: session.customer })
      .eq("id", userId);
  }
}

async function creditFromInvoice(invoice: Stripe.Invoice, eventId: string) {
  if (invoice.billing_reason === "subscription_create") {
    return;
  }
  const customerId =
    typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
  if (!customerId) return;

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();
  if (!profile) return;

  const priceId = invoice.lines.data[0]?.pricing?.price_details?.price;
  const fallbackPrice = invoice.lines.data[0] as unknown as {
    price?: { id?: string };
  };
  const resolved = typeof priceId === "string" ? priceId : fallbackPrice.price?.id;
  if (!resolved) return;
  const credits = creditsForPriceId(resolved);
  if (!credits) return;

  await addCredits(profile.id, credits, `Stripe invoice ${invoice.id}`, eventId);
}

export async function POST(request: Request) {
  try {
    const { STRIPE_WEBHOOK_SECRET } = requireEnv(["STRIPE_WEBHOOK_SECRET"]);
    const stripe = getStripe();
    const signature = request.headers.get("stripe-signature");
    if (!signature) {
      return Response.json({ error: "Missing stripe-signature header" }, { status: 400 });
    }

    const rawBody = await request.text();
    const event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      STRIPE_WEBHOOK_SECRET,
    );

    if (event.type === "checkout.session.completed") {
      await creditFromCheckout(event.data.object, event.id);
    }

    if (event.type === "invoice.paid") {
      await creditFromInvoice(event.data.object, event.id);
    }

    return Response.json({ received: true });
  } catch (error) {
    return jsonError(error, 400);
  }
}
