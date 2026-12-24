"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { CHECKOUT_ITEMS } from "@/lib/stripe";

export function PricingGrid({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function checkout(itemId: string) {
    if (!signedIn) {
      router.push("/login?next=/pricing");
      return;
    }
    setPendingId(itemId);
    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId }),
      });
      const payload = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !payload.url) {
        throw new Error(payload.error ?? "Checkout failed");
      }
      window.location.href = payload.url;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Checkout failed");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {CHECKOUT_ITEMS.map((item) => (
        <Card key={item.id} className="border-white/10 bg-white/5">
          <CardHeader>
            <CardTitle>{item.name}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-zinc-300">{item.description}</CardContent>
          <CardFooter>
            <Button
              className="w-full"
              disabled={pendingId === item.id}
              onClick={() => checkout(item.id)}
            >
              {pendingId === item.id ? "Redirecting..." : item.mode === "subscription" ? "Subscribe" : "Buy credits"}
            </Button>
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}
