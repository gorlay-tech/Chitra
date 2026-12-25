"use client";

import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { ResolutionToggle } from "@/components/studio/resolution-toggle";
import { dnaTag } from "@/lib/visual-dna";
import type { SceneResolution } from "@/lib/types";
import { useTimelineStore } from "@/stores/timeline-store";

export function Timeline({ preview }: { preview: boolean }) {
  const scenes = useTimelineStore((state) => state.scenes);
  const visualDna = useTimelineStore((state) => state.visualDna);
  const selectedSceneId = useTimelineStore((state) => state.selectedSceneId);
  const selectScene = useTimelineStore((state) => state.selectScene);
  const reorderScenes = useTimelineStore((state) => state.reorderScenes);
  const trimScene = useTimelineStore((state) => state.trimScene);
  const project = useTimelineStore((state) => state.project);
  const setScenes = useTimelineStore((state) => state.setScenes);
  const setCreditBalance = useTimelineStore((state) => state.setCreditBalance);
  const upsertScene = useTimelineStore((state) => state.upsertScene);
  const resolution = useTimelineStore((state) => state.resolution);
  const setResolution = useTimelineStore((state) => state.setResolution);

  async function refreshCredits() {
    if (!project) return;
    const response = await fetch(`/api/projects/${project.id}`);
    const payload = (await response.json()) as { creditBalance?: number };
    if (response.ok && typeof payload.creditBalance === "number") {
      setCreditBalance(payload.creditBalance);
    }
  }

  async function persistOrder(nextIds: string[]) {
    if (preview || !project) return;
    const response = await fetch("/api/scenes/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: project.id, sceneIds: nextIds }),
    });
    const payload = (await response.json()) as { scenes?: typeof scenes; error?: string };
    if (!response.ok) {
      toast.error(payload.error ?? "Could not reorder scenes");
      return;
    }
    if (payload.scenes) setScenes(payload.scenes);
  }

  async function persistTrim(sceneId: string, start: number, end: number) {
    if (preview) return;
    await fetch(`/api/scenes/${sceneId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trim_start_sec: start, trim_end_sec: end }),
    });
  }

  async function persistResolution(next: SceneResolution) {
    setResolution(next);
    if (preview || !project) return;
    await fetch(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ default_resolution: next }),
    });
  }

  async function regenerate(sceneId: string, nextResolution: SceneResolution) {
    if (preview) {
      toast.error("Generation requires a saved project and API keys.");
      return;
    }
    const response = await fetch("/api/generate/scene", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sceneId, resolution: nextResolution }),
    });
    const payload = (await response.json()) as { scene?: (typeof scenes)[number]; error?: string };
    if (!response.ok) {
      toast.error(payload.error ?? "Regeneration failed");
      return;
    }
    if (payload.scene) upsertScene(payload.scene);
    await refreshCredits();
    toast.success(nextResolution === "480p" ? "480p draft queued" : "1080p scene queued");
  }

  async function upgradeScene(sceneId: string) {
    if (preview) {
      toast.error("Upgrade requires a saved project.");
      return;
    }
    const response = await fetch("/api/generate/scene", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sceneId, upgrade: true }),
    });
    const payload = (await response.json()) as { scene?: (typeof scenes)[number]; error?: string };
    if (!response.ok) {
      toast.error(payload.error ?? "Upgrade failed");
      return;
    }
    if (payload.scene) upsertScene(payload.scene);
    await refreshCredits();
    toast.success("1080p upgrade queued");
  }

  return (
    <section className="border-t border-white/10 bg-zinc-950 p-3">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Timeline</h2>
        <p className="text-xs text-zinc-500">Video · Voiceover · SFX · Captions</p>
      </div>
      <div className="space-y-3 overflow-x-auto">
        {scenes.length === 0 ? (
          <p className="text-sm text-zinc-500">Write a storyboard to populate tracks.</p>
        ) : null}
        {scenes.map((scene, index) => {
          const selected = scene.id === selectedSceneId;
          const duration = Number(scene.duration_sec) || 5;
          const trimStart = Number(scene.trim_start_sec) || 0;
          const trimEnd = Number(scene.trim_end_sec ?? duration) || duration;
          const isDraft =
            scene.resolution === "480p" && Boolean(scene.video_url || scene.draft_video_url);
          const assigned = visualDna.filter(
            (asset) =>
              scene.character_ids?.includes(asset.id) || asset.id === scene.location_id,
          );
          return (
            <div
              key={scene.id}
              className={`rounded-xl border p-3 ${selected ? "border-amber-300/60 bg-amber-300/5" : "border-white/10"}`}
            >
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="text-left text-sm font-medium"
                  onClick={() => selectScene(scene.id)}
                >
                  {index + 1}. {scene.title || "Untitled scene"}
                </button>
                <Badge variant="secondary">{scene.status}</Badge>
                {isDraft ? <Badge>DRAFT 480p</Badge> : null}
                {scene.resolution === "1080p" && scene.video_url ? (
                  <Badge variant="secondary">1080p master</Badge>
                ) : null}
                {assigned.map((asset) => (
                  <Badge key={asset.id} variant="secondary">
                    {dnaTag(asset.name)}
                  </Badge>
                ))}
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <ResolutionToggle
                    compact
                    value={scene.resolution === "1080p" ? "1080p" : resolution}
                    onChange={(next) => {
                      void persistResolution(next);
                    }}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={index === 0}
                    onClick={() => {
                      reorderScenes(index, index - 1);
                      const ids = useTimelineStore.getState().scenes.map((item) => item.id);
                      void persistOrder(ids);
                    }}
                  >
                    Left
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={index === scenes.length - 1}
                    onClick={() => {
                      reorderScenes(index, index + 1);
                      const ids = useTimelineStore.getState().scenes.map((item) => item.id);
                      void persistOrder(ids);
                    }}
                  >
                    Right
                  </Button>
                  {isDraft ? (
                    <Button size="sm" variant="secondary" onClick={() => void upgradeScene(scene.id)}>
                      <Sparkles className="size-3.5" />
                      Upgrade to 1080p
                    </Button>
                  ) : null}
                  <Button size="sm" onClick={() => void regenerate(scene.id, resolution)}>
                    Regenerate
                  </Button>
                </div>
              </div>
              <div className="grid gap-2 text-xs">
                <Track
                  label="Video"
                  value={
                    scene.video_url
                      ? isDraft
                        ? "DRAFT 480p clip ready"
                        : "clip ready"
                      : scene.video_status
                  }
                />
                <Track label="Voiceover" value={scene.voiceover_url ? "VO ready" : scene.voiceover_status} />
                <Track label="SFX" value={scene.audio_url ? "foley ready" : scene.sfx_status} />
                <Track
                  label="Captions"
                  value={
                    scene.caption_words.length > 0
                      ? `${scene.caption_words.length} words`
                      : scene.caption_status
                  }
                />
              </div>
              <div className="mt-3 space-y-2">
                <p className="text-xs text-zinc-400">
                  Trim {trimStart.toFixed(1)}s – {trimEnd.toFixed(1)}s
                </p>
                <Slider
                  min={0}
                  max={duration}
                  step={0.1}
                  value={[trimStart, trimEnd]}
                  onValueChange={(value) => {
                    const next = Array.isArray(value) ? value : [0, duration];
                    const start = Number(next[0] ?? 0);
                    const end = Number(next[1] ?? duration);
                    trimScene(scene.id, start, end);
                    void persistTrim(scene.id, start, end);
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Track({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[88px_1fr] items-center gap-2">
      <span className="text-zinc-500">{label}</span>
      <div className="rounded-md bg-white/5 px-2 py-1 text-zinc-200">{value}</div>
    </div>
  );
}
