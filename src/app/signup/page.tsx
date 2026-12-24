import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { SiteHeader } from "@/components/site-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { hasSupabasePublicConfig } from "@/lib/env";

export default function SignupPage() {
  return (
    <div className="min-h-screen bg-black">
      <SiteHeader signedIn={false} />
      <main className="mx-auto flex w-full max-w-md px-4 py-16">
        <Card className="w-full border-white/10 bg-white/5">
          <CardHeader>
            <CardTitle>Create your Chitra account</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Suspense>
              <AuthForm mode="signup" configured={hasSupabasePublicConfig()} />
            </Suspense>
            <p className="text-sm text-zinc-400">
              Already have an account?{" "}
              <Link className="text-amber-300" href="/login">
                Log in
              </Link>
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
