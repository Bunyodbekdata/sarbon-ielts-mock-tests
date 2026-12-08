import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { parseFile } from "music-metadata";
import { db } from "../src/server/db";
import {
  answerKeys,
  files,
  fullMockComponents,
  questionGroups,
  questionOptions,
  questions,
  readingPassages,
  testSections,
  tests,
} from "../src/server/db/schema";
import {
  ListeningContentSchema,
  ReadingContentSchema,
  SpeakingContentSchema,
  WritingContentSchema,
  type ContentQuestionGroupSchema,
} from "../src/lib/content/schema";
import { expandAnswerKey } from "../src/lib/scoring/normalize";
import { getStorage } from "../src/server/storage";
import type { z } from "zod";

async function uploadLocalAsset(
  absPath: string,
  storageKey: string,
  mime: string,
  kind: "test_audio" | "test_image",
  testId: string,
  now: number
): Promise<string> {
  const buf = fs.readFileSync(absPath);
  const storage = getStorage();
  const putRes = await storage.put(storageKey, buf, { contentType: mime });
  const fileId = crypto.randomUUID();
  await db.insert(files).values({
    id: fileId,
    storageKey,
    originalName: path.basename(absPath),
    mime,
    size: putRes.size,
    sha256: putRes.sha256,
    kind,
    ownerUserId: null,
    testId,
    createdAt: now,
  });
  return fileId;
}

async function importQuestionGroups(
  testId: string,
  sectionId: string,
  baseDir: string,
  groups: Array<z.infer<typeof ContentQuestionGroupSchema>>,
  now: number
) {
  for (let gIdx = 0; gIdx < groups.length; gIdx++) {
    const g = groups[gIdx];
    const groupId = crypto.randomUUID();
    let imageFileId: string | null = null;
    if (g.image) {
      const absImg = path.resolve(baseDir, g.image);
      if (fs.existsSync(absImg)) {
        imageFileId = await uploadLocalAsset(
          absImg,
          `test-assets/${testId}/${path.basename(absImg)}`,
          "image/png",
          "test_image",
          testId,
          now
        );
      }
    }

    await db.insert(questionGroups).values({
      id: groupId,
      sectionId,
      orderIndex: gIdx,
      type: g.type,
      instructions: g.instructions,
      layout: g.layout ?? "default",
      contentJson: JSON.stringify(g.content ?? {}),
      imageFileId,
    });

    if (g.options) {
      for (let oi = 0; oi < g.options.length; oi++) {
        await db.insert(questionOptions).values({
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
      await db.insert(questions).values({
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
          await db.insert(questionOptions).values({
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

      await db.insert(answerKeys).values({
        id: crypto.randomUUID(),
        questionId: qId,
        originalKey: q.answerKey.original,
        acceptedJson: JSON.stringify(accepted),
        matchMode,
      });
    }
  }
}

async function importListening(
  testDir: string,
  audioDir: string,
  now: number
): Promise<string> {
  const raw = JSON.parse(
    fs.readFileSync(path.join(testDir, "listening.json"), "utf8")
  );
  const data = ListeningContentSchema.parse(raw);

  const existing = await db
    .select()
    .from(tests)
    .where(eq(tests.sourceRef, data.sourceRef))
    .get();
  if (existing) return existing.id;

  const testId = crypto.randomUUID();
  const partDurationsMs: number[] = [];
  for (const part of data.parts) {
    const absAudio = path.join(audioDir, part.audioFile);
    const meta = await parseFile(absAudio);
    partDurationsMs.push(Math.round((meta.format.duration ?? 420) * 1000));
  }
  const totalSec =
    Math.ceil(partDurationsMs.reduce((a, b) => a + b, 0) / 1000) + 120;

  await db.insert(tests).values({
    id: testId,
    title: data.title,
    module: "listening",
    readingVariant: null,
    description: `${data.title} — 4 Parts, 40 Questions`,
    durationSeconds: totalSec,
    status: "published",
    source: data.source,
    sourceRef: data.sourceRef,
    publishedAt: now,
    createdAt: now,
    updatedAt: now,
  });

  for (let i = 0; i < data.parts.length; i++) {
    const part = data.parts[i];
    const absAudio = path.join(audioDir, part.audioFile);
    const audioFileId = await uploadLocalAsset(
      absAudio,
      `test-assets/${testId}/${part.audioFile}`,
      "audio/mpeg",
      "test_audio",
      testId,
      now
    );

    const sectionId = crypto.randomUUID();
    await db.insert(testSections).values({
      id: sectionId,
      testId,
      orderIndex: i,
      kind: "listening_part",
      title: part.title,
      instructions: part.instructions ?? null,
      audioFileId,
      audioDurationMs: partDurationsMs[i],
    });

    await importQuestionGroups(
      testId,
      sectionId,
      testDir,
      part.questionGroups,
      now
    );
  }

  return testId;
}

async function importReading(testDir: string, now: number): Promise<string> {
  const raw = JSON.parse(
    fs.readFileSync(path.join(testDir, "reading.json"), "utf8")
  );
  const data = ReadingContentSchema.parse(raw);

  const existing = await db
    .select()
    .from(tests)
    .where(eq(tests.sourceRef, data.sourceRef))
    .get();
  if (existing) return existing.id;

  const testId = crypto.randomUUID();
  await db.insert(tests).values({
    id: testId,
    title: data.title,
    module: "reading",
    readingVariant: data.readingVariant,
    description: `${data.title} — 3 Passages, 40 Questions`,
    durationSeconds: 3600,
    status: "published",
    source: data.source,
    sourceRef: data.sourceRef,
    publishedAt: now,
    createdAt: now,
    updatedAt: now,
  });

  for (let i = 0; i < data.passages.length; i++) {
    const p = data.passages[i];
    const sectionId = crypto.randomUUID();
    await db.insert(testSections).values({
      id: sectionId,
      testId,
      orderIndex: i,
      kind: "reading_passage",
      title: `Reading Passage ${p.passageNumber}`,
      instructions: p.intro ?? null,
    });

    let passageImgId: string | null = null;
    if (p.image) {
      const absImg = path.resolve(testDir, p.image);
      if (fs.existsSync(absImg)) {
        passageImgId = await uploadLocalAsset(
          absImg,
          `test-assets/${testId}/${path.basename(absImg)}`,
          "image/png",
          "test_image",
          testId,
          now
        );
      }
    }

    await db.insert(readingPassages).values({
      id: crypto.randomUUID(),
      sectionId,
      title: p.title,
      subtitle: p.subtitle ?? null,
      intro: p.intro ?? null,
      paragraphsJson: JSON.stringify(p.paragraphs),
      imageFileId: passageImgId,
    });

    await importQuestionGroups(testId, sectionId, testDir, p.questionGroups, now);
  }

  return testId;
}

async function importWriting(
  baseDir: string,
  jsonPath: string,
  now: number
): Promise<string> {
  const raw = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  const data = WritingContentSchema.parse(raw);

  const existing = await db
    .select()
    .from(tests)
    .where(eq(tests.sourceRef, data.sourceRef))
    .get();
  if (existing) return existing.id;

  const testId = crypto.randomUUID();
  await db.insert(tests).values({
    id: testId,
    title: data.title,
    module: "writing",
    readingVariant: null,
    description: `${data.title} — ${data.tasks.length} Writing Tasks`,
    durationSeconds: data.durationSeconds,
    status: "published",
    source: data.source,
    sourceRef: data.sourceRef,
    publishedAt: now,
    createdAt: now,
    updatedAt: now,
  });

  for (let i = 0; i < data.tasks.length; i++) {
    const task = data.tasks[i];
    let imageFileId: string | null = null;
    if (task.image) {
      const absImg = path.resolve(baseDir, task.image);
      if (fs.existsSync(absImg)) {
        imageFileId = await uploadLocalAsset(
          absImg,
          `test-assets/${testId}/${path.basename(absImg)}`,
          "image/png",
          "test_image",
          testId,
          now
        );
      }
    }
    await db.insert(testSections).values({
      id: crypto.randomUUID(),
      testId,
      orderIndex: i,
      kind: "writing_task",
      title: task.title,
      instructions: task.instructions ?? null,
      recommendedMinutes: task.recommendedMinutes,
      minWords: task.minWords,
      contentJson: JSON.stringify({
        prompt: task.prompt,
        imageFileId,
      }),
    });
  }

  return testId;
}

async function importSpeaking(jsonPath: string, now: number): Promise<string> {
  const raw = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  const data = SpeakingContentSchema.parse(raw);

  const existing = await db
    .select()
    .from(tests)
    .where(eq(tests.sourceRef, data.sourceRef))
    .get();
  if (existing) return existing.id;

  const testId = crypto.randomUUID();
  await db.insert(tests).values({
    id: testId,
    title: data.title,
    module: "speaking",
    readingVariant: null,
    description: `${data.title} — Speaking Parts 1–3`,
    durationSeconds: data.durationSeconds,
    status: "published",
    source: data.source,
    sourceRef: data.sourceRef,
    publishedAt: now,
    createdAt: now,
    updatedAt: now,
  });

  for (let i = 0; i < data.parts.length; i++) {
    const part = data.parts[i];
    await db.insert(testSections).values({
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

  return testId;
}

async function main() {
  const root = process.cwd();
  const now = Date.now();
  const audioDir = path.join(root, "content-src", "cambridge-19", "audio");

  let importedTests = 0;
  for (let n = 1; n <= 4; n++) {
    const testDir = path.join(root, "content", "cambridge-19", `test-${n}`);
    if (!fs.existsSync(testDir)) continue;

    const lId = await importListening(testDir, audioDir, now);
    const rId = await importReading(testDir, now);
    const wId = await importWriting(testDir, path.join(testDir, "writing.json"), now);
    const sId = await importSpeaking(path.join(testDir, "speaking.json"), now);
    importedTests += 4;

    const fmRef = `cambridge-19-t${n}-full-mock`;
    const existingFm = await db
      .select()
      .from(tests)
      .where(eq(tests.sourceRef, fmRef))
      .get();
    if (!existingFm) {
      const fmId = crypto.randomUUID();
      await db.insert(tests).values({
        id: fmId,
        title: `Cambridge IELTS 19 — Test ${n} Full Mock`,
        module: "full_mock",
        readingVariant: "academic",
        description: `Complete 4-module Cambridge IELTS 19 Test ${n} (Listening, Reading, Writing, Speaking).`,
        durationSeconds: 9600,
        status: "published",
        source: "cambridge_19",
        sourceRef: fmRef,
        publishedAt: now,
        createdAt: now,
        updatedAt: now,
      });

      const compIds = [lId, rId, wId, sId];
      for (let ci = 0; ci < compIds.length; ci++) {
        await db.insert(fullMockComponents).values({
          id: crypto.randomUUID(),
          fullMockTestId: fmId,
          componentTestId: compIds[ci],
          orderIndex: ci,
          breakSecondsAfter: 0,
        });
      }
      importedTests += 1;
    }
  }

  // Import Sarbon PDF materials
  const sarbonDir = path.join(root, "content", "sarbon");
  if (fs.existsSync(sarbonDir)) {
    for (const fn of fs.readdirSync(sarbonDir).filter((f) => f.endsWith(".json")).sort()) {
      const fp = path.join(sarbonDir, fn);
      const raw = JSON.parse(fs.readFileSync(fp, "utf8"));
      if (raw.module === "writing") {
        await importWriting(sarbonDir, fp, now);
        importedTests++;
      } else if (raw.module === "speaking") {
        await importSpeaking(fp, now);
        importedTests++;
      }
    }
  }

  console.log(`Cambridge 19 & Sarbon import completed (${importedTests} test entries processed idempotently).`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Import failed:", err);
  process.exit(1);
});
