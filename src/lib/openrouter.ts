import { z } from "zod";
import { getOpenRouterConfig } from "@/lib/env";
import type { PlatformPreset, Storyboard } from "@/lib/types";

const storyboardSchema = z.object({
  title: z.string().min(1),
  hook: z.string().min(1),
  scenes: z
    .array(
      z.object({
        title: z.string().min(1),
        prompt: z.string().min(8),
        camera_motion: z.string().min(1),
        duration_sec: z.number().min(3).max(10),
        voiceover_script: z.string().min(1),
        sfx_cue: z.string().min(1),
      }),
    )
    .min(4)
    .max(6),
});

const PLATFORM_GUIDANCE: Record<PlatformPreset, string> = {
  tiktok_9_16:
    "Vertical 9:16 TikTok/Reels pacing. Strong first-second hook, punchy cuts, on-screen product clarity.",
  youtube_16_9:
    "Horizontal 16:9 YouTube. Cinematic framing, slightly longer establishing shots, clear product hero moments.",
  instagram_4_5:
    "Instagram feed 4:5. Center-weighted compositions that survive a 1:1 crop before export to 4:5.",
  product_ad:
    "Performance product ad. Open on the product, show use, proof, and a closing pack shot with CTA energy.",
};

export async function generateStoryboard(input: {
  idea: string;
  platform: PlatformPreset;
  productImageUrl?: string | null;
  loraTriggerWord?: string | null;
}): Promise<Storyboard> {
  const { apiKey, model } = getOpenRouterConfig();

  const system = [
    "You are Chitra's AI Director for brand, e-commerce, and social video.",
    "Return only JSON that matches the provided schema.",
    "Write photoreal visual prompts suitable for Wan 2.2 and LTX-2.5.",
    "Each scene needs a camera_motion from: static, dolly_in, dolly_out, dolly_left, dolly_right, jib_up, jib_down, pan_left, pan_right, orbit, focus_shift.",
    "Voiceover must be speakable in the scene duration.",
    "sfx_cue must describe foley or ambience that MMAudio can generate.",
  ].join(" ");

  const userContent: Array<Record<string, unknown>> = [
    {
      type: "text",
      text: [
        `Idea: ${input.idea}`,
        `Platform: ${input.platform}. ${PLATFORM_GUIDANCE[input.platform]}`,
        input.loraTriggerWord
          ? `Include the brand LoRA trigger word "${input.loraTriggerWord}" in every visual prompt.`
          : "No custom LoRA trigger word was provided.",
        "Split the concept into 4 to 6 cohesive scenes.",
      ].join("\n"),
    },
  ];

  if (input.productImageUrl) {
    userContent.push({
      type: "image_url",
      image_url: { url: input.productImageUrl },
    });
  }

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.APP_URL ?? "http://localhost:3000",
      "X-Title": "Chitra",
    },
    body: JSON.stringify({
      model,
      temperature: 0.6,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "chitra_storyboard",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["title", "hook", "scenes"],
            properties: {
              title: { type: "string" },
              hook: { type: "string" },
              scenes: {
                type: "array",
                minItems: 4,
                maxItems: 6,
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: [
                    "title",
                    "prompt",
                    "camera_motion",
                    "duration_sec",
                    "voiceover_script",
                    "sfx_cue",
                  ],
                  properties: {
                    title: { type: "string" },
                    prompt: { type: "string" },
                    camera_motion: { type: "string" },
                    duration_sec: { type: "number" },
                    voiceover_script: { type: "string" },
                    sfx_cue: { type: "string" },
                  },
                },
              },
            },
          },
        },
      },
      messages: [
        { role: "system", content: system },
        { role: "user", content: userContent },
      ],
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`OpenRouter request failed (${response.status}): ${body}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("OpenRouter returned an empty storyboard");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error("OpenRouter returned non-JSON storyboard content");
  }

  return storyboardSchema.parse(parsed);
}
