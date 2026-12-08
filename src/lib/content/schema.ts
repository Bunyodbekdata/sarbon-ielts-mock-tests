import { z } from "zod";

export const QuestionGroupTypeEnum = z.enum([
  "mcq_single",
  "mcq_multi",
  "tfng",
  "ynng",
  "matching",
  "matching_headings",
  "completion",
  "summary_word_bank",
  "map_labelling",
  "diagram_labelling",
  "short_answer",
]);

export const ContentOptionSchema = z.object({
  label: z.string().min(1),
  text: z.string(),
});

export const ContentQuestionSchema = z.object({
  number: z.number().int().positive(),
  prompt: z.string(),
  options: z.array(ContentOptionSchema).optional(),
  answerKey: z.object({
    original: z.string().min(1),
    accepted: z.array(z.string()).optional(),
  }),
});

export const ContentQuestionGroupSchema = z.object({
  type: QuestionGroupTypeEnum,
  instructions: z.string().min(1),
  layout: z.string().optional(),
  image: z.string().nullable().optional(),
  content: z
    .object({
      title: z.string().optional(),
      lines: z.array(z.string()).optional(),
      tableHeaders: z.array(z.string()).optional(),
      tableRows: z.array(z.array(z.string())).optional(),
    })
    .optional(),
  options: z.array(ContentOptionSchema).optional(),
  questions: z.array(ContentQuestionSchema).min(1),
});

export const ListeningContentSchema = z.object({
  source: z.string(),
  sourceRef: z.string(),
  title: z.string(),
  module: z.literal("listening"),
  issues: z.array(z.string()).default([]),
  parts: z
    .array(
      z.object({
        partNumber: z.number().int().min(1).max(4),
        title: z.string(),
        audioFile: z.string(),
        instructions: z.string().optional(),
        questionGroups: z.array(ContentQuestionGroupSchema).min(1),
      })
    )
    .length(4),
});

export const ReadingContentSchema = z.object({
  source: z.string(),
  sourceRef: z.string(),
  title: z.string(),
  module: z.literal("reading"),
  readingVariant: z.enum(["academic", "general_training"]).default("academic"),
  issues: z.array(z.string()).default([]),
  passages: z
    .array(
      z.object({
        passageNumber: z.number().int().min(1).max(3),
        title: z.string(),
        subtitle: z.string().nullable().optional(),
        intro: z.string().nullable().optional(),
        image: z.string().nullable().optional(),
        paragraphs: z
          .array(
            z.object({
              label: z.string().optional(),
              text: z.string().min(1),
            })
          )
          .min(1),
        questionGroups: z.array(ContentQuestionGroupSchema).min(1),
      })
    )
    .length(3),
});

export const WritingContentSchema = z.object({
  source: z.string(),
  sourceRef: z.string(),
  title: z.string(),
  module: z.literal("writing"),
  durationSeconds: z.number().int().positive().default(3600),
  issues: z.array(z.string()).default([]),
  tasks: z
    .array(
      z.object({
        taskNumber: z.number().int().min(1).max(2),
        title: z.string(),
        recommendedMinutes: z.number().int().positive(),
        minWords: z.number().int().positive(),
        instructions: z.string().optional(),
        prompt: z.string().min(1),
        image: z.string().nullable().optional(),
      })
    )
    .min(1)
    .max(2),
});

export const SpeakingContentSchema = z.object({
  source: z.string(),
  sourceRef: z.string(),
  title: z.string(),
  module: z.literal("speaking"),
  durationSeconds: z.number().int().positive().default(900),
  issues: z.array(z.string()).default([]),
  parts: z
    .array(
      z.object({
        partNumber: z.number().int().min(1).max(3),
        title: z.string(),
        instructions: z.string().optional(),
        prepSeconds: z.number().int().nonnegative().optional(),
        speakSeconds: z.number().int().positive().optional(),
        topics: z
          .array(
            z.object({
              title: z.string(),
              questions: z.array(z.string()).min(1),
            })
          )
          .optional(),
        cueCard: z
          .object({
            topic: z.string(),
            bullets: z.array(z.string()),
            footer: z.string().optional(),
          })
          .optional(),
        questions: z.array(z.string()).optional(),
      })
    )
    .min(1)
    .max(3),
});

export type ListeningContent = z.infer<typeof ListeningContentSchema>;
export type ReadingContent = z.infer<typeof ReadingContentSchema>;
export type WritingContent = z.infer<typeof WritingContentSchema>;
export type SpeakingContent = z.infer<typeof SpeakingContentSchema>;
