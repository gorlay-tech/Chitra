"use client";

import { useState } from "react";
import { toast } from "sonner";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { VisualDnaPanel } from "@/components/studio/VisualDnaPanel";
import { PLATFORM_SPECS } from "@/lib/platforms";
import { PLATFORM_PRESETS, TTS_MODELS, VIDEO_MODELS } from "@/lib/types";
import { useTimelineStore } from "@/stores/timeline-store";

export function LeftPanel({ preview }: { preview: boolean }) {
  const idea = useTimelineStore((state) => state.idea);
  const platform = useTimelineStore((state) => state.platform);
  const videoModel = useTimelineStore((state) => state.videoModel);
  const ttsModel = useTimelineStore((state) => state.ttsModel);
  const loraId = useTimelineStore((state) => state.loraId);
  const loras = useTimelineStore((state) => state.loras);
  const productImageUrl = useTimelineStore((state) => state.productImageUrl);
  const project = useTimelineStore((state) => state.project);
  const setIdea = useTimelineStore((state) => state.setIdea);
  const setPlatform = useTimelineStore((state) => state.setPlatform);
  const setVideoModel = useTimelineStore((state) => state.setVideoModel);
  const setTtsModel = useTimelineStore((state) => state.setTtsModel);
  const setLoraId = useTimelineStore((state) => state.setLoraId);
  const setProductImageUrl = useTimelineStore((state) => state.setProductImageUrl);
  const setScenes = useTimelineStore((state) => state.setScenes);
  const resolution = useTimelineStore((state) => state.resolution);
  const [busy, setBusy] = useState(false);
  const [loraName, setLoraName] = useState("Brand LoRA");
  const [triggerWord, setTriggerWord] = useState("chitra_brand");
  const [loraFiles, setLoraFiles] = useState<File[]>([]);

  async function persistProject() {
    if (!project || preview) return;
    await fetch(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idea,
        platform_preset: platform,
        video_model: videoModel,
        tts_model: ttsModel,
        lora_id: loraId,
        product_image_url: productImageUrl,
        default_resolution: resolution,
      }),
    });
  }

  async function direct() {
    if (preview) {
      toast.error("Connect Supabase and open a saved project to run the AI Director.");
      return;
    }
    if (!project) return;
    setBusy(true);
    try {
      await persistProject();
      const selectedLora = loras.find((lora) => lora.id === loraId);
      const response = await fetch("/api/director", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          idea,
          platform,
          productImageUrl,
          loraTriggerWord: selectedLora?.trigger_word ?? null,
          persist: true,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Director failed");
      const refreshed = await fetch(`/api/projects/${project.id}`);
      const data = (await refreshed.json()) as {
        scenes: import("@/lib/types").Scene[];
        visualDna?: import("@/lib/types").VisualDnaAsset[];
      };
      if (!refreshed.ok) throw new Error("Failed to reload scenes");
      setScenes(data.scenes);
      if (data.visualDna) useTimelineStore.getState().setVisualDna(data.visualDna);
      toast.success("Storyboard ready");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Director failed");
    } finally {
      setBusy(false);
    }
  }

  async function uploadProduct(file: File) {
    if (preview) {
      toast.error("Uploads require a signed-in project.");
      return;
    }
    const form = new FormData();
    form.set("file", file);
    form.set("bucket", "uploads");
    const response = await fetch("/api/upload", { method: "POST", body: form });
    const payload = (await response.json()) as { url?: string; error?: string };
    if (!response.ok || !payload.url) {
      toast.error(payload.error ?? "Upload failed");
      return;
    }
    setProductImageUrl(payload.url);
    toast.success("Product image uploaded");
  }

  async function trainLora() {
    if (preview) {
      toast.error("LoRA training requires a signed-in account.");
      return;
    }
    if (loraFiles.length < 10 || loraFiles.length > 20) {
      toast.error("Upload 10 to 20 brand images.");
      return;
    }
    setBusy(true);
    try {
      const urls: string[] = [];
      for (const file of loraFiles) {
        const form = new FormData();
        form.set("file", file);
        form.set("bucket", "loras");
        const response = await fetch("/api/upload", { method: "POST", body: form });
        const payload = (await response.json()) as { url?: string; error?: string };
        if (!response.ok || !payload.url) throw new Error(payload.error ?? "Upload failed");
        urls.push(payload.url);
      }
      const response = await fetch("/api/lora/train", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: loraName, triggerWord, imageUrls: urls }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "LoRA training failed");
      toast.success("LoRA training queued");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "LoRA training failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="flex h-full flex-col gap-4 overflow-y-auto border-r border-white/10 bg-zinc-950 p-4">
      <Tabs defaultValue="director" className="gap-4">
        <TabsList className="w-full">
          <TabsTrigger value="director">AI Director</TabsTrigger>
          <TabsTrigger value="dna">Visual DNA</TabsTrigger>
        </TabsList>
        <TabsContent value="dna">
          <VisualDnaPanel preview={preview} />
        </TabsContent>
        <TabsContent value="director" className="flex flex-col gap-4">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-amber-300">AI Director</p>
        <h2 className="text-lg font-semibold">Brief</h2>
      </div>
      <Textarea
        value={idea}
        onChange={(event) => setIdea(event.target.value)}
        placeholder="A ceramic mug launch: steam, pour, morning light, tactile product closeups."
        className="min-h-32"
      />
      <div className="space-y-2">
        <label className="text-xs text-zinc-400">Platform</label>
        <Select value={platform} onValueChange={(value) => value && setPlatform(value as typeof platform)}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PLATFORM_PRESETS.map((preset) => (
              <SelectItem key={preset} value={preset}>
                {PLATFORM_SPECS[preset].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <label className="text-xs text-zinc-400">Video model</label>
        <Select value={videoModel} onValueChange={(value) => value && setVideoModel(value as typeof videoModel)}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VIDEO_MODELS.map((model) => (
              <SelectItem key={model} value={model}>
                {model}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <label className="text-xs text-zinc-400">Voiceover</label>
        <Select value={ttsModel} onValueChange={(value) => value && setTtsModel(value as typeof ttsModel)}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TTS_MODELS.map((model) => (
              <SelectItem key={model} value={model}>
                {model}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <label className="text-xs text-zinc-400">Brand LoRA</label>
        <Select
          value={loraId ?? "none"}
          onValueChange={(value) => setLoraId(!value || value === "none" ? null : value)}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No LoRA</SelectItem>
            {loras.map((lora) => (
              <SelectItem key={lora.id} value={lora.id}>
                {lora.name} · {lora.status}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <label className="text-xs text-zinc-400">Product image</label>
        <Input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void uploadProduct(file);
          }}
        />
        {productImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={productImageUrl} alt="Product" className="h-24 w-full rounded-lg object-cover" />
        ) : null}
      </div>
      <Button disabled={busy} onClick={() => void direct()}>
        Write storyboard
      </Button>
      <div className="space-y-2 rounded-xl border border-white/10 p-3">
        <p className="text-sm font-medium">Train brand LoRA</p>
        <Input value={loraName} onChange={(event) => setLoraName(event.target.value)} />
        <Input value={triggerWord} onChange={(event) => setTriggerWord(event.target.value)} />
        <Input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          onChange={(event) => setLoraFiles(Array.from(event.target.files ?? []))}
        />
        <p className="text-xs text-zinc-500">{loraFiles.length} images selected. Need 10-20.</p>
        <Button variant="outline" disabled={busy} onClick={() => void trainLora()}>
          Dispatch Wan 2.2 trainer
        </Button>
      </div>
        </TabsContent>
      </Tabs>
    </aside>
  );
}
