import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db, type DB } from "@/server/db";
import {
  answerKeys,
  examAttempts,
  questionGroups,
  questionOptions,
  questions,
  studentAnswers,
  testSections,
  tests,
} from "@/server/db/schema";
import type { QuestionExplanationMeta } from "./reading-review";

export interface TranscriptLine {
  speaker?: string;
  text: string;
}

export interface ListeningReviewQuestion {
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

export interface ListeningReviewPart {
  id: string;
  orderIndex: number;
  title: string;
  hasAudio: boolean;
  audioDurationMs: number | null;
  transcript: TranscriptLine[];
  questions: ListeningReviewQuestion[];
  correctCount: number;
  totalCount: number;
}

export interface ListeningReviewData {
  attemptId: string;
  testId: string;
  testTitle: string;
  rawScore: number;
  totalQuestions: number;
  bandScore: number | null;
  hasTranscript: boolean;
  hasExplanations: boolean;
  isCombinedAudio: boolean;
  combinedAudioSectionId: string | null;
  parts: ListeningReviewPart[];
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

function parseTranscript(contentJson: string | null | undefined): TranscriptLine[] {
  if (!contentJson) return [];
  try {
    const parsed = JSON.parse(contentJson) as {
      transcript?: Array<{ speaker?: string; text?: string } | string>;
    };
    if (!Array.isArray(parsed.transcript)) return [];
    const out: TranscriptLine[] = [];
    for (const item of parsed.transcript) {
      if (typeof item === "string") {
        const clean = item.trim();
        if (clean) out.push({ text: clean });
      } else if (item && typeof item.text === "string" && item.text.trim()) {
        out.push({
          speaker: item.speaker?.trim() || undefined,
          text: item.text.trim(),
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

function parseExplanation(
  metadataJson: string | null | undefined
): QuestionExplanationMeta | null {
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
    if (!exp.uz && !exp.en && !exp.evidenceQuote && exp.paragraphIndex === undefined) {
      return null;
    }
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

const STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "have", "were", "been",
  "will", "would", "could", "should", "about", "which", "their", "there", "they",
  "into", "more", "most", "some", "than", "then", "them", "when", "what", "where",
  "does", "doing", "done", "each", "other", "only", "also", "very", "just", "like",
  "make", "made", "used", "using", "many", "much", "such", "your", "ours", "both",
]);

function extractKeywords(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s'-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))
    )
  );
}

/**
 * Fallback locator: when a question does not have a hand-written evidenceQuote,
 * locate the most likely transcript line in the part (guided by relative question position).
 */
export function autoLocateInTexts(
  texts: string[],
  acceptedAnswers: string[],
  prompt: string,
  correctOptionText: string | null,
  relativePos: number
): { paragraphIndex: number; evidenceQuote: string } | null {
  if (texts.length === 0) return null;

  // 1. Exact phrase match for completion / short-answer keys (length >= 3, not single option letter)
  const answerPhrases = acceptedAnswers
    .map((a) => a.trim())
    .filter((a) => a.length >= 2 && !/^[a-z]$/i.test(a) && !/^(true|false|yes|no|not given)$/i.test(a));

  if (answerPhrases.length > 0) {
    const promptWords = extractKeywords(prompt);
    let bestIdx = -1;
    let bestScore = -1;
    let bestQuote = "";

    for (let i = 0; i < texts.length; i++) {
      const lower = texts[i].toLowerCase();
      for (const phrase of answerPhrases) {
        const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
        const m = re.exec(lower);
        if (!m) continue;
        // Prefer lines that also share words with the prompt and match expected relative position
        const overlap = promptWords.filter((w) => lower.includes(w)).length;
        const pos = texts.length > 1 ? i / (texts.length - 1) : 0.5;
        const posBonus = 1 - Math.abs(pos - relativePos);
        const score = 10 + overlap * 3 + posBonus * 2;
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
          // Highlight the matched phrase verbatim from original text
          const start = m.index + (m[1]?.length ?? 0);
          bestQuote = texts[i].slice(start, start + phrase.length);
        }
      }
    }
    if (bestIdx !== -1 && bestQuote) {
      return { paragraphIndex: bestIdx, evidenceQuote: bestQuote };
    }
  }

  // 2. Keyword overlap fallback (using prompt + correct option text)
  const keywords = extractKeywords(`${prompt} ${correctOptionText ?? ""}`);
  if (keywords.length === 0) return null;

  let bestIdx = -1;
  let bestScore = 0;
  let bestMatchedKw = "";

  for (let i = 0; i < texts.length; i++) {
    const lower = texts[i].toLowerCase();
    const hits = keywords.filter((w) => lower.includes(w));
    if (hits.length === 0) continue;
    const pos = texts.length > 1 ? i / (texts.length - 1) : 0.5;
    const posBonus = 1 - Math.abs(pos - relativePos);
    const score = hits.length * 2 + posBonus;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
      bestMatchedKw = hits[0];
    }
  }

  if (bestIdx !== -1 && bestMatchedKw) {
    // Grab the sentence containing the matched keyword
    const sentences = texts[bestIdx].split(/(?<=[.!?])\s+/);
    const hitSentence =
      sentences.find((s) => s.toLowerCase().includes(bestMatchedKw)) ??
      texts[bestIdx];
    const cleanQuote =
      hitSentence.length > 180 ? hitSentence.slice(0, 180).trim() : hitSentence.trim();
    return { paragraphIndex: bestIdx, evidenceQuote: cleanQuote };
  }

  return null;
}

export async function getListeningAttemptReview(
  attemptId: string,
  studentId: string,
  dbInstance: DB = db
): Promise<ListeningReviewData | null> {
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

    const listeningChild = children.find(
      (c) => c.module === "listening" && c.attempt.status !== "in_progress"
    );
    if (!listeningChild) return null;
    targetAttempt = listeningChild.attempt;
    targetTest = {
      id: listeningChild.testId,
      title: listeningChild.testTitle,
      module: listeningChild.module,
    };
  } else if (test.module !== "listening") {
    return null;
  }

  const sections = await dbInstance
    .select()
    .from(testSections)
    .where(eq(testSections.testId, targetTest.id))
    .orderBy(asc(testSections.orderIndex));

  if (sections.length === 0) return null;
  const sectionIds = sections.map((s) => s.id);

  const [groupRows, questionRows, answerRows] = await Promise.all([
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
  let hasTranscript = false;
  let hasExplanations = false;

  const audioSections = sections.filter((s) => Boolean(s.audioFileId));
  const isCombinedAudio = audioSections.length === 1;
  const combinedAudioSectionId = isCombinedAudio ? audioSections[0].id : null;

  const reviewParts: ListeningReviewPart[] = sections.map((sec) => {
    const transcript = parseTranscript(sec.contentJson);
    if (transcript.length > 0) hasTranscript = true;
    const transcriptTexts = transcript.map((t) => t.text);

    const rawPartQs = questionRows.filter((q) => q.sectionId === sec.id);

    const partQs: ListeningReviewQuestion[] = rawPartQs.map((q, qIdx) => {
      const grp = groupById.get(q.groupId);
      const options = optsByQ.get(q.id) ?? optsByG.get(q.groupId) ?? [];
      const key = keyByQ.get(q.id);
      const ans = ansByQ.get(q.id);
      const isCorrect = ans?.isCorrect === true;
      if (isCorrect) totalCorrect += 1;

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

      let explanation = parseExplanation(q.metadataJson);
      if (explanation) hasExplanations = true;

      // Auto-locate in transcript if transcript exists and no manual evidenceQuote is stored
      if (transcriptTexts.length > 0 && (!explanation || !explanation.evidenceQuote)) {
        const relPos = rawPartQs.length > 1 ? qIdx / (rawPartQs.length - 1) : 0.5;
        const located = autoLocateInTexts(
          transcriptTexts,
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
      hasAudio: Boolean(sec.audioFileId),
      audioDurationMs: sec.audioDurationMs,
      transcript,
      questions: partQs,
      correctCount: partQs.filter((q) => q.isCorrect).length,
      totalCount: partQs.length,
    };
  });

  return {
    attemptId: targetAttempt.id,
    testId: targetTest.id,
    testTitle: targetTest.title,
    rawScore: targetAttempt.rawScore ?? totalCorrect,
    totalQuestions: questionRows.length,
    bandScore: targetAttempt.bandScore,
    hasTranscript,
    hasExplanations,
    isCombinedAudio,
    combinedAudioSectionId,
    parts: reviewParts,
  };
}
