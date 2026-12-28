import type { NextRequest } from "next/server";
import { proxyWorkoutApiRequest } from "../../../../../features/workouts/workout-api-proxy";

interface ExerciseNoteRouteContext {
  params: Promise<{
    exerciseId: string;
  }>;
}

export async function PATCH(
  request: NextRequest,
  context: ExerciseNoteRouteContext
): Promise<Response> {
  const { exerciseId } = await context.params;

  return proxyWorkoutApiRequest(request, `exercises/${encodeURIComponent(exerciseId)}/note`);
}
