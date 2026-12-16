"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { FileUp, Loader2, Plus, Send, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";

interface PublishedTestOption {
  id: string;
  title: string;
  module: string;
}

interface BuilderQuestion {
  number: number;
  prompt: string;
  type: "completion" | "mcq_single" | "tfng" | "ynng" | "short_answer";
  optionsText: string; // one per line A: Option text
  answerKey: string;
}

interface BuilderListeningPart {
  title: string;
  instructions: string;
  audioFileId: string | null;
  audioName: string | null;
  audioDurationMs: number | null;
  imageFileId: string | null;
  imageName: string | null;
  questions: BuilderQuestion[];
}

interface BuilderReadingPassage {
  title: string;
  paragraphsText: string;
  instructions: string;
  questions: BuilderQuestion[];
}

interface BuilderWritingTask {
  title: string;
  recommendedMinutes: number;
  minWords: number;
  prompt: string;
  imageFileId: string | null;
  imageName: string | null;
}

interface BuilderSpeakingPart {
  title: string;
  instructions: string;
  prepSeconds: number;
  speakSeconds: number;
  questionsText: string;
}

async function uploadTestAsset(
  file: File,
  kind: "test_audio" | "test_image" | "test_pdf"
): Promise<{
  fileId: string;
  originalName: string;
  durationMs: number | null;
}> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("kind", kind);
  const res = await fetch("/api/tests/upload-asset", { method: "POST", body: fd });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || "Upload failed");
  }
  return json;
}

function groupQuestionsByType(items: BuilderQuestion[], imageFileId?: string | null) {
  const groups: Array<{
    type: BuilderQuestion["type"];
    instructions: string;
    imageFileId?: string | null;
    options?: Array<{ label: string; text: string }>;
    questions: Array<{
      number: number;
      prompt: string;
      options?: Array<{ label: string; text: string }>;
      answerKey: { original: string };
    }>;
  }> = [];

  for (const item of items) {
    const opts = item.optionsText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l, idx) => {
        const m = /^([A-Za-z])[:.)\s]+(.+)$/.exec(l);
        return m
          ? { label: m[1].toUpperCase(), text: m[2].trim() }
          : { label: String.fromCharCode(65 + idx), text: l };
      });

    const last = groups[groups.length - 1];
    if (last && last.type === item.type && item.type !== "mcq_single") {
      last.questions.push({
        number: item.number,
        prompt: item.prompt,
        answerKey: { original: item.answerKey },
      });
    } else {
      groups.push({
        type: item.type,
        instructions:
          item.type === "tfng"
            ? "Write TRUE, FALSE or NOT GIVEN."
            : item.type === "ynng"
              ? "Write YES, NO or NOT GIVEN."
              : item.type === "mcq_single"
                ? "Choose the correct letter."
                : "Complete the answer.",
        imageFileId: groups.length === 0 ? imageFileId ?? null : null,
        questions: [
          {
            number: item.number,
            prompt: item.prompt,
            options: item.type === "mcq_single" ? opts : undefined,
            answerKey: { original: item.answerKey },
          },
        ],
      });
    }
  }
  return groups;
}

export function TestBuilderForm({
  publishedTests,
  basePath = "/teacher/tests",
}: {
  publishedTests: PublishedTestOption[];
  basePath?: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const { toast } = useToast();

  const [mode, setMode] = useState<"builder" | "json">("builder");
  const [module, setModule] = useState<
    "listening" | "reading" | "writing" | "speaking" | "full_mock"
  >("writing");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [readingVariant, setReadingVariant] = useState<"academic" | "general_training">(
    "academic"
  );
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Listening state
  const [listeningParts, setListeningParts] = useState<BuilderListeningPart[]>([
    {
      title: "Part 1",
      instructions: "Questions 1–5",
      audioFileId: null,
      audioName: null,
      audioDurationMs: null,
      imageFileId: null,
      imageName: null,
      questions: [
        {
          number: 1,
          prompt: "Candidate contact name",
          type: "completion",
          optionsText: "",
          answerKey: "Smith",
        },
      ],
    },
  ]);

  // Reading state
  const [readingPassages, setReadingPassages] = useState<BuilderReadingPassage[]>([
    {
      title: "Passage 1",
      paragraphsText: "Enter reading passage paragraphs separated by blank lines.",
      instructions: "Questions 1–3",
      questions: [
        {
          number: 1,
          prompt: "Statement agrees with the passage",
          type: "tfng",
          optionsText: "",
          answerKey: "TRUE",
        },
      ],
    },
  ]);

  // Writing state
  const [writingTasks, setWritingTasks] = useState<BuilderWritingTask[]>([
    {
      title: "Writing Task 1",
      recommendedMinutes: 20,
      minWords: 150,
      prompt: "Summarise the chart/diagram by selecting and reporting the main features.",
      imageFileId: null,
      imageName: null,
    },
    {
      title: "Writing Task 2",
      recommendedMinutes: 40,
      minWords: 250,
      prompt: "Give reasons for your answer and include relevant examples from your knowledge or experience.",
      imageFileId: null,
      imageName: null,
    },
  ]);

  // Speaking state
  const [speakingParts, setSpeakingParts] = useState<BuilderSpeakingPart[]>([
    {
      title: "Part 1 — Introduction & Interview",
      instructions: "Answer the examiner's introductory questions.",
      prepSeconds: 0,
      speakSeconds: 45,
      questionsText: "Where do you live?\nWhat do you like most about your hometown?",
    },
    {
      title: "Part 2 — Individual Long Turn",
      instructions: "You have 1 minute to prepare and 2 minutes to speak.",
      prepSeconds: 60,
      speakSeconds: 120,
      questionsText: "Describe a memorable learning experience you had recently.",
    },
    {
      title: "Part 3 — Two-Way Discussion",
      instructions: "Discuss broader ideas related to education and skills.",
      prepSeconds: 0,
      speakSeconds: 60,
      questionsText: "How has technology changed the way people study?",
    },
  ]);

  // Full mock selection
  const [mockListeningId, setMockListeningId] = useState(
    publishedTests.find((x) => x.module === "listening")?.id ?? ""
  );
  const [mockReadingId, setMockReadingId] = useState(
    publishedTests.find((x) => x.module === "reading")?.id ?? ""
  );
  const [mockWritingId, setMockWritingId] = useState(
    publishedTests.find((x) => x.module === "writing")?.id ?? ""
  );
  const [mockSpeakingId, setMockSpeakingId] = useState(
    publishedTests.find((x) => x.module === "speaking")?.id ?? ""
  );

  // JSON Import mode
  const [jsonText, setJsonText] = useState("");

  async function submitTest(status: "draft" | "published") {
    setSaving(true);
    try {
      const durSec = Math.max(60, (Number.parseInt(durationMinutes, 10) || 30) * 60);

      let body: Record<string, unknown>;
      if (mode === "json") {
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(jsonText);
        } catch {
          toast("Invalid JSON syntax.", "error");
          setSaving(false);
          return;
        }
        body = {
          mode: "json",
          status,
          durationSeconds: durSec,
          packageJson: parsedJson,
        };
      } else {
        body = {
          mode: "builder",
          module,
          title,
          description,
          readingVariant: module === "reading" || module === "full_mock" ? readingVariant : undefined,
          durationSeconds: durSec,
          status,
          listeningParts:
            module === "listening"
              ? listeningParts.map((p) => ({
                  title: p.title,
                  instructions: p.instructions,
                  audioFileId: p.audioFileId,
                  audioDurationMs: p.audioDurationMs,
                  questionGroups: groupQuestionsByType(p.questions, p.imageFileId),
                }))
              : undefined,
          readingPassages:
            module === "reading"
              ? readingPassages.map((p) => ({
                  title: p.title,
                  intro: p.instructions,
                  paragraphs: p.paragraphsText
                    .split(/\n\s*\n/)
                    .map((t) => t.trim())
                    .filter(Boolean)
                    .map((text) => ({ text })),
                  questionGroups: groupQuestionsByType(p.questions),
                }))
              : undefined,
          writingTasks:
            module === "writing"
              ? writingTasks.map((t) => ({
                  title: t.title,
                  recommendedMinutes: t.recommendedMinutes,
                  minWords: t.minWords,
                  prompt: t.prompt,
                  imageFileId: t.imageFileId,
                }))
              : undefined,
          speakingParts:
            module === "speaking"
              ? speakingParts.map((p, idx) => {
                  const lines = p.questionsText
                    .split("\n")
                    .map((l) => l.trim())
                    .filter(Boolean);
                  if (idx === 1) {
                    return {
                      title: p.title,
                      instructions: p.instructions,
                      prepSeconds: p.prepSeconds,
                      speakSeconds: p.speakSeconds,
                      cueCard: {
                        topic: lines[0] || p.title,
                        bullets: lines.slice(1),
                      },
                    };
                  }
                  return {
                    title: p.title,
                    instructions: p.instructions,
                    prepSeconds: p.prepSeconds,
                    speakSeconds: p.speakSeconds,
                    questions: lines.length > 0 ? lines : [p.title],
                  };
                })
              : undefined,
          fullMockComponents:
            module === "full_mock"
              ? [
                  mockListeningId,
                  mockReadingId,
                  mockWritingId,
                  mockSpeakingId,
                ]
                  .filter(Boolean)
                  .map((componentTestId) => ({
                    componentTestId,
                    breakSecondsAfter: 0,
                  }))
              : undefined,
        };
      }

      const res = await fetch("/api/tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      toast(t("common.saved"), "success");
      router.push(`${basePath}/${json.testId}`);
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant={mode === "builder" ? "primary" : "outline"}
          onClick={() => setMode("builder")}
        >
          Interactive Builder
        </Button>
        <Button
          type="button"
          variant={mode === "json" ? "primary" : "outline"}
          onClick={() => setMode("json")}
        >
          JSON Package Import
        </Button>
      </div>

      {mode === "json" ? (
        <Card>
          <CardHeader>
            <CardTitle>Import Validated Exam JSON Package</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="json-dur">Duration Override (minutes)</Label>
                <Input
                  id="json-dur"
                  type="number"
                  min="1"
                  max="240"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                />
              </div>
              <div>
                <Label>Load .json file</Label>
                <Input
                  type="file"
                  accept="application/json,.json"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setJsonText(await f.text());
                  }}
                />
              </div>
            </div>
            <div>
              <Label htmlFor="json-body">Exam Package JSON (Listening, Reading, Writing, or Speaking schema)</Label>
              <Textarea
                id="json-body"
                rows={12}
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                className="font-mono text-xs"
                placeholder='{"source":"custom","sourceRef":"custom-1","title":"My IELTS Test","module":"writing","tasks":[...]}'
              />
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>General Information</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <Label htmlFor="tb-title">{t("student.testName")}</Label>
                <Input
                  id="tb-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Sarbon Weekly Mock — Writing Set 7"
                />
              </div>
              <div>
                <Label htmlFor="tb-module">Module</Label>
                <Select
                  id="tb-module"
                  value={module}
                  onChange={(e) => {
                    const m = e.target.value as typeof module;
                    setModule(m);
                    setDurationMinutes(
                      m === "listening"
                        ? "30"
                        : m === "speaking"
                          ? "15"
                          : m === "full_mock"
                            ? "160"
                            : "60"
                    );
                  }}
                >
                  <option value="listening">{t("modules.listening")}</option>
                  <option value="reading">{t("modules.reading")}</option>
                  <option value="writing">{t("modules.writing")}</option>
                  <option value="speaking">{t("modules.speaking")}</option>
                  <option value="full_mock">{t("modules.full_mock")}</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="tb-duration">
                  {t("student.duration")} ({t("common.minutes")})
                </Label>
                <Input
                  id="tb-duration"
                  type="number"
                  min="1"
                  max="240"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                />
              </div>
              {(module === "reading" || module === "full_mock") && (
                <div>
                  <Label htmlFor="tb-variant">Reading Variant</Label>
                  <Select
                    id="tb-variant"
                    value={readingVariant}
                    onChange={(e) =>
                      setReadingVariant(
                        e.target.value as "academic" | "general_training"
                      )
                    }
                  >
                    <option value="academic">Academic</option>
                    <option value="general_training">General Training</option>
                  </Select>
                </div>
              )}
              <div className="md:col-span-3">
                <Label htmlFor="tb-desc">Description (optional)</Label>
                <Input
                  id="tb-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          {module === "listening" && (
            <div className="space-y-4">
              {listeningParts.map((part, pIdx) => (
                <Card key={pIdx}>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle>{part.title}</CardTitle>
                    {listeningParts.length > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setListeningParts((prev) => prev.filter((_, i) => i !== pIdx))
                        }
                      >
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </Button>
                    )}
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label>Part Title</Label>
                        <Input
                          value={part.title}
                          onChange={(e) =>
                            setListeningParts((prev) =>
                              prev.map((x, i) =>
                                i === pIdx ? { ...x, title: e.target.value } : x
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label>Audio File (MP3/WAV/OGG)</Label>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-2 rounded-[10px] border border-[#E4E2DA] bg-white px-3 py-2 text-xs font-medium text-[#0C3F30] cursor-pointer hover:bg-[#F5F4EF]">
                            {uploadingKey === `l-audio-${pIdx}` ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <FileUp className="h-3.5 w-3.5" />
                            )}
                            <span>{part.audioName || "Upload Audio"}</span>
                            <input
                              type="file"
                              accept="audio/*"
                              className="hidden"
                              onChange={async (e) => {
                                const f = e.target.files?.[0];
                                if (!f) return;
                                setUploadingKey(`l-audio-${pIdx}`);
                                try {
                                  const up = await uploadTestAsset(f, "test_audio");
                                  setListeningParts((prev) =>
                                    prev.map((x, i) =>
                                      i === pIdx
                                        ? {
                                            ...x,
                                            audioFileId: up.fileId,
                                            audioName: up.originalName,
                                            audioDurationMs: up.durationMs,
                                          }
                                        : x
                                    )
                                  );
                                } catch (err) {
                                  toast((err as Error).message, "error");
                                } finally {
                                  setUploadingKey(null);
                                }
                              }}
                            />
                          </label>
                          {part.audioFileId && <Badge variant="sage">Uploaded</Badge>}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase text-[#5A625E]">
                          Questions ({part.questions.length})
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const nextNum =
                              listeningParts
                                .flatMap((p) => p.questions)
                                .reduce((m, q) => Math.max(m, q.number), 0) + 1;
                            setListeningParts((prev) =>
                              prev.map((x, i) =>
                                i === pIdx
                                  ? {
                                      ...x,
                                      questions: [
                                        ...x.questions,
                                        {
                                          number: nextNum,
                                          prompt: `Question ${nextNum}`,
                                          type: "completion",
                                          optionsText: "",
                                          answerKey: "",
                                        },
                                      ],
                                    }
                                  : x
                              )
                            );
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Question
                        </Button>
                      </div>
                      {part.questions.map((q, qIdx) => (
                        <div
                          key={qIdx}
                          className="grid grid-cols-1 md:grid-cols-12 gap-2 rounded-xl border border-[#E4E2DA] p-3"
                        >
                          <Input
                            type="number"
                            value={q.number}
                            onChange={(e) => {
                              const num = Number.parseInt(e.target.value, 10) || 1;
                              setListeningParts((prev) =>
                                prev.map((x, i) =>
                                  i === pIdx
                                    ? {
                                        ...x,
                                        questions: x.questions.map((item, j) =>
                                          j === qIdx ? { ...item, number: num } : item
                                        ),
                                      }
                                    : x
                                )
                              );
                            }}
                            className="md:col-span-1"
                          />
                          <Select
                            value={q.type}
                            onChange={(e) => {
                              const qt = e.target.value as BuilderQuestion["type"];
                              setListeningParts((prev) =>
                                prev.map((x, i) =>
                                  i === pIdx
                                    ? {
                                        ...x,
                                        questions: x.questions.map((item, j) =>
                                          j === qIdx ? { ...item, type: qt } : item
                                        ),
                                      }
                                    : x
                                )
                              );
                            }}
                            className="md:col-span-3"
                          >
                            <option value="completion">Note / Form Completion</option>
                            <option value="mcq_single">Multiple Choice</option>
                            <option value="short_answer">Short Answer</option>
                          </Select>
                          <Input
                            value={q.prompt}
                            placeholder="Question prompt"
                            onChange={(e) =>
                              setListeningParts((prev) =>
                                prev.map((x, i) =>
                                  i === pIdx
                                    ? {
                                        ...x,
                                        questions: x.questions.map((item, j) =>
                                          j === qIdx
                                            ? { ...item, prompt: e.target.value }
                                            : item
                                        ),
                                      }
                                    : x
                                )
                              )
                            }
                            className="md:col-span-5"
                          />
                          <Input
                            value={q.answerKey}
                            placeholder="Answer key"
                            onChange={(e) =>
                              setListeningParts((prev) =>
                                prev.map((x, i) =>
                                  i === pIdx
                                    ? {
                                        ...x,
                                        questions: x.questions.map((item, j) =>
                                          j === qIdx
                                            ? { ...item, answerKey: e.target.value }
                                            : item
                                        ),
                                      }
                                    : x
                                )
                              )
                            }
                            className="md:col-span-3"
                          />
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}
              {listeningParts.length < 4 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setListeningParts((prev) => [
                      ...prev,
                      {
                        title: `Part ${prev.length + 1}`,
                        instructions: "Questions",
                        audioFileId: null,
                        audioName: null,
                        audioDurationMs: null,
                        imageFileId: null,
                        imageName: null,
                        questions: [],
                      },
                    ])
                  }
                >
                  <Plus className="h-4 w-4" /> Add Listening Part
                </Button>
              )}
            </div>
          )}

          {module === "reading" && (
            <div className="space-y-4">
              {readingPassages.map((pas, pIdx) => (
                <Card key={pIdx}>
                  <CardHeader>
                    <CardTitle>Reading Passage {pIdx + 1}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <Label>Passage Title</Label>
                      <Input
                        value={pas.title}
                        onChange={(e) =>
                          setReadingPassages((prev) =>
                            prev.map((x, i) =>
                              i === pIdx ? { ...x, title: e.target.value } : x
                            )
                          )
                        }
                      />
                    </div>
                    <div>
                      <Label>Passage Text (separate paragraphs with blank lines)</Label>
                      <Textarea
                        rows={6}
                        value={pas.paragraphsText}
                        onChange={(e) =>
                          setReadingPassages((prev) =>
                            prev.map((x, i) =>
                              i === pIdx ? { ...x, paragraphsText: e.target.value } : x
                            )
                          )
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase text-[#5A625E]">
                          Questions ({pas.questions.length})
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const nextNum =
                              readingPassages
                                .flatMap((p) => p.questions)
                                .reduce((m, q) => Math.max(m, q.number), 0) + 1;
                            setReadingPassages((prev) =>
                              prev.map((x, i) =>
                                i === pIdx
                                  ? {
                                      ...x,
                                      questions: [
                                        ...x.questions,
                                        {
                                          number: nextNum,
                                          prompt: `Question ${nextNum}`,
                                          type: "tfng",
                                          optionsText: "",
                                          answerKey: "TRUE",
                                        },
                                      ],
                                    }
                                  : x
                              )
                            );
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Question
                        </Button>
                      </div>
                      {pas.questions.map((q, qIdx) => (
                        <div
                          key={qIdx}
                          className="grid grid-cols-1 md:grid-cols-12 gap-2 rounded-xl border border-[#E4E2DA] p-3"
                        >
                          <Input
                            type="number"
                            value={q.number}
                            onChange={(e) => {
                              const num = Number.parseInt(e.target.value, 10) || 1;
                              setReadingPassages((prev) =>
                                prev.map((x, i) =>
                                  i === pIdx
                                    ? {
                                        ...x,
                                        questions: x.questions.map((item, j) =>
                                          j === qIdx ? { ...item, number: num } : item
                                        ),
                                      }
                                    : x
                                )
                              );
                            }}
                            className="md:col-span-1"
                          />
                          <Select
                            value={q.type}
                            onChange={(e) => {
                              const qt = e.target.value as BuilderQuestion["type"];
                              setReadingPassages((prev) =>
                                prev.map((x, i) =>
                                  i === pIdx
                                    ? {
                                        ...x,
                                        questions: x.questions.map((item, j) =>
                                          j === qIdx ? { ...item, type: qt } : item
                                        ),
                                      }
                                    : x
                                )
                              );
                            }}
                            className="md:col-span-3"
                          >
                            <option value="tfng">TRUE / FALSE / NOT GIVEN</option>
                            <option value="ynng">YES / NO / NOT GIVEN</option>
                            <option value="completion">Summary / Note Completion</option>
                            <option value="mcq_single">Multiple Choice</option>
                          </Select>
                          <Input
                            value={q.prompt}
                            onChange={(e) =>
                              setReadingPassages((prev) =>
                                prev.map((x, i) =>
                                  i === pIdx
                                    ? {
                                        ...x,
                                        questions: x.questions.map((item, j) =>
                                          j === qIdx
                                            ? { ...item, prompt: e.target.value }
                                            : item
                                        ),
                                      }
                                    : x
                                )
                              )
                            }
                            className="md:col-span-5"
                          />
                          <Input
                            value={q.answerKey}
                            onChange={(e) =>
                              setReadingPassages((prev) =>
                                prev.map((x, i) =>
                                  i === pIdx
                                    ? {
                                        ...x,
                                        questions: x.questions.map((item, j) =>
                                          j === qIdx
                                            ? { ...item, answerKey: e.target.value }
                                            : item
                                        ),
                                      }
                                    : x
                                )
                              )
                            }
                            className="md:col-span-3"
                          />
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}
              {readingPassages.length < 3 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setReadingPassages((prev) => [
                      ...prev,
                      {
                        title: `Passage ${prev.length + 1}`,
                        paragraphsText: "",
                        instructions: "Questions",
                        questions: [],
                      },
                    ])
                  }
                >
                  <Plus className="h-4 w-4" /> Add Reading Passage
                </Button>
              )}
            </div>
          )}

          {module === "writing" && (
            <div className="space-y-4">
              {writingTasks.map((task, tIdx) => (
                <Card key={tIdx}>
                  <CardHeader>
                    <CardTitle>{task.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <Label>Task Title</Label>
                        <Input
                          value={task.title}
                          onChange={(e) =>
                            setWritingTasks((prev) =>
                              prev.map((x, i) =>
                                i === tIdx ? { ...x, title: e.target.value } : x
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label>Recommended Minutes</Label>
                        <Input
                          type="number"
                          value={task.recommendedMinutes}
                          onChange={(e) =>
                            setWritingTasks((prev) =>
                              prev.map((x, i) =>
                                i === tIdx
                                  ? {
                                      ...x,
                                      recommendedMinutes:
                                        Number.parseInt(e.target.value, 10) || 20,
                                    }
                                  : x
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label>Minimum Words</Label>
                        <Input
                          type="number"
                          value={task.minWords}
                          onChange={(e) =>
                            setWritingTasks((prev) =>
                              prev.map((x, i) =>
                                i === tIdx
                                  ? {
                                      ...x,
                                      minWords:
                                        Number.parseInt(e.target.value, 10) || 150,
                                    }
                                  : x
                              )
                            )
                          }
                        />
                      </div>
                    </div>
                    <div>
                      <Label>Task Prompt</Label>
                      <Textarea
                        rows={4}
                        value={task.prompt}
                        onChange={(e) =>
                          setWritingTasks((prev) =>
                            prev.map((x, i) =>
                              i === tIdx ? { ...x, prompt: e.target.value } : x
                            )
                          )
                        }
                      />
                    </div>
                    <div>
                      <Label>Task Diagram / Chart Image (optional PNG/JPG/WEBP)</Label>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-2 rounded-[10px] border border-[#E4E2DA] bg-white px-3 py-2 text-xs font-medium text-[#0C3F30] cursor-pointer hover:bg-[#F5F4EF]">
                          {uploadingKey === `w-img-${tIdx}` ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <FileUp className="h-3.5 w-3.5" />
                          )}
                          <span>{task.imageName || "Upload Image"}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              setUploadingKey(`w-img-${tIdx}`);
                              try {
                                const up = await uploadTestAsset(f, "test_image");
                                setWritingTasks((prev) =>
                                  prev.map((x, i) =>
                                    i === tIdx
                                      ? {
                                          ...x,
                                          imageFileId: up.fileId,
                                          imageName: up.originalName,
                                        }
                                      : x
                                  )
                                );
                              } catch (err) {
                                toast((err as Error).message, "error");
                              } finally {
                                setUploadingKey(null);
                              }
                            }}
                          />
                        </label>
                        {task.imageFileId && <Badge variant="sage">Uploaded</Badge>}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {module === "speaking" && (
            <div className="space-y-4">
              {speakingParts.map((part, pIdx) => (
                <Card key={pIdx}>
                  <CardHeader>
                    <CardTitle>{part.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <Label>Part Title</Label>
                        <Input
                          value={part.title}
                          onChange={(e) =>
                            setSpeakingParts((prev) =>
                              prev.map((x, i) =>
                                i === pIdx ? { ...x, title: e.target.value } : x
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label>Prep Seconds</Label>
                        <Input
                          type="number"
                          value={part.prepSeconds}
                          onChange={(e) =>
                            setSpeakingParts((prev) =>
                              prev.map((x, i) =>
                                i === pIdx
                                  ? {
                                      ...x,
                                      prepSeconds:
                                        Number.parseInt(e.target.value, 10) || 0,
                                    }
                                  : x
                              )
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label>Speak Seconds</Label>
                        <Input
                          type="number"
                          value={part.speakSeconds}
                          onChange={(e) =>
                            setSpeakingParts((prev) =>
                              prev.map((x, i) =>
                                i === pIdx
                                  ? {
                                      ...x,
                                      speakSeconds:
                                        Number.parseInt(e.target.value, 10) || 45,
                                    }
                                  : x
                              )
                            )
                          }
                        />
                      </div>
                    </div>
                    <div>
                      <Label>
                        {pIdx === 1
                          ? "Cue Card Topic (line 1) & Bullet Points (lines 2+)"
                          : "Questions (one per line)"}
                      </Label>
                      <Textarea
                        rows={4}
                        value={part.questionsText}
                        onChange={(e) =>
                          setSpeakingParts((prev) =>
                            prev.map((x, i) =>
                              i === pIdx ? { ...x, questionsText: e.target.value } : x
                            )
                          )
                        }
                      />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {module === "full_mock" && (
            <Card>
              <CardHeader>
                <CardTitle>
                  Compose Full Mock Test (3–4 Published Components)
                </CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(
                  [
                    ["Listening", "listening", mockListeningId, setMockListeningId, false],
                    ["Reading", "reading", mockReadingId, setMockReadingId, false],
                    ["Writing", "writing", mockWritingId, setMockWritingId, false],
                    ["Speaking", "speaking", mockSpeakingId, setMockSpeakingId, true],
                  ] as const
                ).map(([label, modKey, val, setter, isOptional]) => (
                  <div key={modKey}>
                    <Label>
                      {label} Component{isOptional ? " (optional)" : ""}
                    </Label>
                    <Select
                      value={val}
                      onChange={(e) => setter(e.target.value)}
                    >
                      <option value="">
                        {isOptional
                          ? `Skip ${label} (3-Module Full Mock)`
                          : `Select ${label} test...`}
                      </option>
                      {publishedTests
                        .filter((pt) => pt.module === modKey)
                        .map((pt) => (
                          <option key={pt.id} value={pt.id}>
                            {pt.title}
                          </option>
                        ))}
                    </Select>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={saving}
          onClick={() => void submitTest("draft")}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save as Draft
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={saving}
          onClick={() => void submitTest("published")}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {t("teacher.publishTest")}
        </Button>
      </div>
    </div>
  );
}
