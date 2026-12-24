import Link from "next/link";
import {
  AudioLines,
  Captions,
  Clapperboard,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

export default async function HomePage() {
  const signedIn = await isSignedIn();

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#3b0764_0%,_#09090b_42%,_#000_100%)]">
      <SiteHeader signedIn={signedIn} />
      <main>
        <section className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-16 md:grid-cols-[1.1fr_0.9fr] md:py-24">
          <div className="space-y-6">
            <p className="text-sm font-medium tracking-[0.2em] text-amber-300 uppercase">
              Open-source video generation
            </p>
            <h1 className="text-4xl font-semibold tracking-tight text-white md:text-6xl">
              Realistic brand videos for TikTok, Reels, and Shorts.
            </h1>
            <p className="max-w-xl text-lg text-zinc-300">
              Chitra turns a product idea into a directed storyboard, generates
              cinematic clips with Wan 2.2 and LTX-2.5, then stitches voiceover,
              MMAudio foley, and word-level captions in a Remotion studio.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button size="lg" render={<Link href={signedIn ? "/dashboard" : "/signup"} />}>
                Create a video
              </Button>
              <Button size="lg" variant="outline" render={<Link href="/pricing" />}>
                See pricing
              </Button>
            </div>
          </div>
          <div className="rounded-3xl border border-white/10 bg-black/40 p-4 shadow-2xl">
            <div className="aspect-[9/16] max-h-[520px] w-full rounded-2xl bg-[linear-gradient(180deg,#1f2937,#020617)] p-6">
              <div className="flex h-full flex-col justify-between">
                <div className="space-y-2">
                  <p className="text-xs uppercase tracking-[0.3em] text-amber-200">Preview</p>
                  <h2 className="text-3xl font-semibold">Ceramic pour, golden hour</h2>
                </div>
                <div className="space-y-3">
                  <div className="h-2 rounded-full bg-white/10">
                    <div className="h-2 w-2/3 rounded-full bg-amber-300" />
                  </div>
                  <p className="text-sm text-zinc-300">
                    Scene 3 of 5 · dolly in · Kokoro voiceover · karaoke captions
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto grid w-full max-w-6xl gap-4 px-4 pb-16 md:grid-cols-3">
          {[
            {
              title: "TikTok & Reels 9:16",
              copy: "Hook-first vertical stories with punchy camera moves and karaoke captions.",
            },
            {
              title: "YouTube Shorts & 16:9",
              copy: "Export landscape cuts for product explainers and brand films.",
            },
            {
              title: "Instagram 4:5 ads",
              copy: "Center-weighted product placement that survives feed crops.",
            },
          ].map((item) => (
            <Card key={item.title} className="border-white/10 bg-white/5">
              <CardHeader>
                <CardTitle>{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-zinc-300">{item.copy}</CardContent>
            </Card>
          ))}
        </section>

        <section className="mx-auto grid w-full max-w-6xl gap-4 px-4 pb-24 md:grid-cols-2">
          {[
            {
              icon: WandSparkles,
              title: "AI Director",
              copy: "Gemini 2.5 Flash Lite on OpenRouter writes 4-6 Zod-validated scenes with prompts, camera, VO, and SFX.",
            },
            {
              icon: Clapperboard,
              title: "Open-source video",
              copy: "Wan 2.2 14B/5B and LTX-2.5 generate realistic text-to-video, image-to-video, and product shots.",
            },
            {
              icon: AudioLines,
              title: "Voice and foley",
              copy: "Kokoro-82M or F5-TTS voiceover plus MMAudio synced to every generated clip.",
            },
            {
              icon: Captions,
              title: "Studio timeline",
              copy: "Remotion preview, multi-track timeline, Whisper captions, and FFmpeg MP4 export.",
            },
          ].map((item) => (
            <Card key={item.title} className="border-white/10 bg-black/30">
              <CardHeader className="flex flex-row items-center gap-3">
                <item.icon className="size-5 text-amber-300" />
                <CardTitle>{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-zinc-300">{item.copy}</CardContent>
            </Card>
          ))}
        </section>

        <section className="border-t border-white/10 bg-black/40">
          <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-6 px-4 py-16 md:flex-row md:items-center">
            <div>
              <div className="mb-3 flex items-center gap-2 text-amber-300">
                <Sparkles className="size-4" />
                Built for brand teams
              </div>
              <h2 className="text-3xl font-semibold">Train a product LoRA, then generate the campaign.</h2>
            </div>
            <Button size="lg" render={<Link href="/signup" />}>
              Start with Chitra
            </Button>
          </div>
        </section>
      </main>
    </div>
  );
}
