"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function StartTestButton({
  assignmentId,
  testId,
  label,
  disabled,
  variant = "primary",
  className,
  hideIcon = false,
}: {
  assignmentId?: string;
  testId?: string;
  label: string;
  disabled?: boolean;
  variant?: "primary" | "gold" | "secondary";
  className?: string;
  hideIcon?: boolean;
}) {
  const router = useRouter();
  const t = useTranslations("student");
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  async function handleStart() {
    if (!assignmentId && !testId) return;
    setLoading(true);
    try {
      const key = "sarbon_client_session_id";
      let clientSessionId = window.sessionStorage.getItem(key);
      if (!clientSessionId) {
        clientSessionId = crypto.randomUUID();
        window.sessionStorage.setItem(key, clientSessionId);
      }

      const res = await fetch("/api/exam/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignmentId, testId, clientSessionId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || t("startExamError"), "error");
        setLoading(false);
        return;
      }
      router.push(`/student/exam/${data.attemptId}`);
    } catch {
      toast(t("startExamNetworkError"), "error");
      setLoading(false);
    }
  }

  return (
    <Button
      variant={variant}
      disabled={disabled || loading}
      onClick={handleStart}
      className={className}
      data-testid={`start-test-${assignmentId ?? testId ?? "unknown"}`}
    >
      {!hideIcon && <Play className="h-3.5 w-3.5" />}
      {loading ? "..." : label}
    </Button>
  );
}
