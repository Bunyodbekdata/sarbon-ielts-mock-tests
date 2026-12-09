"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Archive, CheckCircle2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function TestStatusActions({
  testId,
  status,
  canEdit,
  attemptCount,
  basePath = "/teacher/tests",
}: {
  testId: string;
  status: string;
  canEdit: boolean;
  attemptCount: number;
  basePath?: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  if (!canEdit) return null;

  async function updateStatus(nextStatus: "published" | "archived") {
    setBusy(true);
    try {
      const res = await fetch(`/api/tests/${testId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      toast(t("common.saved"), "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    try {
      const res = await fetch(`/api/tests/${testId}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      toast(t("common.saved"), "success");
      router.push(basePath);
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status !== "published" && (
        <Button
          size="sm"
          variant="primary"
          disabled={busy}
          onClick={() => void updateStatus("published")}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {t("teacher.publishTest")}
        </Button>
      )}
      {status !== "archived" && (
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void updateStatus("archived")}
        >
          <Archive className="h-3.5 w-3.5" />
          {t("teacher.archiveTest")}
        </Button>
      )}
      {status === "draft" && attemptCount === 0 && (
        <Button
          size="sm"
          variant="danger"
          disabled={busy}
          onClick={() => {
            if (window.confirm(t("teacher.confirmDeleteTest"))) {
              void handleDelete();
            }
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
          {t("common.delete")}
        </Button>
      )}
    </div>
  );
}
