import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db, type DB } from "@/server/db";
import { autoLocateInTexts } from "./listening-review";
import {
  answerKeys,
  examAttempts,
  questionGroups,
  questionOptions,
  questions,
  readingPassages,
  studentAnswers,
  testSections,
  tests,
} from "@/server/db/schema";

export interface QuestionExplanationMeta {
  paragraphIndex: number | null;
  evidenceQuote: string | null;
  uz: string | null;
  en: string | null;
}

export interface ReadingReviewQuestion {
  id: string;
  number: number;
  sectionId: string;
  type: string;
  prompt: string;
  groupInstructions: string;
  options: Array<{ label: string; text: string }>;
  studentAnswerDisplay: string;
  correctAnswerDisplay: string;
  isCorrect: boolean;
  explanation: QuestionExplanationMeta | null;
}

export interface ReadingReviewSection {
  id: string;
  orderIndex: number;
  title: string;
  passageTitle: string;
  passageSubtitle: string | null;
  passageIntro: string | null;
  paragraphs: Array<{ label?: string; text: string }>;
  questions: ReadingReviewQuestion[];
  correctCount: number;
  totalCount: number;
}

export interface ReadingReviewData {
  attemptId: string;
  testId: string;
  testTitle: string;
  rawScore: number;
  totalQuestions: number;
  bandScore: number | null;
  hasExplanations: boolean;
  sections: ReadingReviewSection[];
}

function parseAnswerDisplay(
  rawJson: string | null | undefined,
  options: Array<{ label: string; text: string }>
): string {
  if (!rawJson) return "";
  try {
    const parsed = JSON.parse(rawJson);
    if (parsed === null || parsed === undefined) return "";
    if (Array.isArray(parsed)) {
      return parsed
        .map((v) => String(v).trim())
        .filter(Boolean)
        .join(", ");
    }
    const str = String(parsed).trim();
    if (!str) return "";
    const opt = options.find(
      (o) => o.label.toLowerCase() === str.toLowerCase()
    );
    return opt && opt.text && opt.text.toLowerCase() !== opt.label.toLowerCase()
      ? `${opt.label} — ${opt.text}`
      : str;
  } catch {
    return "";
  }
}

function parseExplanation(metadataJson: string | null | undefined): QuestionExplanationMeta | null {
  if (!metadataJson) return null;
  try {
    const meta = JSON.parse(metadataJson) as {
      explanation?: {
        paragraphIndex?: number;
        evidenceQuote?: string;
        uz?: string;
        en?: string;
      };
    };
    const exp = meta?.explanation;
    if (!exp) return null;
    if (!exp.uz && !exp.en && !exp.evidenceQuote) return null;
    return {
      paragraphIndex:
        typeof exp.paragraphIndex === "number" ? exp.paragraphIndex : null,
      evidenceQuote: exp.evidenceQuote?.trim() || null,
      uz: exp.uz?.trim() || null,
      en: exp.en?.trim() || null,
    };
  } catch {
    return null;
  }
}

export async function getReadingAttemptReview(
  attemptId: string,
  studentId: string,
  dbInstance: DB = db
): Promise<ReadingReviewData | null> {
  const att = await dbInstance
    .select()
    .from(examAttempts)
    .where(
      and(eq(examAttempts.id, attemptId), eq(examAttempts.studentId, studentId))
    )
    .get();

  if (!att || att.status === "in_progress") return null;

  const test = await dbInstance
    .select({ id: tests.id, title: tests.title, module: tests.module })
    .from(tests)
    .where(eq(tests.id, att.testId))
    .get();
  if (!test) return null;

  let targetAttempt = att;
  let targetTest = test;

  // If this is a Full Mock parent attempt, locate its submitted Reading child attempt
  if (test.module === "full_mock") {
    const children = await dbInstance
      .select({
        attempt: examAttempts,
        testId: tests.id,
        testTitle: tests.title,
        module: tests.module,
      })
      .from(examAttempts)
      .innerJoin(tests, eq(examAttempts.testId, tests.id))
      .where(eq(examAttempts.parentAttemptId, att.id));

    const readingChild = children.find(
      (c) => c.module === "reading" && c.attempt.status !== "in_progress"
    );
    if (!readingChild) return null;
    targetAttempt = readingChild.attempt;
    targetTest = {
      id: readingChild.testId,
      title: readingChild.testTitle,
      module: readingChild.module,
    };
  } else if (test.module !== "reading") {
    return null;
  }

  const sections = await dbInstance
    .select()
    .from(testSections)
    .where(eq(testSections.testId, targetTest.id))
    .orderBy(asc(testSections.orderIndex));

  if (sections.length === 0) return null;
  const sectionIds = sections.map((s) => s.id);

  const [passageRows, groupRows, questionRows, answerRows] = await Promise.all([
    dbInstance
      .select()
      .from(readingPassages)
      .where(inArray(readingPassages.sectionId, sectionIds)),
    dbInstance
      .select()
      .from(questionGroups)
      .where(inArray(questionGroups.sectionId, sectionIds))
      .orderBy(asc(questionGroups.orderIndex)),
    dbInstance
      .select()
      .from(questions)
      .where(eq(questions.testId, targetTest.id))
      .orderBy(asc(questions.number)),
    dbInstance
      .select()
      .from(studentAnswers)
      .where(eq(studentAnswers.attemptId, targetAttempt.id)),
  ]);

  const qIds = questionRows.map((q) => q.id);
  const gIds = groupRows.map((g) => g.id);

  const [keyRows, qOptRows, gOptRows] = await Promise.all([
    qIds.length > 0
      ? dbInstance
          .select()
          .from(answerKeys)
          .where(inArray(answerKeys.questionId, qIds))
      : Promise.resolve([]),
    qIds.length > 0
      ? dbInstance
          .select()
          .from(questionOptions)
          .where(inArray(questionOptions.questionId, qIds))
          .orderBy(asc(questionOptions.orderIndex))
      : Promise.resolve([]),
    gIds.length > 0
      ? dbInstance
          .select()
          .from(questionOptions)
          .where(inArray(questionOptions.groupId, gIds))
          .orderBy(asc(questionOptions.orderIndex))
      : Promise.resolve([]),
  ]);

  const passageBySection = new Map(passageRows.map((p) => [p.sectionId, p]));
  const groupById = new Map(groupRows.map((g) => [g.id, g]));
  const keyByQ = new Map(keyRows.map((k) => [k.questionId, k]));
  const ansByQ = new Map(answerRows.map((a) => [a.questionId, a]));

  const optsByQ = new Map<string, Array<{ label: string; text: string }>>();
  for (const o of qOptRows) {
    if (!o.questionId) continue;
    const arr = optsByQ.get(o.questionId) ?? [];
    arr.push({ label: o.label, text: o.text });
    optsByQ.set(o.questionId, arr);
  }
  const optsByG = new Map<string, Array<{ label: string; text: string }>>();
  for (const o of gOptRows) {
    if (!o.groupId) continue;
    const arr = optsByG.get(o.groupId) ?? [];
    arr.push({ label: o.label, text: o.text });
    optsByG.set(o.groupId, arr);
  }

  let totalCorrect = 0;
  let hasExplanations = false;

  const reviewSections: ReadingReviewSection[] = sections.map((sec) => {
    const passage = passageBySection.get(sec.id);
    let paragraphs: Array<{ label?: string; text: string }> = [];
    if (passage?.paragraphsJson) {
      try {
        paragraphs = JSON.parse(passage.paragraphsJson);
      } catch {}
    }

    const paragraphTexts = paragraphs.map((p) => p.text);
    const rawSecQs = questionRows.filter((q) => q.sectionId === sec.id);

    const secQs = rawSecQs.map((q, qIdx) => {
        const grp = groupById.get(q.groupId);
        const options = optsByQ.get(q.id) ?? optsByG.get(q.groupId) ?? [];
        const key = keyByQ.get(q.id);
        const ans = ansByQ.get(q.id);
        const isCorrect = ans?.isCorrect === true;
        if (isCorrect) totalCorrect += 1;

        let explanation = parseExplanation(q.metadataJson);
        if (explanation) hasExplanations = true;

        const keyRaw = key?.originalKey ?? "";
        let accepted: string[] = [];
        try {
          accepted = JSON.parse(key?.acceptedJson || "[]");
        } catch {}
        if (keyRaw && !accepted.includes(keyRaw)) accepted.unshift(keyRaw);

        const keyOpt = options.find(
          (o) => o.label.toLowerCase() === keyRaw.trim().toLowerCase()
        );
        const correctAnswerDisplay =
          keyOpt &&
          keyOpt.text &&
          keyOpt.text.toLowerCase() !== keyOpt.label.toLowerCase()
            ? `${keyOpt.label} — ${keyOpt.text}`
            : keyRaw;

        // Auto-locate evidence in passage for Reading tests without manual explanations yet
        if (paragraphTexts.length > 0 && (!explanation || !explanation.evidenceQuote)) {
          // If this is a Paragraph-matching / Heading-matching question referencing a letter A..H, target that paragraph!
          const labeledMatch =
            /^(?:Paragraph\s+)?([A-H])$/i.exec(q.prompt.trim()) ||
            /^[A-H]$/i.exec(keyRaw.trim());
          if (labeledMatch) {
            const targetLbl = labeledMatch[1].toUpperCase();
            const pIdx = paragraphs.findIndex(
              (p) => p.label?.toUpperCase() === targetLbl
            );
            if (pIdx !== -1) {
              const firstSentence =
                paragraphs[pIdx].text.split(/(?<=[.!?])\s+/)[0] ??
                paragraphs[pIdx].text.slice(0, 140);
              explanation = {
                paragraphIndex: pIdx,
                evidenceQuote: firstSentence.slice(0, 160).trim(),
                uz: explanation?.uz ?? null,
                en: explanation?.en ?? null,
              };
            }
          }
          if (!explanation || !explanation.evidenceQuote) {
            const relPos = rawSecQs.length > 1 ? qIdx / (rawSecQs.length - 1) : 0.5;
            const located = autoLocateInTexts(
              paragraphTexts,
              accepted,
              q.prompt,
              keyOpt?.text ?? null,
              relPos
            );
            if (located) {
              explanation = {
                paragraphIndex: located.paragraphIndex,
                evidenceQuote: located.evidenceQuote,
                uz: explanation?.uz ?? null,
                en: explanation?.en ?? null,
              };
            }
          }
        }

        return {
          id: q.id,
          number: q.number,
          sectionId: q.sectionId,
          type: q.type,
          prompt: q.prompt,
          groupInstructions: grp?.instructions ?? "",
          options,
          studentAnswerDisplay: parseAnswerDisplay(ans?.answerJson, options),
          correctAnswerDisplay,
          isCorrect,
          explanation,
        };
      });

    return {
      id: sec.id,
      orderIndex: sec.orderIndex,
      title: sec.title,
      passageTitle: passage?.title ?? sec.title,
      passageSubtitle: passage?.subtitle ?? null,
      passageIntro: passage?.intro ?? null,
      paragraphs,
      questions: secQs,
      correctCount: secQs.filter((q) => q.isCorrect).length,
      totalCount: secQs.length,
    };
  });

  return {
    attemptId: targetAttempt.id,
    testId: targetTest.id,
    testTitle: targetTest.title,
    rawScore: targetAttempt.rawScore ?? totalCorrect,
    totalQuestions: questionRows.length,
    bandScore: targetAttempt.bandScore,
    hasExplanations,
    sections: reviewSections,
  };
}
