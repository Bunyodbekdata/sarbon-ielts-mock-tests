"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Flag } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ExamQuestionGroup } from "@/lib/exam/types";

interface QuestionGroupRendererProps {
  group: ExamQuestionGroup;
  answers: Record<string, unknown>;
  flagged: Record<string, boolean>;
  onAnswerChange: (questionId: string, value: unknown) => void;
  onToggleFlag: (questionId: string) => void;
  previewMode?: boolean;
}

interface CompletionContent {
  title?: string;
  lines?: string[];
  tableHeaders?: string[];
  tableRows?: string[][];
  wordBox?: Array<{ label: string; text: string }>;
}

export function QuestionGroupRenderer({
  group,
  answers,
  flagged,
  onAnswerChange,
  onToggleFlag,
  previewMode = false,
}: QuestionGroupRendererProps) {
  const t = useTranslations("exam");

  let content: CompletionContent = {};
  try {
    content = JSON.parse(group.contentJson || "{}");
  } catch {}

  const qByNumber = new Map(group.questions.map((q) => [q.number, q]));

  function renderInlineTemplate(template: string) {
    const parts = template.split(/(\{\{q:\d+\}\})/g);
    return (
      <span>
        {parts.map((part, idx) => {
          const match = /^\{\{q:(\d+)\}\}$/.exec(part);
          if (!match) return <span key={idx}>{part}</span>;
          const num = Number.parseInt(match[1], 10);
          const q = qByNumber.get(num);
          if (!q) return <span key={idx}>[{num}]</span>;
          const val = String(answers[q.id] ?? "");

          if (group.type === "summary_word_bank" && group.options.length > 0) {
            return (
              <span
                key={idx}
                id={`exam-q-${num}`}
                className="inline-flex items-center gap-1 mx-1 align-middle scroll-mt-24"
              >
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-[#0C3F30] px-1 text-[11px] font-bold text-white">
                  {num}
                </span>
                <select
                  aria-label={`Question ${num}`}
                  value={val}
                  onChange={(e) => onAnswerChange(q.id, e.target.value)}
                  className="h-8 rounded-md border border-[#0C3F30]/40 bg-white px-2 text-sm font-medium text-[#1F2A26] focus:outline-none focus:ring-2 focus:ring-[#0C3F30]/30"
                >
                  <option value="">—</option>
                  {group.options.map((opt) => (
                    <option key={opt.id} value={opt.label}>
                      {opt.label} — {opt.text}
                    </option>
                  ))}
                </select>
              </span>
            );
          }

          return (
            <span
              key={idx}
              id={`exam-q-${num}`}
              className="inline-flex items-center gap-1 mx-1 align-middle scroll-mt-24"
            >
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-[#0C3F30] px-1 text-[11px] font-bold text-white">
                {num}
              </span>
              <input
                type="text"
                aria-label={`Question ${num}`}
                data-question-number={num}
                value={val}
                onChange={(e) => onAnswerChange(q.id, e.target.value)}
                autoComplete="off"
                spellCheck={false}
                className="h-8 w-36 sm:w-44 rounded-md border border-[#0C3F30]/40 bg-white px-2.5 text-sm text-[#1F2A26] focus:outline-none focus:ring-2 focus:ring-[#0C3F30]/30"
              />
            </span>
          );
        })}
      </span>
    );
  }

  return (
    <div className="rounded-xl border border-[#E4E2DA] bg-white p-5 space-y-4">
      <div className="text-sm text-[#1F2A26] font-medium whitespace-pre-line">
        {group.instructions}
      </div>

      {group.imageFileId && (
        <div className="rounded-xl border border-[#E4E2DA] bg-[#F5F4EF]/40 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={
              previewMode
                ? `/api/files/${group.imageFileId}`
                : `/api/files/${group.imageFileId}`
            }
            alt="Examination diagram"
            className="max-h-[420px] w-auto mx-auto object-contain rounded"
          />
        </div>
      )}

      {/* Shared option box for matching / headings / word bank */}
      {group.options.length > 0 && group.type !== "mcq_multi" && (
        <div className="rounded-xl border border-[#E4E2DA] bg-[#F5F4EF] p-4 space-y-1.5">
          {content.title && (
            <div className="text-xs font-bold uppercase tracking-wider text-[#0C3F30] mb-2">
              {content.title}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm">
            {group.options.map((opt) => (
              <div key={opt.id} className="flex gap-2">
                <span className="font-bold text-[#0C3F30] shrink-0">
                  {opt.label}
                </span>
                <span className="text-[#1F2A26]">{opt.text}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Completion / Summary template rendering */}
      {(group.type === "completion" || group.type === "summary_word_bank") &&
        (content.lines?.length || content.tableRows?.length) && (
          <div className="rounded-xl border border-[#E4E2DA] bg-[#F5F4EF]/40 p-4 space-y-3 text-sm leading-relaxed">
            {content.title && (
              <div className="text-base font-bold text-[#0C3F30]">
                {content.title}
              </div>
            )}
            {content.lines?.map((line, i) => (
              <div key={i} className="py-0.5">
                {renderInlineTemplate(line)}
              </div>
            ))}
            {content.tableRows && content.tableRows.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-[#E4E2DA] bg-white text-sm">
                  {content.tableHeaders && content.tableHeaders.length > 0 && (
                    <thead>
                      <tr className="bg-[#DCEAE0]/60">
                        {content.tableHeaders.map((h, hi) => (
                          <th
                            key={hi}
                            className="border border-[#E4E2DA] px-3 py-2 text-left font-semibold text-[#0C3F30]"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {content.tableRows.map((row, ri) => (
                      <tr key={ri}>
                        {row.map((cell, ci) => (
                          <td
                            key={ci}
                            className="border border-[#E4E2DA] px-3 py-2.5 align-top"
                          >
                            {renderInlineTemplate(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {/* Flag buttons row for template questions */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E4E2DA]">
              {group.questions.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onToggleFlag(q.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs cursor-pointer",
                    flagged[q.id]
                      ? "border-[#C8A64B] bg-[#FBF3DC] text-[#7D6117] font-semibold"
                      : "border-[#E4E2DA] bg-white text-[#5A625E]"
                  )}
                >
                  <Flag className="h-3 w-3" /> Q{q.number}
                </button>
              ))}
            </div>
          </div>
        )}

      {/* MCQ Multi (Choose TWO / THREE letters) */}
      {group.type === "mcq_multi" && group.questions.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            {group.questions[0].prompt ? (
              <div className="text-sm font-semibold text-[#1F2A26]">
                Q{group.questions[0].number}–
                {group.questions[group.questions.length - 1].number}:{" "}
                {group.questions[0].prompt}
              </div>
            ) : (
              <div className="text-sm font-semibold text-[#1F2A26]">
                Q{group.questions[0].number}–
                {group.questions[group.questions.length - 1].number}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {group.questions.map((q) => (
                <button
                  key={q.id}
                  id={`exam-q-${q.number}`}
                  type="button"
                  onClick={() => onToggleFlag(q.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs cursor-pointer scroll-mt-24",
                    flagged[q.id]
                      ? "border-[#C8A64B] bg-[#FBF3DC] text-[#7D6117] font-semibold"
                      : "border-[#E4E2DA] bg-white text-[#5A625E] hover:bg-[#F5F4EF]"
                  )}
                >
                  <Flag className="h-3 w-3" /> Q{q.number}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            {(() => {
              const primaryQ = group.questions[0];
              const maxChoices = group.questions.length;
              const rawVal = answers[primaryQ.id];
              const selected: string[] = Array.isArray(rawVal)
                ? rawVal.map(String)
                : [];

              return group.options.map((opt) => {
                const checked = selected.includes(opt.label);
                const disabled = !checked && selected.length >= maxChoices;
                return (
                  <label
                    key={opt.id}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border p-3 text-sm cursor-pointer transition-colors",
                      checked
                        ? "border-[#0C3F30] bg-[#DCEAE0]/40"
                        : "border-[#E4E2DA] hover:bg-[#F5F4EF]",
                      disabled && "opacity-50 cursor-not-allowed"
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => {
                        const next = checked
                          ? selected.filter((s) => s !== opt.label)
                          : [...selected, opt.label].slice(0, maxChoices);
                        onAnswerChange(primaryQ.id, next);
                      }}
                      className="mt-0.5 h-4 w-4 accent-[#0C3F30]"
                    />
                    <span>
                      <strong className="text-[#0C3F30] mr-2">{opt.label}</strong>
                      {opt.text}
                    </span>
                  </label>
                );
              });
            })()}
          </div>
        </div>
      )}

      {/* Per-question rendering for all non-template & non-mcq_multi types */}
      {group.type !== "mcq_multi" &&
        !(
          (group.type === "completion" || group.type === "summary_word_bank") &&
          (content.lines?.length || content.tableRows?.length)
        ) && (
          <div className="space-y-4">
            {group.questions.map((q) => {
              const val = String(answers[q.id] ?? "");
              const isFlagged = Boolean(flagged[q.id]);

              const choiceOptions =
                group.type === "tfng"
                  ? [
                      { label: "TRUE", text: "TRUE" },
                      { label: "FALSE", text: "FALSE" },
                      { label: "NOT GIVEN", text: "NOT GIVEN" },
                    ]
                  : group.type === "ynng"
                    ? [
                        { label: "YES", text: "YES" },
                        { label: "NO", text: "NO" },
                        { label: "NOT GIVEN", text: "NOT GIVEN" },
                      ]
                    : q.options.length > 0
                      ? q.options
                      : group.options;

              const useSelect =
                group.type === "matching" ||
                group.type === "matching_headings" ||
                group.type === "map_labelling" ||
                group.type === "diagram_labelling";

              return (
                <div
                  key={q.id}
                  id={`exam-q-${q.number}`}
                  className="rounded-xl border border-[#E4E2DA] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-sm">
                      <span className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md bg-[#0C3F30] px-1.5 text-xs font-bold text-white">
                        {q.number}
                      </span>
                      <span className="font-medium text-[#1F2A26] pt-0.5">
                        {q.prompt}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleFlag(q.id)}
                      aria-label={t("flagQuestion", { number: q.number })}
                      aria-pressed={isFlagged}
                      title={t("flagQuestion", { number: q.number })}
                      className={cn(
                        "inline-flex h-9 w-9 items-center justify-center rounded-lg border shrink-0 cursor-pointer transition-colors",
                        isFlagged
                          ? "border-[#C8A64B] bg-[#FBF3DC] text-[#7D6117]"
                          : "border-[#E4E2DA] text-[#5A625E] hover:bg-[#F5F4EF]"
                      )}
                    >
                      <Flag className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {useSelect && choiceOptions.length > 0 ? (
                    <select
                      aria-label={`Question ${q.number}`}
                      data-question-number={q.number}
                      value={val}
                      onChange={(e) => onAnswerChange(q.id, e.target.value)}
                      className="h-10 w-full sm:w-72 rounded-lg border border-[#E4E2DA] bg-white px-3 text-sm text-[#1F2A26] focus:outline-none focus:ring-2 focus:ring-[#0C3F30]/30"
                    >
                      <option value="">{t("selectAnswerPlaceholder")}</option>
                      {choiceOptions.map((opt) => (
                        <option key={opt.label} value={opt.label}>
                          {opt.label}
                          {opt.text && opt.text !== opt.label
                            ? ` — ${opt.text}`
                            : ""}
                        </option>
                      ))}
                    </select>
                  ) : (group.type === "mcq_single" ||
                      group.type === "tfng" ||
                      group.type === "ynng") &&
                    choiceOptions.length > 0 ? (
                    <div
                      className={cn(
                        group.type === "mcq_single"
                          ? "space-y-1.5"
                          : "grid grid-cols-3 gap-2"
                      )}
                    >
                      {choiceOptions.map((opt) => {
                        const checked = val === opt.label;
                        const isTriChoice =
                          group.type === "tfng" || group.type === "ynng";
                        return (
                          <label
                            key={opt.label}
                            className={cn(
                              "cursor-pointer border transition-colors focus-within:ring-2 focus-within:ring-[#0C3F30]/60",
                              isTriChoice
                                ? cn(
                                    "flex items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-center text-xs font-semibold",
                                    checked
                                      ? "border-[#0C3F30] bg-white text-[#0C3F30] shadow-sm"
                                      : "border-[#E4E2DA] bg-[#F5F4EF]/60 text-[#1F2A26] hover:bg-[#F5F4EF]"
                                  )
                                : cn(
                                    "flex items-start gap-2.5 rounded-lg px-3 py-2 text-sm",
                                    checked
                                      ? "border-[#0C3F30] bg-[#DCEAE0]/45 font-medium"
                                      : "border-[#E4E2DA] hover:bg-[#F5F4EF]"
                                  )
                            )}
                          >
                            <input
                              type="radio"
                              name={`q-${q.id}`}
                              value={opt.label}
                              checked={checked}
                              onChange={() => onAnswerChange(q.id, opt.label)}
                              className={cn(
                                "h-4 w-4 shrink-0 accent-[#0C3F30]",
                                isTriChoice ? "sr-only" : "mt-0.5"
                              )}
                            />
                            <span>
                              {group.type === "mcq_single" && (
                                <strong className="text-[#0C3F30] mr-2">
                                  {opt.label}
                                </strong>
                              )}
                              {opt.text}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <input
                      type="text"
                      aria-label={`Question ${q.number}`}
                      data-question-number={q.number}
                      value={val}
                      onChange={(e) => onAnswerChange(q.id, e.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={t("typeAnswerPlaceholder")}
                      className="h-10 w-full sm:w-80 rounded-lg border border-[#E4E2DA] bg-white px-3 text-sm text-[#1F2A26] focus:outline-none focus:ring-2 focus:ring-[#0C3F30]/30"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
    </div>
  );
}
