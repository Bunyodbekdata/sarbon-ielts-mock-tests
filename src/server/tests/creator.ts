import "server-only";
import crypto from "node:crypto";
import { eq, inArray, and } from "drizzle-orm";
import { z } from "zod";
import { db, type DB } from "@/server/db";
import {
  answerKeys,
  files,
  fullMockComponents,
  questionGroups,
  questionOptions,
  questions,
  readingPassages,
  teacherProfiles,
  testSections,
  tests,
} from "@/server/db/schema";
import {
  ContentQuestionGroupSchema,
  ListeningContentSchema,
  ReadingContentSchema,
  SpeakingContentSchema,
  WritingContentSchema,
} from "@/lib/content/schema";
import { expandAnswerKey } from "@/lib/scoring/normalize";
import type { AuthenticatedUser } from "@/server/auth";
import { logActivity } from "@/server/audit";

const builderQuestionGroupSchema = ContentQuestionGroupSchema.extend({
  imageFileId: z.string().nullable().optional(),
});

export const createTestPayloadSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("builder"),
    module: z.enum(["listening", "reading", "writing", "speaking", "full_mock"]),
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(1000).optional(),
    readingVariant: z.enum(["academic", "general_training"]).optional(),
    durationSeconds: z.number().int().min(60).max(14400),
    status: z.enum(["draft", "published"]).default("draft"),
    listeningParts: z
      .array(
        z.object({
          title: z.string().trim().min(1),
          instructions: z.string().optional(),
          audioFileId: z.string().min(1).nullable().optional(),
          audioDurationMs: z.number().int().nonnegative().nullable().optional(),
          questionGroups: z.array(builderQuestionGroupSchema).min(1),
        })
      )
      .optional(),
    readingPassages: z
      .array(
        z.object({
          title: z.string().trim().min(1),
          subtitle: z.string().nullable().optional(),
          intro: z.string().nullable().optional(),
          imageFileId: z.string().nullable().optional(),
          paragraphs: z
            .array(
              z.object({
                label: z.string().optional(),
                text: z.string().trim().min(1),
              })
            )
            .min(1),
          questionGroups: z.array(builderQuestionGroupSchema).min(1),
        })
      )
      .optional(),
    writingTasks: z
      .array(
        z.object({
          title: z.string().trim().min(1),
          instructions: z.string().optional(),
          recommendedMinutes: z.number().int().positive(),
          minWords: z.number().int().positive(),
          prompt: z.string().trim().min(1),
          imageFileId: z.string().nullable().optional(),
        })
      )
      .optional(),
    speakingParts: z
      .array(
        z.object({
          title: z.string().trim().min(1),
          instructions: z.string().optional(),
          prepSeconds: z.number().int().nonnegative().optional(),
          speakSeconds: z.number().int().positive().optional(),
          topics: z
            .array(
              z.object({
                title: z.string().trim().min(1),
                questions: z.array(z.string().trim().min(1)).min(1),
              })
            )
            .optional(),
          cueCard: z
            .object({
              topic: z.string().trim().min(1),
              bullets: z.array(z.string()),
              footer: z.string().optional(),
            })
            .optional(),
          questions: z.array(z.string().trim().min(1)).optional(),
        })
      )
      .optional(),
    fullMockComponents: z
      .array(
        z.object({
          componentTestId: z.string().min(1),
          breakSecondsAfter: z.number().int().min(0).max(1800).default(0),
        })
      )
      .optional(),
  }),
  z.object({
    mode: z.literal("json"),
    status: z.enum(["draft", "published"]).default("draft"),
    durationSeconds: z.number().int().min(60).max(14400).optional(),
    packageJson: z.unknown(),
  }),
]);

export type CreateTestPayload = z.infer<typeof createTestPayloadSchema>;

async function insertQuestionGroupsForSection(
  testId: string,
  sectionId: string,
  groups: Array<z.infer<typeof builderQuestionGroupSchema>>,
  linkedFileIds: Set<string>,
  dbInstance: DB
) {
  for (let gIdx = 0; gIdx < groups.length; gIdx++) {
    const g = groups[gIdx];
    const groupId = crypto.randomUUID();
    const imgId = g.imageFileId ?? null;
    if (imgId) linkedFileIds.add(imgId);

    await dbInstance.insert(questionGroups).values({
      id: groupId,
      sectionId,
      orderIndex: gIdx,
      type: g.type,
      instructions: g.instructions,
      layout: g.layout ?? "default",
      contentJson: JSON.stringify(g.content ?? {}),
      imageFileId: imgId,
    });

    if (g.options) {
      for (let oi = 0; oi < g.options.length; oi++) {
        await dbInstance.insert(questionOptions).values({
          id: crypto.randomUUID(),
          questionId: null,
          groupId,
          label: g.options[oi].label,
          text: g.options[oi].text,
          orderIndex: oi,
        });
      }
    }

    const matchMode =
      g.type === "mcq_multi"
        ? "multi_any_order"
        : g.type === "completion" || g.type === "short_answer"
          ? "text"
          : "option";

    for (const q of g.questions) {
      const qId = crypto.randomUUID();
      await dbInstance.insert(questions).values({
        id: qId,
        testId,
        sectionId,
        groupId,
        number: q.number,
        type: g.type,
        prompt: q.prompt,
        metadataJson: "{}",
      });

      if (q.options) {
        for (let oi = 0; oi < q.options.length; oi++) {
          await dbInstance.insert(questionOptions).values({
            id: crypto.randomUUID(),
            questionId: qId,
            groupId: null,
            label: q.options[oi].label,
            text: q.options[oi].text,
            orderIndex: oi,
          });
        }
      }

      const accepted =
        q.answerKey.accepted && q.answerKey.accepted.length > 0
          ? q.answerKey.accepted
          : expandAnswerKey(q.answerKey.original);

      await dbInstance.insert(answerKeys).values({
        id: crypto.randomUUID(),
        questionId: qId,
        originalKey: q.answerKey.original,
        acceptedJson: JSON.stringify(accepted),
        matchMode,
      });
    }
  }
}

export async function createTestFromPayload(
  actor: Pick<AuthenticatedUser, "id" | "role">,
  payload: CreateTestPayload,
  meta?: { ip?: string; userAgent?: string },
  dbInstance: DB = db
): Promise<
  | { ok: true; testId: string; status: string }
  | { ok: false; error: string; statusCode: number }
> {
  if (actor.role === "teacher") {
    const prof = await dbInstance
      .select({ canUploadTests: teacherProfiles.canUploadTests })
      .from(teacherProfiles)
      .where(eq(teacherProfiles.userId, actor.id))
      .get();
    if (prof && !prof.canUploadTests) {
      return {
        ok: false,
        error: "You do not have permission to upload new tests.",
        statusCode: 403,
      };
    }
  }

  const now = Date.now();
  const testId = crypto.randomUUID();
  const linkedFileIds = new Set<string>();

  if (payload.mode === "json") {
    const raw = payload.packageJson as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object" || typeof raw.module !== "string") {
      return {
        ok: false,
        error: "Invalid JSON package: missing module field.",
        statusCode: 400,
      };
    }

    const mod = raw.module;
    let title = "";
    let readingVariant: "academic" | "general_training" | null = null;
    let durationSeconds = payload.durationSeconds ?? 1800;

    if (mod === "listening") {
      const parsed = ListeningContentSchema.safeParse(raw);
      if (!parsed.success) {
        return {
          ok: false,
          error: `Listening JSON invalid: ${parsed.error.issues[0]?.message ?? "schema error"}`,
          statusCode: 400,
        };
      }
      title = parsed.data.title;
      durationSeconds = payload.durationSeconds ?? 1800;
      await dbInstance.insert(tests).values({
        id: testId,
        title,
        module: "listening",
        readingVariant: null,
        description: `${title} (${parsed.data.sourceRef})`,
        durationSeconds,
        status: payload.status,
        source: "custom",
        sourceRef: `custom-${testId}`,
        createdBy: actor.id,
        publishedAt: payload.status === "published" ? now : null,
        createdAt: now,
        updatedAt: now,
      });

      for (let i = 0; i < parsed.data.parts.length; i++) {
        const part = parsed.data.parts[i];
        const secId = crypto.randomUUID();
        await dbInstance.insert(testSections).values({
          id: secId,
          testId,
          orderIndex: i,
          kind: "listening_part",
          title: part.title,
          instructions: part.instructions ?? null,
          contentJson: JSON.stringify({ partNumber: part.partNumber }),
        });
        await insertQuestionGroupsForSection(
          testId,
          secId,
          part.questionGroups,
          linkedFileIds,
          dbInstance
        );
      }
    } else if (mod === "reading") {
      const parsed = ReadingContentSchema.safeParse(raw);
      if (!parsed.success) {
        return {
          ok: false,
          error: `Reading JSON invalid: ${parsed.error.issues[0]?.message ?? "schema error"}`,
          statusCode: 400,
        };
      }
      title = parsed.data.title;
      readingVariant = parsed.data.readingVariant;
      durationSeconds = payload.durationSeconds ?? 3600;
      await dbInstance.insert(tests).values({
        id: testId,
        title,
        module: "reading",
        readingVariant,
        description: `${title} (${parsed.data.sourceRef})`,
        durationSeconds,
        status: payload.status,
        source: "custom",
        sourceRef: `custom-${testId}`,
        createdBy: actor.id,
        publishedAt: payload.status === "published" ? now : null,
        createdAt: now,
        updatedAt: now,
      });

      for (let i = 0; i < parsed.data.passages.length; i++) {
        const pas = parsed.data.passages[i];
        const secId = crypto.randomUUID();
        await dbInstance.insert(testSections).values({
          id: secId,
          testId,
          orderIndex: i,
          kind: "reading_passage",
          title: `Passage ${pas.passageNumber}: ${pas.title}`,
          instructions: pas.intro ?? null,
          contentJson: JSON.stringify({ passageNumber: pas.passageNumber }),
        });
        await dbInstance.insert(readingPassages).values({
          id: crypto.randomUUID(),
          sectionId: secId,
          title: pas.title,
          subtitle: pas.subtitle ?? null,
          intro: pas.intro ?? null,
          paragraphsJson: JSON.stringify(pas.paragraphs),
          imageFileId: null,
        });
        await insertQuestionGroupsForSection(
          testId,
          secId,
          pas.questionGroups,
          linkedFileIds,
          dbInstance
        );
      }
    } else if (mod === "writing") {
      const parsed = WritingContentSchema.safeParse(raw);
      if (!parsed.success) {
        return {
          ok: false,
          error: `Writing JSON invalid: ${parsed.error.issues[0]?.message ?? "schema error"}`,
          statusCode: 400,
        };
      }
      title = parsed.data.title;
      durationSeconds = payload.durationSeconds ?? parsed.data.durationSeconds;
      await dbInstance.insert(tests).values({
        id: testId,
        title,
        module: "writing",
        readingVariant: null,
        description: `${title} (${parsed.data.tasks.length} tasks)`,
        durationSeconds,
        status: payload.status,
        source: "custom",
        sourceRef: `custom-${testId}`,
        createdBy: actor.id,
        publishedAt: payload.status === "published" ? now : null,
        createdAt: now,
        updatedAt: now,
      });

      for (let i = 0; i < parsed.data.tasks.length; i++) {
        const task = parsed.data.tasks[i];
        await dbInstance.insert(testSections).values({
          id: crypto.randomUUID(),
          testId,
          orderIndex: i,
          kind: "writing_task",
          title: task.title,
          instructions: task.instructions ?? null,
          recommendedMinutes: task.recommendedMinutes,
          minWords: task.minWords,
          contentJson: JSON.stringify({ prompt: task.prompt, imageFileId: null }),
        });
      }
    } else if (mod === "speaking") {
      const parsed = SpeakingContentSchema.safeParse(raw);
      if (!parsed.success) {
        return {
          ok: false,
          error: `Speaking JSON invalid: ${parsed.error.issues[0]?.message ?? "schema error"}`,
          statusCode: 400,
        };
      }
      title = parsed.data.title;
      durationSeconds = payload.durationSeconds ?? parsed.data.durationSeconds;
      await dbInstance.insert(tests).values({
        id: testId,
        title,
        module: "speaking",
        readingVariant: null,
        description: `${title} (${parsed.data.parts.length} parts)`,
        durationSeconds,
        status: payload.status,
        source: "custom",
        sourceRef: `custom-${testId}`,
        createdBy: actor.id,
        publishedAt: payload.status === "published" ? now : null,
        createdAt: now,
        updatedAt: now,
      });

      for (let i = 0; i < parsed.data.parts.length; i++) {
        const part = parsed.data.parts[i];
        await dbInstance.insert(testSections).values({
          id: crypto.randomUUID(),
          testId,
          orderIndex: i,
          kind: "speaking_part",
          title: part.title,
          instructions: part.instructions ?? null,
          prepSeconds: part.prepSeconds ?? null,
          speakSeconds: part.speakSeconds ?? null,
          contentJson: JSON.stringify({
            topics: part.topics,
            cueCard: part.cueCard,
            questions: part.questions,
          }),
        });
      }
    } else {
      return {
        ok: false,
        error: `Unsupported JSON package module: ${mod}`,
        statusCode: 400,
      };
    }

    await logActivity(
      {
        actorUserId: actor.id,
        actorRole: actor.role,
        action: "test.create_json",
        targetType: "test",
        targetId: testId,
        ip: meta?.ip,
        userAgent: meta?.userAgent,
        metadata: { title, module: mod, status: payload.status },
        now,
      },
      dbInstance
    );
    return { ok: true, testId, status: payload.status };
  }

  // Builder mode
  if (payload.module === "full_mock") {
    const comps = payload.fullMockComponents ?? [];
    if (comps.length !== 3 && comps.length !== 4) {
      return {
        ok: false,
        error:
          "Full Mock Test requires 3 components (Listening, Reading, Writing) or 4 components (Listening, Reading, Writing, Speaking).",
        statusCode: 400,
      };
    }
    const compTests = await dbInstance
      .select({
        id: tests.id,
        module: tests.module,
        status: tests.status,
        createdBy: tests.createdBy,
      })
      .from(tests)
      .where(
        inArray(
          tests.id,
          comps.map((c) => c.componentTestId)
        )
      );
    if (compTests.length !== comps.length) {
      return { ok: false, error: "Invalid component test selection.", statusCode: 400 };
    }
    // A component must be published, or belong to the person composing the mock.
    // Otherwise a teacher could embed (and expose) another teacher's draft.
    const unusable = compTests.filter(
      (c) => c.status !== "published" && c.createdBy !== actor.id
    );
    if (unusable.length > 0) {
      return {
        ok: false,
        error: "Only published tests (or your own drafts) can be used as full mock components.",
        statusCode: 403,
      };
    }
    const compMap = new Map(compTests.map((c) => [c.id, c]));
    const expectedModules =
      comps.length === 3
        ? ["listening", "reading", "writing"]
        : ["listening", "reading", "writing", "speaking"];
    const chosenModules = comps.map((c) => compMap.get(c.componentTestId)?.module);
    if (expectedModules.some((m, i) => chosenModules[i] !== m)) {
      return {
        ok: false,
        error:
          comps.length === 3
            ? "Components must be in order: Listening, Reading, Writing."
            : "Components must be in order: Listening, Reading, Writing, Speaking.",
        statusCode: 400,
      };
    }

    await dbInstance.insert(tests).values({
      id: testId,
      title: payload.title,
      module: "full_mock",
      readingVariant: payload.readingVariant ?? "academic",
      description:
        payload.description ||
        `Complete ${comps.length}-module IELTS Full Mock Test`,
      durationSeconds: payload.durationSeconds,
      status: payload.status,
      source: "custom",
      sourceRef: `custom-${testId}`,
      createdBy: actor.id,
      publishedAt: payload.status === "published" ? now : null,
      createdAt: now,
      updatedAt: now,
    });

    for (let i = 0; i < comps.length; i++) {
      await dbInstance.insert(fullMockComponents).values({
        id: crypto.randomUUID(),
        fullMockTestId: testId,
        componentTestId: comps[i].componentTestId,
        orderIndex: i,
        breakSecondsAfter: comps[i].breakSecondsAfter ?? 0,
      });
    }
  } else {
    // Verify unique question numbers across objective modules
    if (payload.module === "listening") {
      const parts = payload.listeningParts ?? [];
      if (parts.length === 0) {
        return { ok: false, error: "At least 1 Listening part is required.", statusCode: 400 };
      }
      await dbInstance.insert(tests).values({
        id: testId,
        title: payload.title,
        module: "listening",
        readingVariant: null,
        description: payload.description || `${parts.length}-part Listening Test`,
        durationSeconds: payload.durationSeconds,
        status: payload.status,
        source: "custom",
        sourceRef: `custom-${testId}`,
        createdBy: actor.id,
        publishedAt: payload.status === "published" ? now : null,
        createdAt: now,
        updatedAt: now,
      });
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        const secId = crypto.randomUUID();
        if (part.audioFileId) linkedFileIds.add(part.audioFileId);
        await dbInstance.insert(testSections).values({
          id: secId,
          testId,
          orderIndex: i,
          kind: "listening_part",
          title: part.title,
          instructions: part.instructions ?? null,
          audioFileId: part.audioFileId ?? null,
          audioDurationMs: part.audioDurationMs ?? null,
          contentJson: JSON.stringify({ partNumber: i + 1 }),
        });
        await insertQuestionGroupsForSection(
          testId,
          secId,
          part.questionGroups,
          linkedFileIds,
          dbInstance
        );
      }
    } else if (payload.module === "reading") {
      const passagesList = payload.readingPassages ?? [];
      if (passagesList.length === 0) {
        return { ok: false, error: "At least 1 Reading passage is required.", statusCode: 400 };
      }
      await dbInstance.insert(tests).values({
        id: testId,
        title: payload.title,
        module: "reading",
        readingVariant: payload.readingVariant ?? "academic",
        description: payload.description || `${passagesList.length}-passage Reading Test`,
        durationSeconds: payload.durationSeconds,
        status: payload.status,
        source: "custom",
        sourceRef: `custom-${testId}`,
        createdBy: actor.id,
        publishedAt: payload.status === "published" ? now : null,
        createdAt: now,
        updatedAt: now,
      });
      for (let i = 0; i < passagesList.length; i++) {
        const pas = passagesList[i];
        const secId = crypto.randomUUID();
        if (pas.imageFileId) linkedFileIds.add(pas.imageFileId);
        await dbInstance.insert(testSections).values({
          id: secId,
          testId,
          orderIndex: i,
          kind: "reading_passage",
          title: `Passage ${i + 1}: ${pas.title}`,
          instructions: pas.intro ?? null,
          contentJson: JSON.stringify({ passageNumber: i + 1 }),
        });
        await dbInstance.insert(readingPassages).values({
          id: crypto.randomUUID(),
          sectionId: secId,
          title: pas.title,
          subtitle: pas.subtitle ?? null,
          intro: pas.intro ?? null,
          paragraphsJson: JSON.stringify(pas.paragraphs),
          imageFileId: pas.imageFileId ?? null,
        });
        await insertQuestionGroupsForSection(
          testId,
          secId,
          pas.questionGroups,
          linkedFileIds,
          dbInstance
        );
      }
    } else if (payload.module === "writing") {
      const tasks = payload.writingTasks ?? [];
      if (tasks.length === 0) {
        return { ok: false, error: "At least 1 Writing task is required.", statusCode: 400 };
      }
      await dbInstance.insert(tests).values({
        id: testId,
        title: payload.title,
        module: "writing",
        readingVariant: null,
        description: payload.description || `${tasks.length}-task Writing Test`,
        durationSeconds: payload.durationSeconds,
        status: payload.status,
        source: "custom",
        sourceRef: `custom-${testId}`,
        createdBy: actor.id,
        publishedAt: payload.status === "published" ? now : null,
        createdAt: now,
        updatedAt: now,
      });
      for (let i = 0; i < tasks.length; i++) {
        const t = tasks[i];
        if (t.imageFileId) linkedFileIds.add(t.imageFileId);
        await dbInstance.insert(testSections).values({
          id: crypto.randomUUID(),
          testId,
          orderIndex: i,
          kind: "writing_task",
          title: t.title,
          instructions: t.instructions ?? null,
          recommendedMinutes: t.recommendedMinutes,
          minWords: t.minWords,
          contentJson: JSON.stringify({
            prompt: t.prompt,
            imageFileId: t.imageFileId ?? null,
          }),
        });
      }
    } else if (payload.module === "speaking") {
      const parts = payload.speakingParts ?? [];
      if (parts.length === 0) {
        return { ok: false, error: "At least 1 Speaking part is required.", statusCode: 400 };
      }
      await dbInstance.insert(tests).values({
        id: testId,
        title: payload.title,
        module: "speaking",
        readingVariant: null,
        description: payload.description || `${parts.length}-part Speaking Test`,
        durationSeconds: payload.durationSeconds,
        status: payload.status,
        source: "custom",
        sourceRef: `custom-${testId}`,
        createdBy: actor.id,
        publishedAt: payload.status === "published" ? now : null,
        createdAt: now,
        updatedAt: now,
      });
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        await dbInstance.insert(testSections).values({
          id: crypto.randomUUID(),
          testId,
          orderIndex: i,
          kind: "speaking_part",
          title: p.title,
          instructions: p.instructions ?? null,
          prepSeconds: p.prepSeconds ?? null,
          speakSeconds: p.speakSeconds ?? null,
          contentJson: JSON.stringify({
            topics: p.topics,
            cueCard: p.cueCard,
            questions: p.questions,
          }),
        });
      }
    }
  }

  if (linkedFileIds.size > 0) {
    // Only files owned by the actor may be attached; this prevents rebinding an
    // existing (possibly someone else's) asset to a new test.
    const ownedFiles = await dbInstance
      .select({ id: files.id })
      .from(files)
      .where(
        and(
          inArray(files.id, Array.from(linkedFileIds)),
          eq(files.ownerUserId, actor.id)
        )
      );
    if (ownedFiles.length !== linkedFileIds.size) {
      return {
        ok: false,
        error: "You can only attach files that you uploaded yourself.",
        statusCode: 403,
      };
    }
    await dbInstance
      .update(files)
      .set({ testId })
      .where(
        inArray(
          files.id,
          ownedFiles.map((f) => f.id)
        )
      );
  }

  await logActivity(
    {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "test.create",
      targetType: "test",
      targetId: testId,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
      metadata: { title: payload.title, module: payload.module, status: payload.status },
      now,
    },
    dbInstance
  );

  return { ok: true, testId, status: payload.status };
}
