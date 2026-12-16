"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CalendarPlus, Trash2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";

interface TestOption {
  id: string;
  title: string;
  module: string;
  durationSeconds: number;
}

interface GroupOption {
  id: string;
  name: string;
  level: string;
}

interface StudentOption {
  id: string;
  fullName: string;
  loginId: string;
}

interface AssignmentRow {
  id: string;
  testId: string;
  testTitle: string;
  module: string;
  targetLabel: string;
  opensAt: number;
  closesAt: number;
  maxAttempts: number;
  attemptCount: number;
  submittedCount: number;
}

export function AssignmentManager({
  tests,
  groups,
  students,
  assignments,
  defaultOpensLocal,
  defaultClosesLocal,
  nowMs,
  locale,
}: {
  tests: TestOption[];
  groups: GroupOption[];
  students: StudentOption[];
  assignments: AssignmentRow[];
  defaultOpensLocal: string;
  defaultClosesLocal: string;
  nowMs: number;
  locale: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const { toast } = useToast();

  const [testId, setTestId] = useState(tests[0]?.id ?? "");
  const [targetType, setTargetType] = useState<"group" | "student">(
    groups.length > 0 ? "group" : "student"
  );
  const [groupId, setGroupId] = useState(groups[0]?.id ?? "");
  const [studentId, setStudentId] = useState(students[0]?.id ?? "");
  const [opensLocal, setOpensLocal] = useState(defaultOpensLocal);
  const [closesLocal, setClosesLocal] = useState(defaultClosesLocal);
  const [maxAttempts, setMaxAttempts] = useState("1");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editMax, setEditMax] = useState("1");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const opensAt = new Date(opensLocal).getTime();
    const closesAt = new Date(closesLocal).getTime();
    if (!Number.isFinite(opensAt) || !Number.isFinite(closesAt) || closesAt <= opensAt) {
      toast("Closing date must be after opening date.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const durMin = Number.parseInt(durationMinutes, 10);
      const res = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          testId,
          groupId: targetType === "group" ? groupId : null,
          studentId: targetType === "student" ? studentId : null,
          opensAt,
          closesAt,
          maxAttempts: Number.parseInt(maxAttempts, 10) || 1,
          durationOverrideSeconds:
            Number.isFinite(durMin) && durMin > 0 ? durMin * 60 : null,
        }),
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
      setSubmitting(false);
    }
  }

  async function handleSaveMax(id: string) {
    try {
      const res = await fetch(`/api/assignments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maxAttempts: Number.parseInt(editMax, 10) || 1,
        }),
      });
      if (!res.ok) {
        const json = await res.json();
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      setEditingId(null);
      toast(t("common.saved"), "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/assignments/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      toast(t("common.saved"), "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    }
  }

  const fmt = new Intl.DateTimeFormat(locale === "uz" ? "uz-UZ" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("teacher.createAssignment")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <Label htmlFor="asg-test">Published Test</Label>
              <Select
                id="asg-test"
                value={testId}
                onChange={(e) => setTestId(e.target.value)}
                required
              >
                {tests.map((test) => (
                  <option key={test.id} value={test.id}>
                    {test.title} ({t(`modules.${test.module}`)})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="asg-target-type">Assign To</Label>
              <Select
                id="asg-target-type"
                value={targetType}
                onChange={(e) =>
                  setTargetType(e.target.value as "group" | "student")
                }
              >
                {groups.length > 0 && <option value="group">Group</option>}
                {students.length > 0 && <option value="student">Individual Student</option>}
              </Select>
            </div>

            {targetType === "group" ? (
              <div>
                <Label htmlFor="asg-group">{t("student.groupLabel")}</Label>
                <Select
                  id="asg-group"
                  value={groupId}
                  onChange={(e) => setGroupId(e.target.value)}
                  required
                >
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.level})
                    </option>
                  ))}
                </Select>
              </div>
            ) : (
              <div>
                <Label htmlFor="asg-student">{t("nav.students")}</Label>
                <Select
                  id="asg-student"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  required
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.loginId})
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div>
              <Label htmlFor="asg-opens">{t("student.opensAt")}</Label>
              <Input
                id="asg-opens"
                type="datetime-local"
                value={opensLocal}
                onChange={(e) => setOpensLocal(e.target.value)}
                required
              />
            </div>

            <div>
              <Label htmlFor="asg-closes">{t("student.closesAt")}</Label>
              <Input
                id="asg-closes"
                type="datetime-local"
                value={closesLocal}
                onChange={(e) => setClosesLocal(e.target.value)}
                required
              />
            </div>

            <div>
              <Label htmlFor="asg-max">Max Attempts</Label>
              <Input
                id="asg-max"
                type="number"
                min="1"
                max="10"
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="asg-dur">Duration Override (min, optional)</Label>
              <Input
                id="asg-dur"
                type="number"
                min="1"
                max="240"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                placeholder="Default test duration"
              />
            </div>

            <div className="flex items-end">
              <Button
                type="submit"
                disabled={submitting || !testId}
                className="w-full md:w-auto"
              >
                <CalendarPlus className="h-4 w-4" />
                {t("teacher.assignTest")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("nav.assignments")}</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {assignments.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[#5A625E]">{t("common.noData")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("student.testName")}</TableHead>
                  <TableHead>{t("student.groupLabel")}</TableHead>
                  <TableHead>{t("student.opensAt")}</TableHead>
                  <TableHead>{t("student.closesAt")}</TableHead>
                  <TableHead>Attempts</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead className="text-right">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.map((a) => {
                  const state =
                    nowMs < a.opensAt
                      ? "scheduled"
                      : nowMs > a.closesAt
                        ? "archived"
                        : "available";
                  return (
                    <TableRow key={a.id}>
                      <TableCell>
                        <div className="font-medium text-[#1F2A26]">{a.testTitle}</div>
                        <div className="text-xs text-[#5A625E]">
                          {t(`modules.${a.module}`)}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">{a.targetLabel}</TableCell>
                      <TableCell className="text-xs text-[#5A625E] whitespace-nowrap tabular-nums">
                        {fmt.format(a.opensAt)}
                      </TableCell>
                      <TableCell className="text-xs text-[#5A625E] whitespace-nowrap tabular-nums">
                        {fmt.format(a.closesAt)}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        <div>
                          {a.submittedCount}/{a.attemptCount} submitted
                        </div>
                        {editingId === a.id ? (
                          <div className="flex items-center gap-1 mt-1">
                            <Input
                              type="number"
                              min="1"
                              max="10"
                              value={editMax}
                              onChange={(e) => setEditMax(e.target.value)}
                              className="h-7 w-16 text-xs"
                            />
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => void handleSaveMax(a.id)}
                            >
                              <Save className="h-3 w-3" />
                            </Button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(a.id);
                              setEditMax(String(a.maxAttempts));
                            }}
                            className="text-[#0C3F30] hover:underline cursor-pointer"
                          >
                            Max: {a.maxAttempts}
                          </button>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            state === "available"
                              ? "sage"
                              : state === "scheduled"
                                ? "gold"
                                : "muted"
                          }
                        >
                          {t(`status.${state}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {a.attemptCount === 0 && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={t("teacher.deleteAssignment")}
                            title={t("teacher.deleteAssignment")}
                            onClick={() => {
                              if (window.confirm(t("teacher.confirmDeleteAssignment"))) {
                                void handleDelete(a.id);
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-600" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
