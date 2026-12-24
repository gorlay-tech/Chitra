import { SiteHeader } from "@/components/site-header";
import { PricingGrid } from "@/components/pricing-grid";
import { hasSupabasePublicConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

async function isSignedIn() {
  if (!hasSupabasePublicConfig()) return false;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    return Boolean(data?.claims?.sub);
  } catch {
    return false;
  }
}

export default async function PricingPage() {
  const signedIn = await isSignedIn();
  return (
    <div className="min-h-screen bg-black">
      <SiteHeader signedIn={signedIn} />
      <main className="mx-auto w-full max-w-6xl px-4 py-16">
        <div className="mb-10 max-w-2xl space-y-3">
          <h1 className="text-4xl font-semibold">Credits that map to seconds of video.</h1>
          <p className="text-zinc-300">
            One credit equals one generated second by default. Subscribe for a monthly
            allotment or buy a one-time pack. Checkout runs through Stripe and tops up
            your Chitra balance after the webhook confirms payment.
          </p>
        </div>
        <PricingGrid signedIn={signedIn} />
      </main>
    </div>
  );
}
