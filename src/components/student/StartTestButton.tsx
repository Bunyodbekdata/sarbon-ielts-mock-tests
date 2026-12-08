"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function StartTestButton({
  assignmentId,
  label,
  disabled,
  variant = "primary",
  className,
  hideIcon = false,
}: {
  assignmentId: string;
  label: string;
  disabled?: boolean;
  variant?: "primary" | "gold" | "secondary";
  className?: string;
  hideIcon?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  async function handleStart() {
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
        body: JSON.stringify({ assignmentId, clientSessionId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Unable to start examination", "error");
        setLoading(false);
        return;
      }
      router.push(`/student/exam/${data.attemptId}`);
    } catch {
      toast("Network error while starting examination", "error");
      setLoading(false);
    }
  }

  return (
    <Button
      variant={variant}
      disabled={disabled || loading}
      onClick={handleStart}
      className={className}
      data-testid={`start-test-${assignmentId}`}
    >
      {!hideIcon && <Play className="h-3.5 w-3.5" />}
      {loading ? "..." : label}
    </Button>
  );
}
