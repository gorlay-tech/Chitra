"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function DashboardActions() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function createProject() {
    setPending(true);
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Untitled campaign" }),
      });
      const payload = (await response.json()) as { project?: { id: string }; error?: string };
      if (!response.ok || !payload.project) {
        throw new Error(payload.error ?? "Could not create project");
      }
      router.push(`/studio/${payload.project.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create project");
    } finally {
      setPending(false);
    }
  }

  return (
    <Button disabled={pending} onClick={() => void createProject()}>
      New project
    </Button>
  );
}
