import { z } from "zod";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { renderProjectMp4 } from "@/lib/render";

export const maxDuration = 300;

const bodySchema = z.object({
  projectId: z.string().uuid(),
});

export async function POST(request: Request) {
  try {
    const { userId } = await requireUser();
    const body = bodySchema.parse(await request.json());
    const exportUrl = await renderProjectMp4({
      userId,
      projectId: body.projectId,
    });
    return Response.json({ exportUrl });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return jsonError(error);
  }
}
