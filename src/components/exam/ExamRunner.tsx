"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ListeningExam } from "./ListeningExam";
import { ReadingExam } from "./ReadingExam";
import { WritingExam } from "./WritingExam";
import { SpeakingExam } from "./SpeakingExam";
import { FullMockHub } from "./FullMockHub";
import type { ExamStatePayload } from "@/lib/exam/types";

export function ExamRunner({ initialState }: { initialState: ExamStatePayload }) {
  const router = useRouter();

  const handleSubmitted = () => {
    if (
      initialState.mode !== "full_mock" &&
      initialState.attempt.parentAttemptId
    ) {
      router.push(`/student/exam/${initialState.attempt.parentAttemptId}`);
    } else {
      router.push(`/student/results/${initialState.attempt.id}`);
    }
    router.refresh();
  };

  if (initialState.mode === "full_mock") {
    return <FullMockHub state={initialState} />;
  }
  if (initialState.mode === "listening") {
    return (
      <ListeningExam initialState={initialState} onSubmitted={handleSubmitted} />
    );
  }
  if (initialState.mode === "reading") {
    return (
      <ReadingExam initialState={initialState} onSubmitted={handleSubmitted} />
    );
  }
  if (initialState.mode === "writing") {
    return (
      <WritingExam initialState={initialState} onSubmitted={handleSubmitted} />
    );
  }
  return (
    <SpeakingExam initialState={initialState} onSubmitted={handleSubmitted} />
  );
}
