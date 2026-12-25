"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SaveStatus } from "@/components/exam/ExamShell";
import { emitStudyAction } from "@/lib/study-activity-bus";
import type { ExamStateSingle, HighlightSnippet, NoteItem } from "./types";

interface QueuedBatch {
  answers: Record<string, { answer: unknown; flagged: boolean; clientSeq: number }>;
  writingTasks: Record<number, { sectionId: string; responseText: string }>;
  annotations: Record<string, { highlights: HighlightSnippet[]; notes: NoteItem[] }>;
}

export function useExamAutosave(initialState: ExamStateSingle) {
  const attemptId = initialState.attempt.id;
  const storageKey = `sarbon_exam_queue_${attemptId}`;

  const [answers, setAnswers] = useState<Record<string, unknown>>(() => {
    const map: Record<string, unknown> = {};
    for (const a of initialState.answers) {
      map[a.questionId] = a.answer;
    }
    return map;
  });

  const [flagged, setFlagged] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const a of initialState.answers) {
      map[a.questionId] = a.flagged;
    }
    return map;
  });

  const [writingTexts, setWritingTexts] = useState<Record<number, string>>(() => {
    const map: Record<number, string> = {};
    for (const w of initialState.writingSubmissions) {
      map[w.taskNumber] = w.responseText;
    }
    return map;
  });

  const [annotations, setAnnotations] = useState<
    Record<string, { highlights: HighlightSnippet[]; notes: NoteItem[] }>
  >(() => {
    const map: Record<
      string,
      { highlights: HighlightSnippet[]; notes: NoteItem[] }
    > = {};
    for (const an of initialState.annotations) {
      map[an.sectionId] = { highlights: an.highlights, notes: an.notes };
    }
    return map;
  });

  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");

  const seqRef = useRef<number>(
    Math.max(0, ...initialState.answers.map((a) => a.clientSeq))
  );
  const queueRef = useRef<QueuedBatch>({
    answers: {},
    writingTasks: {},
    annotations: {},
  });
  const timerRef = useRef<number | null>(null);
  const flushingRef = useRef(false);
  const clientSessionIdRef = useRef<string>("");
  const lastWritingActionRef = useRef<number>(0);
  const scheduleFlushRef = useRef<(delayMs?: number) => void>(() => {});

  useEffect(() => {
    const key = "sarbon_client_session_id";
    let sid = window.sessionStorage.getItem(key);
    if (!sid) {
      sid = crypto.randomUUID();
      window.sessionStorage.setItem(key, sid);
    }
    clientSessionIdRef.current = sid;
  }, []);

  const persistQueueToStorage = useCallback(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(queueRef.current));
    } catch {}
  }, [storageKey]);

  const flushNow = useCallback(
    async (useKeepalive = false): Promise<boolean> => {
      const q = queueRef.current;
      const answersArr = Object.entries(q.answers).map(([questionId, v]) => ({
        questionId,
        answer: v.answer,
        flagged: v.flagged,
        clientSeq: v.clientSeq,
      }));
      const writingArr = Object.entries(q.writingTasks).map(
        ([taskNum, v]) => ({
          sectionId: v.sectionId,
          taskNumber: Number(taskNum),
          responseText: v.responseText,
        })
      );
      const annotArr = Object.entries(q.annotations).map(([sectionId, v]) => ({
        sectionId,
        highlights: v.highlights,
        notes: v.notes,
      }));

      if (
        answersArr.length === 0 &&
        writingArr.length === 0 &&
        annotArr.length === 0
      ) {
        setSaveStatus("saved");
        return true;
      }

      if (flushingRef.current && !useKeepalive) return false;
      flushingRef.current = true;
      setSaveStatus("saving");

      const snapshot: QueuedBatch = {
        answers: { ...q.answers },
        writingTasks: { ...q.writingTasks },
        annotations: { ...q.annotations },
      };

      try {
        const res = await fetch(`/api/exam/${attemptId}/answers`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: useKeepalive,
          body: JSON.stringify({
            clientSessionId: clientSessionIdRef.current,
            answers: answersArr,
            writingTasks: writingArr,
            annotations: annotArr,
          }),
        });

        if (!res.ok) {
          setSaveStatus("offline");
          flushingRef.current = false;
          return false;
        }

        // Remove only entries that haven't been superseded during the flight
        for (const [qid, sentVal] of Object.entries(snapshot.answers)) {
          if (queueRef.current.answers[qid]?.clientSeq === sentVal.clientSeq) {
            delete queueRef.current.answers[qid];
          }
        }
        for (const [tn, sentVal] of Object.entries(snapshot.writingTasks)) {
          const num = Number(tn);
          if (
            queueRef.current.writingTasks[num]?.responseText ===
            sentVal.responseText
          ) {
            delete queueRef.current.writingTasks[num];
          }
        }
        for (const [sid, sentVal] of Object.entries(snapshot.annotations)) {
          if (queueRef.current.annotations[sid] === sentVal) {
            delete queueRef.current.annotations[sid];
          }
        }

        persistQueueToStorage();
        const stillPending =
          Object.keys(queueRef.current.answers).length > 0 ||
          Object.keys(queueRef.current.writingTasks).length > 0 ||
          Object.keys(queueRef.current.annotations).length > 0;
        setSaveStatus(stillPending ? "saving" : "saved");
        flushingRef.current = false;
        if (stillPending && !useKeepalive) {
          scheduleFlushRef.current(200);
        }
        return true;
      } catch {
        setSaveStatus("offline");
        flushingRef.current = false;
        return false;
      }
    },
    [attemptId, persistQueueToStorage]
  );

  const scheduleFlush = useCallback(
    (delayMs = 800) => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        void flushNow(false);
      }, delayMs);
    },
    [flushNow]
  );

  useEffect(() => {
    scheduleFlushRef.current = scheduleFlush;
  }, [scheduleFlush]);

  // Recover any un-flushed local queue on mount & flush on online/pagehide
  useEffect(() => {
    try {
      const savedRaw = window.localStorage.getItem(storageKey);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as QueuedBatch;
        if (parsed.answers) {
          queueRef.current.answers = {
            ...parsed.answers,
            ...queueRef.current.answers,
          };
          setAnswers((prev) => {
            const next = { ...prev };
            for (const [qid, v] of Object.entries(parsed.answers)) {
              next[qid] = v.answer;
              seqRef.current = Math.max(seqRef.current, v.clientSeq);
            }
            return next;
          });
        }
        if (parsed.writingTasks) {
          queueRef.current.writingTasks = {
            ...parsed.writingTasks,
            ...queueRef.current.writingTasks,
          };
          setWritingTexts((prev) => {
            const next = { ...prev };
            for (const [tn, v] of Object.entries(parsed.writingTasks)) {
              next[Number(tn)] = v.responseText;
            }
            return next;
          });
        }
        void flushNow(false);
      }
    } catch {}

    const onOnline = () => void flushNow(false);
    const onPageHide = () => void flushNow(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pagehide", onPageHide);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [storageKey, flushNow]);

  const setQuestionAnswer = useCallback(
    (questionId: string, value: unknown) => {
      emitStudyAction(1);
      seqRef.current += 1;
      const nextSeq = seqRef.current;
      setAnswers((prev) => ({ ...prev, [questionId]: value }));
      const isFlagged = flagged[questionId] ?? false;
      queueRef.current.answers[questionId] = {
        answer: value,
        flagged: isFlagged,
        clientSeq: nextSeq,
      };
      setSaveStatus("saving");
      persistQueueToStorage();
      scheduleFlush(600);
    },
    [flagged, persistQueueToStorage, scheduleFlush]
  );

  const toggleQuestionFlag = useCallback(
    (questionId: string) => {
      emitStudyAction(1);
      seqRef.current += 1;
      const nextSeq = seqRef.current;
      const nextFlag = !(flagged[questionId] ?? false);
      setFlagged((prev) => ({ ...prev, [questionId]: nextFlag }));
      queueRef.current.answers[questionId] = {
        answer: answers[questionId] ?? null,
        flagged: nextFlag,
        clientSeq: nextSeq,
      };
      setSaveStatus("saving");
      persistQueueToStorage();
      scheduleFlush(600);
    },
    [answers, flagged, persistQueueToStorage, scheduleFlush]
  );

  const setWritingResponse = useCallback(
    (sectionId: string, taskNumber: number, responseText: string) => {
      const now = Date.now();
      if (now - lastWritingActionRef.current >= 4_000) {
        lastWritingActionRef.current = now;
        emitStudyAction(1);
      }
      setWritingTexts((prev) => ({ ...prev, [taskNumber]: responseText }));
      queueRef.current.writingTasks[taskNumber] = { sectionId, responseText };
      setSaveStatus("saving");
      persistQueueToStorage();
      scheduleFlush(3000);
    },
    [persistQueueToStorage, scheduleFlush]
  );

  const updateAnnotations = useCallback(
    (sectionId: string, highlights: HighlightSnippet[], notes: NoteItem[]) => {
      emitStudyAction(1);
      setAnnotations((prev) => ({
        ...prev,
        [sectionId]: { highlights, notes },
      }));
      queueRef.current.annotations[sectionId] = { highlights, notes };
      setSaveStatus("saving");
      persistQueueToStorage();
      scheduleFlush(800);
    },
    [persistQueueToStorage, scheduleFlush]
  );

  return {
    answers,
    flagged,
    writingTexts,
    annotations,
    saveStatus,
    setQuestionAnswer,
    toggleQuestionFlag,
    setWritingResponse,
    updateAnnotations,
    flushNow,
  };
}
