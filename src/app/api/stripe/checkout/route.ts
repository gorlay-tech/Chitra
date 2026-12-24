import { z } from "zod";
import { jsonError, getAppUrl } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCheckoutItem, getStripe, requirePriceId } from "@/lib/stripe";

const bodySchema = z.object({
  itemId: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const { userId, supabase } = await requireUser();
    const body = bodySchema.parse(await request.json());
    const item = getCheckoutItem(body.itemId);
    const priceId = requirePriceId(item);
    const stripe = getStripe();

    const { data: profile, error } = await supabase
      .from("profiles")
      .select("email, stripe_customer_id")
      .eq("id", userId)
      .single();
    if (error || !profile) {
      throw new Error(error?.message ?? "Profile not found");
    }

    let customerId = profile.stripe_customer_id as string | null;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: profile.email ?? undefined,
        metadata: { userId },
      });
      customerId = customer.id;
      const admin = createAdminClient();
      await admin
        .from("profiles")
        .update({ stripe_customer_id: customerId })
        .eq("id", userId);
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: item.mode,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${getAppUrl()}/dashboard?checkout=success`,
      cancel_url: `${getAppUrl()}/pricing?checkout=cancelled`,
      metadata: {
        userId,
        itemId: item.id,
      },
      subscription_data:
        item.mode === "subscription"
          ? { metadata: { userId, itemId: item.id } }
          : undefined,
    });

    if (!session.url) {
      throw new Error("Stripe did not return a checkout URL");
    }

    return Response.json({ url: session.url });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return jsonError(error);
  }
}
