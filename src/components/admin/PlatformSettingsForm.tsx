"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertTriangle, Save, Shield, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";

interface SafeSettings {
  lockout_threshold: number;
  lockout_minutes: number;
  ip_rate_limit: { maxAttempts: number; windowMinutes: number };
  session_hours_student_teacher: number;
  session_hours_admin: number;
  assessment_rounding: "nearest_half_up" | "down_to_half";
  writing_task2_weight: number;
  listening_review_seconds: number;
  default_durations: { reading: number; writing: number; speaking: number };
  timezone: string;
  enabled_locales: string[];
  default_locale: "en" | "uz";
  access_gate_enabled: boolean;
  hasAccessGateCode: boolean;
}

export function PlatformSettingsForm({
  initial,
  hasDemoData,
}: {
  initial: SafeSettings;
  hasDemoData: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const { toast } = useToast();

  const [lockoutThreshold, setLockoutThreshold] = useState(
    String(initial.lockout_threshold)
  );
  const [lockoutMinutes, setLockoutMinutes] = useState(
    String(initial.lockout_minutes)
  );
  const [ipMax, setIpMax] = useState(String(initial.ip_rate_limit.maxAttempts));
  const [ipWindow, setIpWindow] = useState(
    String(initial.ip_rate_limit.windowMinutes)
  );
  const [sessionStu, setSessionStu] = useState(
    String(initial.session_hours_student_teacher)
  );
  const [sessionAdm, setSessionAdm] = useState(
    String(initial.session_hours_admin)
  );
  const [rounding, setRounding] = useState<"nearest_half_up" | "down_to_half">(
    initial.assessment_rounding
  );
  const [task2Weight, setTask2Weight] = useState(
    String(initial.writing_task2_weight)
  );
  const [listeningReviewSec, setListeningReviewSec] = useState(
    String(initial.listening_review_seconds)
  );
  const [readingMin, setReadingMin] = useState(
    String(Math.round(initial.default_durations.reading / 60))
  );
  const [writingMin, setWritingMin] = useState(
    String(Math.round(initial.default_durations.writing / 60))
  );
  const [speakingMin, setSpeakingMin] = useState(
    String(Math.round(initial.default_durations.speaking / 60))
  );
  const [timezone, setTimezone] = useState(initial.timezone);
  const [defaultLocale, setDefaultLocale] = useState<"en" | "uz">(
    initial.default_locale
  );
  const [gateEnabled, setGateEnabled] = useState(initial.access_gate_enabled);
  const [newGateCode, setNewGateCode] = useState("");
  const [saving, setSaving] = useState(false);

  const [confirmPurge, setConfirmPurge] = useState(false);
  const [purging, setPurging] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lockout_threshold: Number.parseInt(lockoutThreshold, 10) || 5,
          lockout_minutes: Number.parseInt(lockoutMinutes, 10) || 15,
          ip_rate_limit: {
            maxAttempts: Number.parseInt(ipMax, 10) || 20,
            windowMinutes: Number.parseInt(ipWindow, 10) || 15,
          },
          session_hours_student_teacher: Number.parseInt(sessionStu, 10) || 168,
          session_hours_admin: Number.parseInt(sessionAdm, 10) || 8,
          assessment_rounding: rounding,
          writing_task2_weight: Number.parseFloat(task2Weight) || 2,
          listening_review_seconds:
            Number.parseInt(listeningReviewSec, 10) || 120,
          default_durations: {
            reading: (Number.parseInt(readingMin, 10) || 60) * 60,
            writing: (Number.parseInt(writingMin, 10) || 60) * 60,
            speaking: (Number.parseInt(speakingMin, 10) || 15) * 60,
          },
          timezone,
          default_locale: defaultLocale,
          enabled_locales: ["en", "uz"],
          access_gate_enabled: gateEnabled,
          newAccessGateCode: newGateCode.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      setNewGateCode("");
      toast(t("common.saved"), "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setSaving(false);
    }
  }

  async function handlePurgeDemo() {
    setPurging(true);
    try {
      const res = await fetch("/api/admin/purge-demo", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      setConfirmPurge(false);
      toast(
        `Purged ${json.deletedUsers} demo user(s) & ${json.deletedAttempts} attempt(s).`,
        "success"
      );
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setPurging(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#0C3F30]" />
              {t("admin.securitySettings")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label>Lockout Threshold (attempts)</Label>
              <Input
                type="number"
                min="1"
                max="50"
                value={lockoutThreshold}
                onChange={(e) => setLockoutThreshold(e.target.value)}
              />
            </div>
            <div>
              <Label>Lockout Duration (minutes)</Label>
              <Input
                type="number"
                min="1"
                max="1440"
                value={lockoutMinutes}
                onChange={(e) => setLockoutMinutes(e.target.value)}
              />
            </div>
            <div>
              <Label>IP Rate Limit (max attempts / window min)</Label>
              <div className="flex gap-2">
                <Input
                  type="number"
                  value={ipMax}
                  onChange={(e) => setIpMax(e.target.value)}
                />
                <Input
                  type="number"
                  value={ipWindow}
                  onChange={(e) => setIpWindow(e.target.value)}
                />
              </div>
            </div>
            <div>
              <Label>Student/Teacher Session (hours)</Label>
              <Input
                type="number"
                value={sessionStu}
                onChange={(e) => setSessionStu(e.target.value)}
              />
            </div>
            <div>
              <Label>Super Admin Session (hours)</Label>
              <Input
                type="number"
                value={sessionAdm}
                onChange={(e) => setSessionAdm(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>{t("admin.accessGateSetting")}</CardTitle>
            <Badge variant={gateEnabled ? "sage" : "muted"}>
              {gateEnabled ? "Enabled" : "Disabled"}
            </Badge>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer h-10">
              <input
                type="checkbox"
                checked={gateEnabled}
                onChange={(e) => setGateEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#0C3F30]"
              />
              Require center access code gateway (<code>/access</code>)
            </label>
            <div>
              <Label>
                Set / Rotate Access Code{" "}
                {initial.hasAccessGateCode ? "(configured)" : "(none set)"}
              </Label>
              <Input
                type="password"
                value={newGateCode}
                onChange={(e) => setNewGateCode(e.target.value)}
                placeholder={t("admin.accessCodePlaceholder")}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("admin.examSettings")}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label>Assessment Band Rounding</Label>
              <Select
                value={rounding}
                onChange={(e) =>
                  setRounding(
                    e.target.value as "nearest_half_up" | "down_to_half"
                  )
                }
              >
                <option value="nearest_half_up">Nearest Half Up (0.25 → 0.5)</option>
                <option value="down_to_half">Round Down to 0.5</option>
              </Select>
            </div>
            <div>
              <Label>Writing Task 2 Weight</Label>
              <Input
                type="number"
                step="0.5"
                min="1"
                max="4"
                value={task2Weight}
                onChange={(e) => setTask2Weight(e.target.value)}
              />
            </div>
            <div>
              <Label>Listening Review Seconds</Label>
              <Input
                type="number"
                min="0"
                max="600"
                value={listeningReviewSec}
                onChange={(e) => setListeningReviewSec(e.target.value)}
              />
            </div>
            <div>
              <Label>Default Reading (minutes)</Label>
              <Input
                type="number"
                value={readingMin}
                onChange={(e) => setReadingMin(e.target.value)}
              />
            </div>
            <div>
              <Label>Default Writing (minutes)</Label>
              <Input
                type="number"
                value={writingMin}
                onChange={(e) => setWritingMin(e.target.value)}
              />
            </div>
            <div>
              <Label>Default Speaking (minutes)</Label>
              <Input
                type="number"
                value={speakingMin}
                onChange={(e) => setSpeakingMin(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("admin.languageSettings")}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Default Platform Language</Label>
              <Select
                value={defaultLocale}
                onChange={(e) => setDefaultLocale(e.target.value as "en" | "uz")}
              >
                <option value="en">{t("common.english")}</option>
                <option value="uz">{t("common.uzbek")}</option>
              </Select>
            </div>
            <div>
              <Label>Timezone</Label>
              <Input
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            <Save className="h-4 w-4" />
            {t("common.save")}
          </Button>
        </div>
      </form>

      {/* Purge Demo Data */}
      <Card className="border-red-200 bg-red-50/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-red-800">
            <AlertTriangle className="h-4 w-4" />
            {t("admin.purgeDemoData")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-[#1F2A26]">
            {t("admin.confirmPurgeDemo")}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {!confirmPurge ? (
              <Button
                type="button"
                variant="danger"
                disabled={!hasDemoData}
                onClick={() => setConfirmPurge(true)}
              >
                <Trash2 className="h-4 w-4" />
                {hasDemoData ? t("admin.purgeDemoData") : "No demo data present"}
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="danger"
                  disabled={purging}
                  onClick={() => void handlePurgeDemo()}
                >
                  Confirm Permanent Purge
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConfirmPurge(false)}
                >
                  {t("common.cancel")}
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
