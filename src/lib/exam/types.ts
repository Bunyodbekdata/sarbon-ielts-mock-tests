export interface ExamOption {
  id: string;
  label: string;
  text: string;
  orderIndex: number;
}

export interface ExamQuestion {
  id: string;
  sectionId: string;
  groupId: string;
  number: number;
  type: string;
  prompt: string;
  metadataJson: string;
  options: ExamOption[];
}

export interface ExamQuestionGroup {
  id: string;
  sectionId: string;
  orderIndex: number;
  type:
    | "mcq_single"
    | "mcq_multi"
    | "tfng"
    | "ynng"
    | "matching"
    | "matching_headings"
    | "completion"
    | "summary_word_bank"
    | "map_labelling"
    | "diagram_labelling"
    | "short_answer";
  instructions: string;
  layout: string | null;
  contentJson: string;
  imageFileId: string | null;
  options: ExamOption[];
  questions: ExamQuestion[];
}

export interface ExamPassage {
  id: string;
  sectionId: string;
  title: string;
  subtitle: string | null;
  intro: string | null;
  paragraphsJson: string;
  imageFileId: string | null;
}

export interface ExamSection {
  id: string;
  testId: string;
  orderIndex: number;
  kind: "listening_part" | "reading_passage" | "writing_task" | "speaking_part";
  title: string;
  instructions: string | null;
  audioFileId: string | null;
  audioDurationMs: number | null;
  recommendedMinutes: number | null;
  minWords: number | null;
  prepSeconds: number | null;
  speakSeconds: number | null;
  contentJson: string;
  passage: ExamPassage | null;
  questionGroups: ExamQuestionGroup[];
}

export interface HighlightSnippet {
  id: string;
  paragraphIndex: number;
  text: string;
}

export interface NoteItem {
  id: string;
  text: string;
  createdAt: number;
}

export interface ExamStateSingle {
  mode: "listening" | "reading" | "writing" | "speaking";
  serverNow: number;
  audioElapsedMs: number | null;
  practiceMode?: boolean;
  student: { id: string; fullName: string; loginId: string } | null;
  attempt: {
    id: string;
    testId: string;
    parentAttemptId: string | null;
    status: string;
    startedAt: number;
    expiresAt: number | null;
    submittedAt: number | null;
    audioStartedAt: number | null;
    rawScore: number | null;
    bandScore: number | null;
  };
  test: {
    id: string;
    title: string;
    module: "listening" | "reading" | "writing" | "speaking";
    readingVariant: string | null;
    description: string | null;
    durationSeconds: number;
    settingsJson: string;
  };
  sections: ExamSection[];
  answers: Array<{
    questionId: string;
    answer: unknown;
    flagged: boolean;
    clientSeq: number;
  }>;
  annotations: Array<{
    sectionId: string;
    highlights: HighlightSnippet[];
    notes: NoteItem[];
  }>;
  writingSubmissions: Array<{
    id: string;
    sectionId: string;
    taskNumber: number;
    responseText: string;
    wordCount: number;
  }>;
  speakingRecordings: Array<{
    sectionId: string;
    questionIndex: number;
    fileId: string;
    durationMs: number | null;
    uploadStatus: string;
  }>;
}

export interface ExamStateFullMock {
  mode: "full_mock";
  serverNow: number;
  student: { id: string; fullName: string; loginId: string } | null;
  attempt: {
    id: string;
    testId: string;
    status: string;
    currentComponentIndex: number | null;
    nextComponentDeadline: number | null;
    overallBand: number | null;
  };
  test: {
    id: string;
    title: string;
    module: "full_mock";
    durationSeconds: number;
  };
  components: Array<{
    orderIndex: number;
    breakSecondsAfter: number;
    test: {
      id: string;
      title: string;
      module: "listening" | "reading" | "writing" | "speaking" | "full_mock";
      durationSeconds: number;
    } | null;
    attempt: {
      id: string;
      status: string;
      startedAt: number;
      expiresAt: number | null;
      submittedAt: number | null;
      rawScore: number | null;
      bandScore: number | null;
    } | null;
    publishedBand: number | null;
  }>;
}

export type ExamStatePayload = ExamStateSingle | ExamStateFullMock;
