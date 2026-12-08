"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";

interface AttemptChoice {
  attemptId: string;
  studentName: string;
  studentLoginId: string;
  testTitle: string;
  module: string;
}

interface FeedbackRow {
  id: string;
  attemptId: string;
  studentName: string;
  studentLoginId: string;
  testTitle: string;
  module: string;
  body: string;
  published: boolean;
  canEdit: boolean;
  updatedAt: number;
}

export function FeedbackManager({
  recentAttempts,
  feedbackList,
  locale,
}: {
  recentAttempts: AttemptChoice[];
  feedbackList: FeedbackRow[];
  locale: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const { toast } = useToast();

  const [selectedAttempt, setSelectedAttempt] = useState(
    recentAttempts[0]?.attemptId ?? ""
  );
  const [body, setBody] = useState("");
  const [published, setPublished] = useState(true);
  const [saving, setSaving] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAttempt || !body.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId: selectedAttempt, body, published }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      setBody("");
      toast(t("common.saved"), "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(item: FeedbackRow) {
    try {
      const res = await fetch(`/api/feedback/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: !item.published }),
      });
      if (!res.ok) {
        toast(t("common.errorGeneric"), "error");
        return;
      }
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/feedback/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast(t("common.errorGeneric"), "error");
        return;
      }
      toast(t("common.saved"), "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("teacher.addFeedback")}</CardTitle>
        </CardHeader>
        <CardContent>
          {recentAttempts.length === 0 ? (
            <p className="text-sm text-[#6B7570]">{t("common.noData")}</p>
          ) : (
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <Label htmlFor="fb-attempt">Submission</Label>
                <Select
                  id="fb-attempt"
                  value={selectedAttempt}
                  onChange={(e) => setSelectedAttempt(e.target.value)}
                >
                  {recentAttempts.map((a) => (
                    <option key={a.attemptId} value={a.attemptId}>
                      {a.studentName} ({a.studentLoginId}) — {a.testTitle} [
                      {t(`modules.${a.module}`)}]
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="fb-body">{t("teacher.comments")}</Label>
                <Textarea
                  id="fb-body"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={3}
                  required
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm text-[#1F2A26] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={published}
                    onChange={(e) => setPublished(e.target.checked)}
                    className="h-4 w-4 accent-[#0C3F30]"
                  />
                  {t("teacher.published")}
                </label>
                <Button type="submit" disabled={saving}>
                  <Plus className="h-4 w-4" />
                  {t("common.save")}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("nav.feedback")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {feedbackList.length === 0 ? (
            <p className="text-sm text-[#6B7570]">{t("common.noData")}</p>
          ) : (
            feedbackList.map((fb) => (
              <div
                key={fb.id}
                className="rounded-xl border border-[#E4E2DA] bg-white p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold text-sm text-[#1F2A26]">
                      {fb.studentName}
                    </span>
                    <span className="text-xs text-[#6B7570]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-[#6B7570] font-mono">
                      {fb.studentLoginId}
                    </span>
                    <span className="text-xs text-[#6B7570]" aria-hidden="true">
                      •
                    </span>
                    <span className="text-xs text-[#6B7570]">{fb.testTitle}</span>
                    <Badge variant="muted">{t(`modules.${fb.module}`)}</Badge>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant={fb.published ? "sage" : "muted"}>
                      {fb.published ? t("teacher.published") : t("teacher.draft")}
                    </Badge>
                    <span className="text-xs text-[#6B7570] tabular-nums whitespace-nowrap">
                      {formatDate(fb.updatedAt, locale)}
                    </span>
                  </div>
                </div>
                <p className="text-sm text-[#1F2A26] whitespace-pre-wrap">{fb.body}</p>
                {fb.canEdit && (
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void togglePublish(fb)}
                    >
                      {fb.published ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" /> {t("teacher.unpublish")}
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" /> {t("common.publish")}
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleDelete(fb.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-600" />
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
