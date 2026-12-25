"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ResolutionToggle } from "@/components/studio/resolution-toggle";
import type { SceneResolution } from "@/lib/types";
import { useTimelineStore } from "@/stores/timeline-store";

export function TopBar({ preview }: { preview: boolean }) {
  const project = useTimelineStore((state) => state.project);
  const creditBalance = useTimelineStore((state) => state.creditBalance);
  const resolution = useTimelineStore((state) => state.resolution);
  const setResolution = useTimelineStore((state) => state.setResolution);
  const setScenes = useTimelineStore((state) => state.setScenes);
  const setCreditBalance = useTimelineStore((state) => state.setCreditBalance);
  const [busy, setBusy] = useState<"generate" | "upgrade" | "export" | null>(null);

  async function refreshStudio() {
    if (!project) return;
    const response = await fetch(`/api/projects/${project.id}`);
    const payload = (await response.json()) as {
      scenes?: Parameters<typeof setScenes>[0];
      creditBalance?: number;
    };
    if (response.ok && payload.scenes) setScenes(payload.scenes);
    if (response.ok && typeof payload.creditBalance === "number") {
      setCreditBalance(payload.creditBalance);
    }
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

  async function generateAll() {
    if (preview || !project) {
      toast.error("Open a saved project to generate scenes.");
      return;
    }
    setBusy("generate");
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: project.id, resolution }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Generation failed");
      await refreshStudio();
      toast.success(resolution === "480p" ? "480p drafts queued" : "1080p finals queued");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Generation failed");
    } finally {
      setBusy(null);
    }
  }

  async function renderAllFinals() {
    if (preview || !project) {
      toast.error("Open a saved project to upgrade drafts.");
      return;
    }
    setBusy("upgrade");
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: project.id, upgrade: true }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Upgrade failed");
      await refreshStudio();
      toast.success("1080p finals queued");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upgrade failed");
    } finally {
      setBusy(null);
    }
  }

  async function exportMp4() {
    if (preview || !project) {
      toast.error("Export requires a saved project with generated scenes.");
      return;
    }
    setBusy("export");
    try {
      const response = await fetch("/api/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: project.id }),
      });
      const payload = (await response.json()) as { exportUrl?: string; error?: string };
      if (!response.ok || !payload.exportUrl) {
        throw new Error(payload.error ?? "Export failed");
      }
      window.open(payload.exportUrl, "_blank", "noopener,noreferrer");
      toast.success("Export complete");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export failed");
    } finally {
      setBusy(null);
    }
  }

  async function syncJobs() {
    if (preview || !project) return;
    const response = await fetch("/api/jobs/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: project.id }),
    });
    const payload = (await response.json()) as {
      scenes?: Parameters<typeof setScenes>[0];
      creditBalance?: number;
    };
    if (response.ok && payload.scenes) {
      setScenes(payload.scenes);
    }
    if (response.ok && typeof payload.creditBalance === "number") {
      setCreditBalance(payload.creditBalance);
    }
  }

  return (
    <header className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black px-4 py-2">
      <div className="flex items-center gap-3">
        <Link href="/dashboard" className="text-sm text-zinc-400 hover:text-white">
          Dashboard
        </Link>
        <span className="text-sm font-medium">{project?.title ?? "Studio"}</span>
        {preview ? <Badge variant="secondary">Preview layout</Badge> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ResolutionToggle value={resolution} onChange={(next) => void persistResolution(next)} />
        <Badge>{creditBalance} credits</Badge>
        <Button variant="outline" size="sm" onClick={() => void syncJobs()}>
          Refresh jobs
        </Button>
        <Button size="sm" disabled={busy !== null} onClick={() => void generateAll()}>
          Generate All Scenes
        </Button>
        <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void renderAllFinals()}>
          Render All Finals
        </Button>
        <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => void exportMp4()}>
          Export MP4
        </Button>
      </div>
    </header>
  );
}
