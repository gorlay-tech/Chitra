"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { dnaTag } from "@/lib/visual-dna";
import { KOKORO_VOICES, VISUAL_DNA_TYPES, type VisualDnaType } from "@/lib/types";
import { useTimelineStore } from "@/stores/timeline-store";

export function VisualDnaPanel({ preview }: { preview: boolean }) {
  const project = useTimelineStore((state) => state.project);
  const visualDna = useTimelineStore((state) => state.visualDna);
  const upsertVisualDna = useTimelineStore((state) => state.upsertVisualDna);
  const removeVisualDna = useTimelineStore((state) => state.removeVisualDna);
  const [name, setName] = useState("");
  const [type, setType] = useState<VisualDnaType>("character");
  const [anchors, setAnchors] = useState("");
  const [voiceId, setVoiceId] = useState<string>("af_heart");
  const [busy, setBusy] = useState(false);

  async function saveUploaded(file: File) {
    if (preview || !project) {
      toast.error("Visual DNA requires a saved project.");
      return;
    }
    if (!name.trim()) {
      toast.error("Name the character, location, or product first.");
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("bucket", "uploads");
      const upload = await fetch("/api/upload", { method: "POST", body: form });
      const uploaded = (await upload.json()) as { url?: string; error?: string };
      if (!upload.ok || !uploaded.url) throw new Error(uploaded.error ?? "Upload failed");
      const response = await fetch("/api/visual-dna", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          name: name.trim(),
          type,
          referenceImageUrl: uploaded.url,
          visualPromptAnchors: anchors.trim() || name.trim(),
          voiceId: type === "character" ? voiceId : null,
        }),
      });
      const payload = (await response.json()) as { asset?: (typeof visualDna)[number]; error?: string };
      if (!response.ok || !payload.asset) throw new Error(payload.error ?? "Could not save Visual DNA");
      upsertVisualDna(payload.asset);
      setName("");
      setAnchors("");
      toast.success(`${dnaTag(payload.asset.name)} saved`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Visual DNA upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function generateSheet() {
    if (preview || !project) {
      toast.error("Visual DNA requires a saved project.");
      return;
    }
    if (!name.trim() || anchors.trim().length < 8) {
      toast.error("Add a name and a visual description.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/visual-dna/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          name: name.trim(),
          type,
          description: anchors.trim(),
          voiceId: type === "character" ? voiceId : null,
        }),
      });
      const payload = (await response.json()) as { asset?: (typeof visualDna)[number]; error?: string };
      if (!response.ok || !payload.asset) throw new Error(payload.error ?? "Sheet generation failed");
      upsertVisualDna(payload.asset);
      setName("");
      setAnchors("");
      toast.success(`${dnaTag(payload.asset.name)} sheet ready`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Sheet generation failed");
    } finally {
      setBusy(false);
    }
  }

  async function updateVoice(assetId: string, nextVoice: string) {
    const response = await fetch(`/api/visual-dna/${assetId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voiceId: nextVoice }),
    });
    const payload = (await response.json()) as { asset?: (typeof visualDna)[number]; error?: string };
    if (!response.ok || !payload.asset) {
      toast.error(payload.error ?? "Could not update voice");
      return;
    }
    upsertVisualDna(payload.asset);
  }

  async function removeAsset(assetId: string) {
    const response = await fetch(`/api/visual-dna/${assetId}`, { method: "DELETE" });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok) {
      toast.error(payload.error ?? "Could not delete Visual DNA");
      return;
    }
    removeVisualDna(assetId);
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-amber-300">Visual DNA</p>
        <h2 className="text-lg font-semibold">Character and location bible</h2>
        <p className="mt-1 text-xs text-zinc-400">
          Lock faces, products, and sets across every scene without retraining a LoRA.
        </p>
      </div>
      <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Maya or Neon Rooftop" />
      <Select value={type} onValueChange={(value) => value && setType(value as VisualDnaType)}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {VISUAL_DNA_TYPES.map((item) => (
            <SelectItem key={item} value={item}>
              {item}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Textarea
        value={anchors}
        onChange={(event) => setAnchors(event.target.value)}
        placeholder="28-year-old detective in a tan trench coat, cinematic portrait, neutral background"
        className="min-h-24"
      />
      {type === "character" ? (
        <Select value={voiceId} onValueChange={(value) => value && setVoiceId(value)}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {KOKORO_VOICES.map((voice) => (
              <SelectItem key={voice} value={voice}>
                {voice}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      <div
        className="rounded-xl border border-dashed border-white/15 p-3 text-xs text-zinc-400"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files?.[0];
          if (file) void saveUploaded(file);
        }}
      >
        Drop a face, product, or set photo here, or choose a file.
        <Input
          className="mt-2"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void saveUploaded(file);
          }}
        />
      </div>
      <Button className="w-full" disabled={busy} onClick={() => void generateSheet()}>
        Generate character/set sheet
      </Button>
      <div className="space-y-3">
        {visualDna.length === 0 ? (
          <p className="text-xs text-zinc-500">No Visual DNA yet. Add a cast member or set.</p>
        ) : null}
        {visualDna.map((asset) => (
          <div key={asset.id} className="rounded-xl border border-white/10 p-3">
            <div className="flex gap-3">
              {asset.reference_image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={asset.reference_image_url}
                  alt={asset.name}
                  className="h-16 w-16 rounded-lg object-cover"
                />
              ) : (
                <div className="h-16 w-16 rounded-lg bg-white/5" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium">{asset.name}</p>
                  <Badge variant="secondary">{dnaTag(asset.name)}</Badge>
                </div>
                <p className="text-xs capitalize text-zinc-500">{asset.type}</p>
                <p className="mt-1 line-clamp-2 text-xs text-zinc-400">{asset.visual_prompt_anchors}</p>
              </div>
            </div>
            {asset.type === "character" ? (
              <Select
                value={asset.voice_id ?? "af_heart"}
                onValueChange={(value) => value && void updateVoice(asset.id, value)}
              >
                <SelectTrigger className="mt-2 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {KOKORO_VOICES.map((voice) => (
                    <SelectItem key={voice} value={voice}>
                      {voice}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            <Button
              className="mt-2"
              size="sm"
              variant="outline"
              onClick={() => void removeAsset(asset.id)}
            >
              Remove
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
