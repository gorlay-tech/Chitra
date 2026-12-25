"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { LeftPanel } from "@/components/studio/left-panel";
import { Timeline } from "@/components/studio/timeline";
import { TopBar } from "@/components/studio/top-bar";

const PreviewPlayer = dynamic(
  () => import("@/components/studio/preview-player").then((mod) => mod.PreviewPlayer),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center bg-zinc-950 text-sm text-zinc-400">
        Loading preview…
      </div>
    ),
  },
);
import { createClient } from "@/lib/supabase/client";
import { hasBrowserSupabase } from "@/lib/browser-env";
import type { Project, Scene, TrainedLora, VisualDnaAsset } from "@/lib/types";
import { useTimelineStore } from "@/stores/timeline-store";

export function StudioApp({
  preview,
  project,
  scenes,
  loras,
  visualDna,
  creditBalance,
}: {
  preview: boolean;
  project: Project;
  scenes: Scene[];
  loras: TrainedLora[];
  visualDna: VisualDnaAsset[];
  creditBalance: number;
}) {
  const hydrate = useTimelineStore((state) => state.hydrate);
  const upsertScene = useTimelineStore((state) => state.upsertScene);

  useEffect(() => {
    hydrate({ project, scenes, loras, visualDna, creditBalance });
  }, [hydrate, project, scenes, loras, visualDna, creditBalance]);

  useEffect(() => {
    if (preview || !hasBrowserSupabase()) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`studio-${project.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "scenes",
          filter: `project_id=eq.${project.id}`,
        },
        (payload) => {
          if (payload.new && typeof payload.new === "object" && "id" in payload.new) {
            upsertScene(payload.new as Scene);
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [preview, project.id, upsertScene]);

  return (
    <div className="flex h-screen flex-col bg-black text-zinc-50">
      <TopBar preview={preview} />
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[320px_1fr]">
        <LeftPanel preview={preview} />
        <div className="flex min-h-0 flex-col">
          <div className="min-h-0 flex-1 overflow-hidden">
            <PreviewPlayer />
          </div>
          <div className="max-h-[42vh] overflow-y-auto">
            <Timeline preview={preview} />
          </div>
        </div>
      </div>
    </div>
  );
}
