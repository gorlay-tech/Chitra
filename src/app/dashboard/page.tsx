import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardActions } from "@/components/dashboard-actions";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { hasSupabasePublicConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Project } from "@/lib/types";

export default async function DashboardPage() {
  if (!hasSupabasePublicConfig()) {
    return (
      <div className="min-h-screen bg-black">
        <SiteHeader signedIn={false} />
        <main className="mx-auto max-w-3xl px-4 py-16">
          <h1 className="text-3xl font-semibold">Dashboard</h1>
          <p className="mt-3 text-zinc-300">
            Add Supabase environment variables to load saved projects. You can still inspect the studio layout.
          </p>
          <div className="mt-6">
            <Button render={<Link href="/studio/preview" />}>Open studio preview</Button>
          </div>
        </main>
      </div>
    );
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect("/login?next=/dashboard");

  const { data: projects } = await supabase
    .from("projects")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  const { data: profile } = await supabase
    .from("profiles")
    .select("credit_balance")
    .eq("id", userId)
    .maybeSingle();

  return (
    <div className="min-h-screen bg-black">
      <SiteHeader signedIn />
      <main className="mx-auto w-full max-w-6xl px-4 py-10">
        <div className="mb-8 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">Projects</h1>
            <p className="text-zinc-400">{Number(profile?.credit_balance ?? 0)} credits available</p>
          </div>
          <div className="flex gap-2">
            <form action="/auth/signout" method="post">
              <Button variant="outline" type="submit">
                Sign out
              </Button>
            </form>
            <DashboardActions />
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {((projects ?? []) as Project[]).map((project) => (
            <Card key={project.id} className="border-white/10 bg-white/5">
              <CardHeader>
                <CardTitle>{project.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between text-sm text-zinc-400">
                <span>
                  {project.platform_preset} · {project.status}
                </span>
                <Button size="sm" render={<Link href={`/studio/${project.id}`} />}>
                  Open studio
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
