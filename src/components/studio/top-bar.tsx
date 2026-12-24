"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useTimelineStore } from "@/stores/timeline-store";

export function TopBar({ preview }: { preview: boolean }) {
  const project = useTimelineStore((state) => state.project);
  const creditBalance = useTimelineStore((state) => state.creditBalance);
  const setScenes = useTimelineStore((state) => state.setScenes);
  const [busy, setBusy] = useState<"generate" | "export" | null>(null);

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
        body: JSON.stringify({ projectId: project.id }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Generation failed");
      toast.success("All scenes queued");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Generation failed");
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
    const payload = (await response.json()) as { scenes?: Parameters<typeof setScenes>[0] };
    if (response.ok && payload.scenes) {
      setScenes(payload.scenes);
    }
  }

  return (
    <header className="flex h-14 items-center justify-between border-b border-white/10 bg-black px-4">
      <div className="flex items-center gap-3">
        <Link href="/dashboard" className="text-sm text-zinc-400 hover:text-white">
          Dashboard
        </Link>
        <span className="text-sm font-medium">{project?.title ?? "Studio"}</span>
        {preview ? <Badge variant="secondary">Preview layout</Badge> : null}
      </div>
      <div className="flex items-center gap-2">
        <Badge>{creditBalance} credits</Badge>
        <Button variant="outline" size="sm" onClick={() => void syncJobs()}>
          Refresh jobs
        </Button>
        <Button size="sm" disabled={busy !== null} onClick={() => void generateAll()}>
          Generate All Scenes
        </Button>
        <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => void exportMp4()}>
          Export MP4
        </Button>
      </div>
    </header>
  );
}
