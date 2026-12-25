import type { VisualDnaAsset } from "@/lib/types";

export function dnaTag(name: string): string {
  const compact = name.replace(/[^a-zA-Z0-9]+/g, "");
  return `@${compact || "Asset"}`;
}

export function normalizeDnaTag(value: string): string {
  return value.replace(/^@/, "").replace(/[^a-zA-Z0-9]+/g, "").toLowerCase();
}

export function findDnaByTag(
  assets: VisualDnaAsset[],
  tag: string | null | undefined,
): VisualDnaAsset | undefined {
  if (!tag) return undefined;
  const needle = normalizeDnaTag(tag);
  return assets.find(
    (asset) =>
      normalizeDnaTag(asset.name) === needle ||
      normalizeDnaTag(dnaTag(asset.name)) === needle,
  );
}

export function weaveDnaPrompt(
  prompt: string,
  assets: VisualDnaAsset[],
): string {
  if (assets.length === 0) return prompt;
  const anchors = assets
    .map((asset) => {
      const details = asset.visual_prompt_anchors.trim() || asset.name;
      return `${dnaTag(asset.name)} (${asset.type}): ${details}`;
    })
    .join(" ");
  return `${prompt} Keep Visual DNA locked: ${anchors}`;
}
