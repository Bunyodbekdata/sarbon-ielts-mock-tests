import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { requirePortalRole } from "@/server/authz";
import { getTestDetailForStaff } from "@/server/teacher/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TestStatusActions } from "@/components/teacher/TestStatusActions";

export const dynamic = "force-dynamic";

export default async function TeacherTestDetailPage({
  params,
}: {
  params: Promise<{ testId: string }>;
}) {
  const user = await requirePortalRole("teacher");
  const t = await getTranslations();
  const { testId } = await params;

  const detail = await getTestDetailForStaff(user, testId);
  if (!detail) notFound();

  const {
    test,
    sections,
    passages,
    questions,
    answerKeys,
    mockComponents,
    attemptCount,
  } = detail;

  const isOwner = test.createdBy === user.id;
  const keyMap = new Map(answerKeys.map((k) => [k.questionId, k.originalKey]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/teacher/tests"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#6B7570] hover:text-[#0C3F30] mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {t("nav.tests")}
          </Link>
          <h1 className="text-2xl font-bold text-[#1F2A26]">{test.title}</h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <Badge variant="sage">{t(`modules.${test.module}`)}</Badge>
            <Badge variant={test.status === "published" ? "sage" : "gold"}>
              {t(`status.${test.status}`)}
            </Badge>
            <span className="text-xs text-[#6B7570] tabular-nums">
              {Math.round(test.durationSeconds / 60)} {t("common.minutes")} •{" "}
              {test.module === "full_mock"
                ? t("common.modulesCount", { count: mockComponents.length })
                : questions.length > 0
                  ? `${questions.length} ${t("common.questions")}`
                  : `${sections.length} ${t("common.tasks")}`}
            </span>
          </div>
        </div>
        <TestStatusActions
          testId={test.id}
          status={test.status}
          canEdit={isOwner}
          attemptCount={attemptCount}
        />
      </div>

      {test.module === "full_mock" && (
        <Card>
          <CardHeader>
            <CardTitle>Full Mock Components</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {mockComponents.map((mc) => (
              <div
                key={mc.componentTestId}
                className="flex items-center justify-between rounded-xl border border-[#E4E2DA] p-3"
              >
                <span className="font-medium text-sm">{mc.title}</span>
                <div className="flex items-center gap-2">
                  <Badge variant="muted">{t(`modules.${mc.module}`)}</Badge>
                  <Link
                    href={`/teacher/tests/${mc.componentTestId}`}
                    className="text-xs font-semibold text-[#0C3F30] hover:underline"
                  >
                    {t("common.view")}
                  </Link>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {sections.map((sec) => {
        const passage = passages.find((p) => p.sectionId === sec.id);
        let content: {
          prompt?: string;
          imageFileId?: string | null;
          questions?: string[];
          cueCard?: { topic: string; bullets: string[] };
        } = {};
        try {
          content = JSON.parse(sec.contentJson || "{}");
        } catch {}

        const secQuestions = questions.filter((q) => q.sectionId === sec.id);

        return (
          <Card key={sec.id}>
            <CardHeader>
              <CardTitle>{sec.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {sec.audioFileId && (
                <div>
                  <audio controls preload="metadata" src={`/api/files/${sec.audioFileId}`} />
                </div>
              )}
              {passage && (
                <div className="rounded-xl bg-[#F5F4EF] p-4 text-sm text-[#1F2A26]">
                  <div className="font-semibold mb-1">{passage.title}</div>
                  {passage.subtitle && (
                    <div className="text-xs text-[#6B7570] mb-2">{passage.subtitle}</div>
                  )}
                </div>
              )}
              {content.prompt && (
                <div className="rounded-xl bg-[#F5F4EF] p-4 text-sm whitespace-pre-wrap">
                  {content.prompt}
                </div>
              )}
              {content.imageFileId && (
                <div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/files/${content.imageFileId}`}
                    alt={sec.title}
                    className="max-h-64 rounded-xl border border-[#E4E2DA]"
                  />
                </div>
              )}
              {content.cueCard && (
                <div className="rounded-xl bg-[#F5F4EF] p-4 text-sm space-y-1">
                  <div className="font-semibold">{content.cueCard.topic}</div>
                  <ul className="list-disc pl-5 text-xs text-[#6B7570]">
                    {content.cueCard.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              )}
              {content.questions && content.questions.length > 0 && (
                <ul className="list-disc pl-5 text-sm space-y-1">
                  {content.questions.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              )}
              {secQuestions.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {secQuestions.map((q) => (
                    <div
                      key={q.id}
                      className="rounded-lg border border-[#E4E2DA] px-3 py-2 text-xs flex justify-between gap-2"
                    >
                      <span className="text-[#1F2A26] truncate">
                        <strong className="text-[#0C3F30]">Q{q.number}:</strong>{" "}
                        {q.prompt}
                      </span>
                      <span className="font-mono font-semibold text-[#0C3F30] shrink-0">
                        {keyMap.get(q.id) ?? ""}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
