"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CheckCircle2,
  Loader2,
  Mic,
  RefreshCw,
  Square,
  Volume2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ExamShell } from "./ExamShell";
import {
  getPendingRecordingsFromIdb,
  markRecordingUploadedInIdb,
  saveRecordingToIdb,
} from "@/lib/exam/recordingStore";
import type { ExamStateSingle } from "@/lib/exam/types";

interface SpeakingSectionContent {
  topics?: Array<{ title: string; questions: string[] }>;
  cueCard?: { topic: string; bullets: string[]; footer?: string };
  questions?: string[];
}

interface SpeakingSlot {
  sectionId: string;
  partNumber: number;
  questionIndex: number;
  topicTitle?: string;
  prompt: string;
  bullets?: string[];
  isPart2: boolean;
  prepSeconds: number;
  speakSeconds: number;
}

type SlotStatus = "idle" | "prepping" | "recording" | "uploading" | "uploaded" | "failed";

export function SpeakingExam({
  initialState,
  onSubmitted,
}: {
  initialState: ExamStateSingle;
  onSubmitted: () => void;
}) {
  const t = useTranslations("exam");
  const tCommon = useTranslations("common");
  const { toast } = useToast();

  const slots = useMemo<SpeakingSlot[]>(() => {
    const out: SpeakingSlot[] = [];
    initialState.sections.forEach((sec, sIdx) => {
      let content: SpeakingSectionContent = {};
      try {
        content = JSON.parse(sec.contentJson || "{}");
      } catch {}

      if (content.cueCard) {
        out.push({
          sectionId: sec.id,
          partNumber: sIdx + 1,
          questionIndex: 0,
          prompt: content.cueCard.topic,
          bullets: content.cueCard.bullets,
          isPart2: true,
          prepSeconds: sec.prepSeconds ?? 60,
          speakSeconds: sec.speakSeconds ?? 120,
        });
      } else if (content.topics && content.topics.length > 0) {
        let qIdx = 0;
        for (const top of content.topics) {
          for (const q of top.questions) {
            out.push({
              sectionId: sec.id,
              partNumber: sIdx + 1,
              questionIndex: qIdx++,
              topicTitle: top.title,
              prompt: q,
              isPart2: false,
              prepSeconds: 0,
              speakSeconds: sec.speakSeconds ?? 45,
            });
          }
        }
      } else if (content.questions && content.questions.length > 0) {
        content.questions.forEach((q, qIdx) => {
          out.push({
            sectionId: sec.id,
            partNumber: sIdx + 1,
            questionIndex: qIdx,
            prompt: q,
            isPart2: false,
            prepSeconds: 0,
            speakSeconds: sec.speakSeconds ?? 45,
          });
        });
      } else {
        out.push({
          sectionId: sec.id,
          partNumber: sIdx + 1,
          questionIndex: 0,
          prompt: sec.instructions || sec.title,
          isPart2: sIdx === 1,
          prepSeconds: sec.prepSeconds ?? (sIdx === 1 ? 60 : 0),
          speakSeconds: sec.speakSeconds ?? (sIdx === 1 ? 120 : 60),
        });
      }
    });
    return out;
  }, [initialState.sections]);

  const slotKey = (s: { sectionId: string; questionIndex: number }) =>
    `${s.sectionId}:${s.questionIndex}`;

  const [slotStatuses, setSlotStatuses] = useState<Record<string, SlotStatus>>(() => {
    const map: Record<string, SlotStatus> = {};
    for (const r of initialState.speakingRecordings) {
      if (r.uploadStatus === "uploaded") {
        map[slotKey(r)] = "uploaded";
      }
    }
    return map;
  });

  const [micReady, setMicReady] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [activeSlotIdx, setActiveSlotIdx] = useState(0);
  const [phaseCountdown, setPhaseCountdown] = useState<number>(0);
  const [part2Notes, setPart2Notes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const activeRecordingKeyRef = useRef<string | null>(null);
  const pendingBlobsRef = useRef<
    Record<string, { blob: Blob; sectionId: string; questionIndex: number; durationMs: number }>
  >({});
  const submittedRef = useRef(false);

  const uploadBlob = useCallback(
    async (
      sectionId: string,
      questionIndex: number,
      blob: Blob,
      durationMs: number
    ) => {
      const k = `${sectionId}:${questionIndex}`;
      const idbKey = `${initialState.attempt.id}:${k}`;
      pendingBlobsRef.current[k] = { blob, sectionId, questionIndex, durationMs };
      setSlotStatuses((prev) => ({ ...prev, [k]: "uploading" }));

      let lastOk = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const fd = new FormData();
          fd.append("file", blob, `speaking-${questionIndex}.webm`);
          fd.append("sectionId", sectionId);
          fd.append("questionIndex", String(questionIndex));
          fd.append("durationMs", String(durationMs));

          const res = await fetch(
            `/api/exam/${initialState.attempt.id}/recordings`,
            {
              method: "POST",
              body: fd,
            }
          );
          if (res.ok) {
            lastOk = true;
            break;
          }
        } catch {}
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }

      if (lastOk) {
        await markRecordingUploadedInIdb(idbKey);
        delete pendingBlobsRef.current[k];
        setSlotStatuses((prev) => ({ ...prev, [k]: "uploaded" }));
      } else {
        setSlotStatuses((prev) => ({ ...prev, [k]: "failed" }));
      }
    },
    [initialState.attempt.id]
  );

  // Recover interrupted IndexedDB recordings on reload
  useEffect(() => {
    getPendingRecordingsFromIdb(initialState.attempt.id)
      .then((pending) => {
        for (const item of pending) {
          if (item.chunks.length > 0) {
            const blob = new Blob(item.chunks, { type: item.mime });
            void uploadBlob(
              item.sectionId,
              item.questionIndex,
              blob,
              item.durationMs
            );
          }
        }
      })
      .catch(() => {});
  }, [initialState.attempt.id, uploadBlob]);

  // Visibility interruption logging while actively recording
  useEffect(() => {
    const onHidden = () => {
      if (document.hidden && activeRecordingKeyRef.current) {
        fetch(`/api/exam/${initialState.attempt.id}/events`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "recording_interrupted",
            meta: { reason: "tab_hidden", slot: activeRecordingKeyRef.current },
          }),
          keepalive: true,
        }).catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => document.removeEventListener("visibilitychange", onHidden);
  }, [initialState.attempt.id]);

  // Clean up mic stream on unmount
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  const setupMicrophone = async () => {
    setMicError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      setMicReady(true);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const sample = () => {
        if (!streamRef.current) return;
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
        window.requestAnimationFrame(sample);
      };
      sample();
    } catch {
      setMicError(
        "Microphone access denied or unavailable. Please allow microphone permissions and try again."
      );
    }
  };

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  }, []);

  const startRecordingSlot = useCallback(
    (slot: SpeakingSlot) => {
      const stream = streamRef.current;
      if (!stream) return;

      const k = slotKey(slot);
      const idbKey = `${initialState.attempt.id}:${k}`;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      const startedAt = Date.now();
      activeRecordingKeyRef.current = k;
      setSlotStatuses((prev) => ({ ...prev, [k]: "recording" }));
      setPhaseCountdown(slot.speakSeconds);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
          void saveRecordingToIdb({
            key: idbKey,
            attemptId: initialState.attempt.id,
            sectionId: slot.sectionId,
            questionIndex: slot.questionIndex,
            mime: recorder.mimeType || "audio/webm",
            durationMs: Date.now() - startedAt,
            chunks: [...chunksRef.current],
            uploaded: false,
            updatedAt: Date.now(),
          });
        }
      };

      recorder.onstop = () => {
        activeRecordingKeyRef.current = null;
        const durationMs = Date.now() - startedAt;
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size > 0) {
          void uploadBlob(
            slot.sectionId,
            slot.questionIndex,
            blob,
            durationMs
          );
        } else {
          setSlotStatuses((prev) => ({ ...prev, [k]: "idle" }));
        }
      };

      stream.getAudioTracks().forEach((track) => {
        track.onended = () => {
          fetch(`/api/exam/${initialState.attempt.id}/events`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "recording_interrupted",
              meta: { reason: "track_ended", slot: k },
            }),
            keepalive: true,
          }).catch(() => {});
          stopRecording();
        };
      });

      recorderRef.current = recorder;
      recorder.start(1000);
    },
    [initialState.attempt.id, stopRecording, uploadBlob]
  );

  const currentSlot = slots[activeSlotIdx];
  const currentKey = currentSlot ? slotKey(currentSlot) : "";
  const currentStatus = slotStatuses[currentKey] ?? "idle";

  // Countdown tick for Part 2 prep & active recording
  useEffect(() => {
    if (
      !currentSlot ||
      (currentStatus !== "prepping" && currentStatus !== "recording")
    ) {
      return;
    }
    if (phaseCountdown <= 0) {
      if (currentStatus === "prepping") {
        startRecordingSlot(currentSlot);
      } else if (currentStatus === "recording") {
        stopRecording();
      }
      return;
    }
    const id = window.setTimeout(
      () => setPhaseCountdown((c) => Math.max(0, c - 1)),
      1000
    );
    return () => window.clearTimeout(id);
  }, [
    currentSlot,
    currentStatus,
    phaseCountdown,
    startRecordingSlot,
    stopRecording,
  ]);

  const anyUploading = Object.values(slotStatuses).some(
    (s) => s === "uploading" || s === "recording"
  );

  const handleSubmit = useCallback(
    async (auto = false) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      try {
        if (recorderRef.current && recorderRef.current.state !== "inactive") {
          recorderRef.current.stop();
          await new Promise((r) => setTimeout(r, 800));
        }
        const res = await fetch(`/api/exam/${initialState.attempt.id}/submit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: auto ? "timeout" : "student_submit" }),
        });
        if (!res.ok) {
          throw new Error("submit_failed");
        }
        onSubmitted();
      } catch {
        submittedRef.current = false;
        setSubmitting(false);
        toast(t("submitFailed"), "error");
      }
    },
    [initialState.attempt.id, onSubmitted, t, toast]
  );

  const uploadedCount = Object.values(slotStatuses).filter(
    (s) => s === "uploaded"
  ).length;

  return (
    <ExamShell
      attemptId={initialState.attempt.id}
      studentName={initialState.student?.fullName ?? "Student"}
      studentLoginId={initialState.student?.loginId ?? ""}
      examTitle={initialState.test.title}
      serverNow={initialState.serverNow}
      expiresAt={initialState.attempt.expiresAt}
      saveStatus="saved"
      submitting={submitting}
      submitDisabled={anyUploading}
      onSubmit={() => void handleSubmit(false)}
      onAutoExpire={() => void handleSubmit(true)}
      bottomBar={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-nowrap overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-wrap md:overflow-visible gap-1.5">
            {slots.map((s, idx) => {
              const st = slotStatuses[slotKey(s)] ?? "idle";
              return (
                <button
                  key={slotKey(s)}
                  type="button"
                  disabled={currentStatus === "recording"}
                  onClick={() => setActiveSlotIdx(idx)}
                  className={cn(
                    "rounded-lg px-2.5 py-1.5 text-xs font-semibold border cursor-pointer whitespace-nowrap shrink-0 tabular-nums",
                    activeSlotIdx === idx
                      ? "bg-[#0C3F30] text-white border-[#0C3F30]"
                      : st === "uploaded"
                        ? "bg-[#DCEAE0] text-[#0C3F30] border-[#C6DEC9]"
                        : "bg-white text-[#1F2A26] border-[#E4E2DA]"
                  )}
                >
                  P{s.partNumber} Q{s.questionIndex + 1}
                </button>
              );
            })}
          </div>
          <span className="text-xs font-medium text-[#6B7570] whitespace-nowrap shrink-0 tabular-nums">
            {t("uploadedProgress", { done: uploadedCount, total: slots.length })}
          </span>
        </div>
      }
    >
      <div className="flex-1 max-w-3xl w-full mx-auto p-6 space-y-6">
        {!micReady ? (
          <div className="sarbon-card p-8 text-center space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#DCEAE0] text-[#0C3F30]">
              <Mic className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#1F2A26]">
                {t("micPermissionTitle")}
              </h2>
              <p className="text-sm text-[#6B7570] mt-1">
                {t("micPermissionDesc")}
              </p>
            </div>
            {micError && (
              <div className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] p-3 text-sm text-[#991B1B]">
                {micError}
              </div>
            )}
            <Button
              variant="primary"
              size="lg"
              onClick={() => void setupMicrophone()}
              data-testid="speaking-enable-mic-btn"
            >
              <Mic className="h-4 w-4" />
              {t("enableMic")}
            </Button>
          </div>
        ) : (
          currentSlot && (
            <div className="sarbon-card p-6 space-y-5">
              {/* Mic Level Indicator */}
              <div className="flex items-center justify-between gap-4 rounded-xl bg-[#F5F4EF] px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs font-medium text-[#0C3F30]">
                  <Volume2 className="h-4 w-4 shrink-0" />
                  <span>{t("micActive")}</span>
                </div>
                <div className="w-36 h-2 rounded-full bg-[#E4E2DA] overflow-hidden">
                  <div
                    className="h-full bg-[#0C3F30] transition-all duration-75"
                    style={{ width: `${micLevel}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <Badge variant="sage">
                  {t("partLabel", { number: currentSlot.partNumber })}
                  {currentSlot.topicTitle ? ` — ${currentSlot.topicTitle}` : ""}
                </Badge>

                {currentStatus === "uploaded" && (
                  <Badge variant="forest">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t("uploadComplete")}
                  </Badge>
                )}
                {currentStatus === "uploading" && (
                  <Badge variant="gold">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {t("uploadPending")}
                  </Badge>
                )}
                {currentStatus === "failed" && (
                  <Badge variant="danger">{t("uploadFailed")}</Badge>
                )}
              </div>

              <div className="rounded-xl border border-[#E4E2DA] bg-[#F5F4EF]/60 p-5 space-y-3">
                <h3 className="text-lg font-bold text-[#1F2A26]">
                  {currentSlot.prompt}
                </h3>
                {currentSlot.bullets && currentSlot.bullets.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-sm text-[#1F2A26]">
                    {currentSlot.bullets.map((b, bi) => (
                      <li key={bi}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>

              {currentSlot.isPart2 && (
                <div>
                  <label className="block text-xs font-semibold uppercase text-[#6B7570] mb-1.5">
                    Part 2 Notes (Scratchpad)
                  </label>
                  <Textarea
                    value={part2Notes}
                    onChange={(e) => setPart2Notes(e.target.value)}
                    placeholder="Jot down keywords during your 1-minute preparation..."
                    className="min-h-[90px]"
                  />
                </div>
              )}

              {/* Recording Controls */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#E4E2DA]">
                <div className="text-sm font-mono font-bold text-[#0C3F30]">
                  {currentStatus === "prepping" && (
                    <span>
                      {t("prepTimeRemaining")}: {phaseCountdown}s
                    </span>
                  )}
                  {currentStatus === "recording" && (
                    <span className="text-[#B91C1C]">
                      ● {t("speakTimeRemaining")}: {phaseCountdown}s
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {currentStatus === "idle" || currentStatus === "uploaded" ? (
                    currentSlot.isPart2 ? (
                      <>
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setSlotStatuses((prev) => ({
                              ...prev,
                              [currentKey]: "prepping",
                            }));
                            setPhaseCountdown(currentSlot.prepSeconds);
                          }}
                        >
                          Start 1-Min Prep
                        </Button>
                        <Button
                          variant="primary"
                          onClick={() => startRecordingSlot(currentSlot)}
                          data-testid="speaking-record-btn"
                        >
                          <Mic className="h-4 w-4" />
                          {t("startRecording")}
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="primary"
                        onClick={() => startRecordingSlot(currentSlot)}
                        data-testid="speaking-record-btn"
                      >
                        <Mic className="h-4 w-4" />
                        {t("startRecording")}
                      </Button>
                    )
                  ) : currentStatus === "prepping" ? (
                    <Button
                      variant="primary"
                      onClick={() => startRecordingSlot(currentSlot)}
                    >
                      <Mic className="h-4 w-4" />
                      {t("startRecording")}
                    </Button>
                  ) : currentStatus === "recording" ? (
                    <Button
                      variant="danger"
                      onClick={stopRecording}
                      data-testid="speaking-stop-btn"
                    >
                      <Square className="h-4 w-4" />
                      {t("stopRecording")}
                    </Button>
                  ) : currentStatus === "failed" ? (
                    <Button
                      variant="gold"
                      onClick={() => {
                        const pending = pendingBlobsRef.current[currentKey];
                        if (pending) {
                          void uploadBlob(
                            pending.sectionId,
                            pending.questionIndex,
                            pending.blob,
                            pending.durationMs
                          );
                        }
                      }}
                    >
                      <RefreshCw className="h-4 w-4" />
                      {tCommon("retry")}
                    </Button>
                  ) : null}

                  {activeSlotIdx < slots.length - 1 &&
                    currentStatus !== "recording" && (
                      <Button
                        variant="outline"
                        onClick={() => setActiveSlotIdx((i) => i + 1)}
                      >
                        {t("nextQuestion")} →
                      </Button>
                    )}
                </div>
              </div>
            </div>
          )
        )}
      </div>
    </ExamShell>
  );
}
