import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { GATE_COOKIE, verifyGateToken } from "@/server/auth";
import { requirePortalRole } from "@/server/authz";
import { serializeExamState } from "@/server/exam/engine";
import { getSetting } from "@/server/settings";
import { ExamRunner } from "@/components/exam/ExamRunner";

export const dynamic = "force-dynamic";

export default async function StudentExamPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const user = await requirePortalRole("student");

  const gateEnabled = await getSetting("access_gate_enabled");
  if (gateEnabled) {
    const cookieStore = await cookies();
    const gateToken = cookieStore.get(GATE_COOKIE)?.value;
    if (!verifyGateToken(gateToken)) {
      redirect("/access");
    }
  }

  const { attemptId } = await params;
  const state = await serializeExamState(attemptId, user.id);

  if (!state) {
    notFound();
  }

  if (state.mode !== "full_mock" && state.attempt.status !== "in_progress") {
    if (state.attempt.parentAttemptId) {
      redirect(`/student/exam/${state.attempt.parentAttemptId}`);
    }
    redirect(`/student/results/${state.attempt.id}`);
  }

  return <ExamRunner initialState={state} />;
}
