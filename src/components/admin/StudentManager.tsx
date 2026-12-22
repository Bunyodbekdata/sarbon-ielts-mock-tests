"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  KeyRound,
  LockOpen,
  MessageCircle,
  Phone,
  Send,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from "lucide-react";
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
import { cn, formatDateTime } from "@/lib/utils";

interface StudentRow {
  id: string;
  loginId: string;
  fullName: string;
  email: string | null;
  status: string;
  isLocked: boolean;
  targetBand: number;
  phone: string;
  groupIds: string[];
  groupNames: string[];
  teacherIds: string[];
  teacherNames: string[];
}

interface GroupOption {
  id: string;
  name: string;
  level: string;
  teacherIds: string[];
  teacherNames: string[];
}

interface TeacherOption {
  id: string;
  loginId: string;
  fullName: string;
  groupIds: string[];
}

interface RegistrationRequestRow {
  id: string;
  fullName: string;
  phone: string;
  phoneNormalized: string;
  teacherId: string | null;
  teacherName: string | null;
  groupId: string;
  groupName: string;
  status: "pending" | "approved" | "rejected";
  rejectionReason: string | null;
  createdUserId: string | null;
  createdLoginId: string | null;
  reviewedByName: string | null;
  reviewedAt: number | null;
  createdAt: number;
}

interface IssuedCredential {
  loginId: string;
  fullName: string;
  secret: string;
  kind: "password" | "activation_code";
  contact?: string;
  groupName?: string;
}

export function StudentManager({
  students,
  groups,
  teachers,
  registrationRequests,
}: {
  students: StudentRow[];
  groups: GroupOption[];
  teachers: TeacherOption[];
  registrationRequests: RegistrationRequestRow[];
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const { toast } = useToast();

  // Registration Requests Approval Queue state
  const [reqTab, setReqTab] = useState<"pending" | "approved" | "rejected">("pending");
  const [reqOverrides, setReqOverrides] = useState<
    Record<
      string,
      { teacherId: string; groupId: string; loginId: string; password: string }
    >
  >({});
  const [processingReqId, setProcessingReqId] = useState<string | null>(null);

  // Filters for Students table
  const [search, setSearch] = useState("");
  const [filterTeacher, setFilterTeacher] = useState("");
  const [filterGroup, setFilterGroup] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");

  // Method 1: Create student form (Teacher -> Group + Direct Login & Password)
  const [fullName, setFullName] = useState("");
  const [loginId, setLoginId] = useState("");
  const [directPassword, setDirectPassword] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [targetBand, setTargetBand] = useState("7.0");
  const [selectedTeacherId, setSelectedTeacherId] = useState(teachers[0]?.id ?? "");
  const [groupId, setGroupId] = useState(() => {
    const tId = teachers[0]?.id;
    if (tId) {
      const m = groups.find((g) => g.teacherIds.includes(tId));
      if (m) return m.id;
    }
    return groups[0]?.id ?? "";
  });
  const [creating, setCreating] = useState(false);

  // Issued credentials / bulk import results
  const [latestCreds, setLatestCreds] = useState<IssuedCredential[]>([]);
  const [importErrors, setImportErrors] = useState<Array<{ row: number; message: string }>>([]);
  const [importing, setImporting] = useState(false);

  // Inline edit student
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState("7.0");
  const [editTeacherId, setEditTeacherId] = useState("");
  const [editGroupId, setEditGroupId] = useState("");
  const [editPassword, setEditPassword] = useState("");

  const pendingReqCount = useMemo(
    () => registrationRequests.filter((r) => r.status === "pending").length,
    [registrationRequests]
  );

  const visibleRequests = useMemo(
    () => registrationRequests.filter((r) => r.status === reqTab),
    [registrationRequests, reqTab]
  );

  const createGroupsForTeacher = useMemo(() => {
    if (!selectedTeacherId) return groups;
    const filteredByTeacher = groups.filter((g) =>
      g.teacherIds.includes(selectedTeacherId)
    );
    return filteredByTeacher.length > 0 ? filteredByTeacher : groups;
  }, [groups, selectedTeacherId]);

  const editGroupsForTeacher = useMemo(() => {
    if (!editTeacherId) return groups;
    const filteredByTeacher = groups.filter((g) =>
      g.teacherIds.includes(editTeacherId)
    );
    return filteredByTeacher.length > 0 ? filteredByTeacher : groups;
  }, [groups, editTeacherId]);

  const handleCreateTeacherChange = (nextTeacherId: string) => {
    setSelectedTeacherId(nextTeacherId);
    const matching = nextTeacherId
      ? groups.filter((g) => g.teacherIds.includes(nextTeacherId))
      : groups;
    const pool = matching.length > 0 ? matching : groups;
    if (!pool.some((g) => g.id === groupId)) {
      setGroupId(pool[0]?.id ?? "");
    }
  };

  const handleEditTeacherChange = (nextTeacherId: string) => {
    setEditTeacherId(nextTeacherId);
    const matching = nextTeacherId
      ? groups.filter((g) => g.teacherIds.includes(nextTeacherId))
      : groups;
    const pool = matching.length > 0 ? matching : groups;
    if (!pool.some((g) => g.id === editGroupId)) {
      setEditGroupId(pool[0]?.id ?? "");
    }
  };

  function getReqSelection(req: RegistrationRequestRow) {
    const ov = reqOverrides[req.id];
    const teacherId = ov ? ov.teacherId : (req.teacherId ?? "");
    const groupIdSel = ov ? ov.groupId : req.groupId;
    const loginIdVal = ov ? ov.loginId : "";
    const passwordVal = ov ? ov.password : "";
    return { teacherId, groupId: groupIdSel, loginId: loginIdVal, password: passwordVal };
  }

  function updateReqTeacher(req: RegistrationRequestRow, nextTeacherId: string) {
    const matching = nextTeacherId
      ? groups.filter((g) => g.teacherIds.includes(nextTeacherId))
      : groups;
    const pool = matching.length > 0 ? matching : groups;
    const cur = getReqSelection(req);
    const nextGroupId = pool.some((g) => g.id === cur.groupId)
      ? cur.groupId
      : (pool[0]?.id ?? req.groupId);
    setReqOverrides((prev) => ({
      ...prev,
      [req.id]: { ...cur, teacherId: nextTeacherId, groupId: nextGroupId },
    }));
  }

  function updateReqField(
    req: RegistrationRequestRow,
    patch: Partial<{ groupId: string; loginId: string; password: string }>
  ) {
    const cur = getReqSelection(req);
    setReqOverrides((prev) => ({
      ...prev,
      [req.id]: { ...cur, ...patch },
    }));
  }

  async function handleReviewRequest(
    req: RegistrationRequestRow,
    action: "approve" | "reject"
  ) {
    const sel = getReqSelection(req);
    if (action === "approve" && sel.password.trim() && sel.password.trim().length < 4) {
      toast(t("auth.regPasswordTooShort"), "error");
      return;
    }
    setProcessingReqId(req.id);
    try {
      const body =
        action === "approve"
          ? {
              action: "approve",
              teacherId: sel.teacherId || null,
              groupId: sel.groupId,
              loginId: sel.loginId.trim() || undefined,
              password: sel.password.trim() || undefined,
            }
          : {
              action: "reject",
            };
      const res = await fetch(`/api/admin/registration-requests/${req.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      if (action === "approve" && json.loginId) {
        setLatestCreds([
          {
            loginId: json.loginId,
            fullName: req.fullName,
            secret: json.plainPassword || sel.password.trim() || "—",
            kind: "password",
            contact: json.contact || req.phone,
            groupName: json.groupName || req.groupName,
          },
        ]);
      }
      toast(
        action === "approve"
          ? t("admin.requestApprovedToast", { name: req.fullName })
          : t("admin.requestRejectedToast", { name: req.fullName }),
        "success"
      );
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setProcessingReqId(null);
    }
  }

  function buildShareMessage(c: IssuedCredential): string {
    const siteUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/student/login`
        : "https://sarbon-ielts-mock-tests.vercel.app/student/login";
    return `Salom, ${c.fullName}! Sarbon IELTS Mock platformasiga kirish ma'lumotlaringiz:\nSayt: ${siteUrl}\nLogin: ${c.loginId}\nParol: ${c.secret}${c.groupName ? `\nGuruh: ${c.groupName}` : ""}`;
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (filterStatus !== "all" && s.status !== filterStatus) return false;
      if (filterTeacher && !s.teacherIds.includes(filterTeacher)) return false;
      if (filterGroup && !s.groupIds.includes(filterGroup)) return false;
      if (q) {
        const hay = `${s.fullName} ${s.loginId} ${s.phone} ${s.email ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, search, filterTeacher, filterGroup, filterStatus]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) return;
    if (directPassword.trim() && directPassword.trim().length < 4) {
      toast(t("auth.regPasswordTooShort"), "error");
      return;
    }
    setCreating(true);
    try {
      const tb = Number.parseFloat(targetBand);
      const pwd = directPassword.trim();
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "student",
          fullName,
          loginId: loginId.trim() || undefined,
          password: pwd || undefined,
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          targetBand: Number.isFinite(tb) ? tb : 7.0,
          groupIds: groupId ? [groupId] : [],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      setLatestCreds([
        {
          loginId: json.loginId,
          fullName: fullName.trim(),
          secret: json.directPasswordSet ? pwd : json.activationCode,
          kind: json.directPasswordSet ? "password" : "activation_code",
        },
      ]);
      setImportErrors([]);
      setFullName("");
      setLoginId("");
      setDirectPassword("");
      setEmail("");
      setPhone("");
      toast(t("common.saved"), "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setCreating(false);
    }
  }

  async function handleBulkImport(file: File) {
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/students/import", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      setLatestCreds(
        (json.created ?? []).map(
          (c: { loginId: string; fullName: string; activationCode: string }) => ({
            loginId: c.loginId,
            fullName: c.fullName,
            secret: c.activationCode,
            kind: "activation_code" as const,
          })
        )
      );
      setImportErrors(json.errors ?? []);
      toast(`Imported ${(json.created ?? []).length} students.`, "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setImporting(false);
    }
  }

  function downloadCredentialsCsv() {
    if (latestCreds.length === 0) return;
    const lines = ["Student ID,Full Name,Password or Activation Code,Type"];
    for (const c of latestCreds) {
      lines.push(
        `"${c.loginId}","${c.fullName.replace(/"/g, '""')}","${c.secret}","${c.kind}"`
      );
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sarbon-student-credentials.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function patchStudent(
    s: StudentRow,
    payload: Record<string, unknown>
  ) {
    try {
      const res = await fetch(`/api/admin/users/${s.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      if (json.issuedCode) {
        setLatestCreds([
          {
            loginId: s.loginId,
            fullName: s.fullName,
            secret: json.issuedCode,
            kind: "activation_code",
          },
        ]);
      } else if (typeof payload.password === "string" && payload.password.trim()) {
        setLatestCreds([
          {
            loginId: s.loginId,
            fullName: s.fullName,
            secret: payload.password.trim(),
            kind: "password",
          },
        ]);
      }
      setEditingId(null);
      setEditPassword("");
      toast(t("common.saved"), "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    }
  }

  return (
    <div className="space-y-6">
      {/* Method 2: Student Registration Requests Approval Queue */}
      <Card
        id="requests"
        className={cn(
          pendingReqCount > 0 &&
            "border-[var(--brand-cta)] border-b-[4px] border-b-[var(--brand-cta-lip)]"
        )}
      >
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--gold-soft-bg)] border border-[var(--gold-soft-border)] text-[var(--gold-soft-ink)]">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="flex items-center gap-2">
                {t("admin.registrationRequestsTitle")}
                {pendingReqCount > 0 && (
                  <Badge variant="gold">{pendingReqCount}</Badge>
                )}
              </CardTitle>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {t("admin.registrationRequestsSubtitle")}
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl border-2 border-[var(--border-subtle)] bg-[var(--bg-paper)] p-1 gap-1 self-start sm:self-auto">
            {(["pending", "approved", "rejected"] as const).map((tabKey) => {
              const count = registrationRequests.filter(
                (r) => r.status === tabKey
              ).length;
              return (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setReqTab(tabKey)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer",
                    reqTab === tabKey
                      ? "bg-[var(--bg-card)] text-[var(--soft-accent-ink)] shadow-xs"
                      : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                  )}
                >
                  {t(`admin.reqTab_${tabKey}`)} ({count})
                </button>
              );
            })}
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-2">
          {visibleRequests.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[var(--text-muted)]">
              {t("admin.noRegistrationRequests")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("nav.students")}</TableHead>
                  <TableHead>{t("auth.regContactLabel")}</TableHead>
                  <TableHead>{t("student.teacherLabel")}</TableHead>
                  <TableHead>{t("student.groupLabel")}</TableHead>
                  <TableHead>{t("admin.assignCredentialsCol")}</TableHead>
                  <TableHead className="text-right">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleRequests.map((req) => {
                  const sel = getReqSelection(req);
                  const reqGroupPool = sel.teacherId
                    ? (() => {
                        const m = groups.filter((g) =>
                          g.teacherIds.includes(sel.teacherId)
                        );
                        return m.length > 0 ? m : groups;
                      })()
                    : groups;
                  const busy = processingReqId === req.id;
                  const isTg = req.phone.trim().startsWith("@");
                  const tgHandle = isTg ? req.phone.trim().slice(1) : "";
                  return (
                    <TableRow key={req.id}>
                      <TableCell>
                        <div className="font-bold text-[var(--text-ink)]">
                          {req.fullName}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                          {formatDateTime(req.createdAt, locale)}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-[var(--text-ink)] whitespace-nowrap">
                        {isTg ? (
                          <a
                            href={`https://t.me/${tgHandle}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-[var(--soft-accent-ink)] hover:underline"
                          >
                            <Send className="h-3 w-3" />
                            {req.phone}
                            <ExternalLink className="h-2.5 w-2.5 opacity-70" />
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3 text-[var(--text-muted)]" />
                            {req.phone}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        {req.status === "pending" ? (
                          <Select
                            aria-label="Assign teacher"
                            value={sel.teacherId}
                            onChange={(e) => updateReqTeacher(req, e.target.value)}
                            className="h-8 text-xs w-36"
                          >
                            <option value="">{t("auth.regAllTeachers")}</option>
                            {teachers.map((tch) => (
                              <option key={tch.id} value={tch.id}>
                                {tch.fullName}
                              </option>
                            ))}
                          </Select>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">
                            {req.teacherName ?? "—"}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        {req.status === "pending" ? (
                          <Select
                            aria-label="Assign group"
                            value={sel.groupId}
                            onChange={(e) =>
                              updateReqField(req, { groupId: e.target.value })
                            }
                            className="h-8 text-xs w-36"
                          >
                            {reqGroupPool.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.name}
                              </option>
                            ))}
                          </Select>
                        ) : (
                          <Badge variant="sage">{req.groupName}</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {req.status === "pending" ? (
                          <div className="flex flex-col gap-1.5 min-w-[150px]">
                            <Input
                              aria-label="Assign Login ID"
                              value={sel.loginId}
                              onChange={(e) =>
                                updateReqField(req, { loginId: e.target.value })
                              }
                              placeholder={t("admin.reqLoginPlaceholder")}
                              className="h-7 text-xs"
                            />
                            <Input
                              aria-label="Assign Password"
                              value={sel.password}
                              onChange={(e) =>
                                updateReqField(req, { password: e.target.value })
                              }
                              placeholder={t("admin.reqPasswordPlaceholder")}
                              className="h-7 text-xs"
                            />
                          </div>
                        ) : (
                          <span className="font-mono text-xs text-[var(--text-muted)]">
                            {req.createdLoginId ?? "—"}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {req.status === "pending" ? (
                          <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                            <Button
                              size="sm"
                              variant="primary"
                              disabled={busy}
                              onClick={() => void handleReviewRequest(req, "approve")}
                            >
                              <Check className="h-3.5 w-3.5" />
                              {t("admin.approveRequest")}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              className="hover:border-red-300 hover:bg-red-50/60 hover:text-red-700"
                              onClick={() => void handleReviewRequest(req, "reject")}
                            >
                              <X className="h-3.5 w-3.5" />
                              {t("admin.rejectRequest")}
                            </Button>
                          </div>
                        ) : (
                          <Badge
                            variant={req.status === "approved" ? "sage" : "danger"}
                          >
                            {t(`admin.reqTab_${req.status}`)}
                          </Badge>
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

      {/* Credentials Banner */}
      {latestCreds.length > 0 && (
        <Card className="border-[var(--brand-cta)] bg-[var(--gold-soft-bg)]/50">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base text-[var(--soft-accent-ink)]">
              {latestCreds[0]?.kind === "password"
                ? t("admin.directCredentialsReady")
                : t("admin.oneTimeCode")}{" "}
              ({latestCreds.length})
            </CardTitle>
            <Button size="sm" variant="primary" onClick={downloadCredentialsCsv}>
              <Download className="h-3.5 w-3.5" />
              {t("admin.downloadCredentialsCsv")}
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {latestCreds.slice(0, 8).map((c) => {
              const isTg = Boolean(c.contact?.trim().startsWith("@"));
              const tgHandle = isTg ? c.contact!.trim().slice(1) : "";
              const shareText = buildShareMessage(c);
              return (
                <div
                  key={c.loginId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <div>
                      <strong className="text-[var(--text-ink)]">{c.fullName}</strong>{" "}
                      <span className="font-mono text-[var(--text-muted)]">
                        (Login: {c.loginId})
                      </span>
                    </div>
                    {c.contact && (
                      <div className="text-[11px] text-[var(--text-muted)] font-mono">
                        {c.contact}
                        {c.groupName ? ` • ${c.groupName}` : ""}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                      {c.kind === "password"
                        ? t("auth.passwordLabel")
                        : t("auth.activationCodeLabel")}
                      :
                    </span>
                    <code className="rounded bg-[var(--soft-accent-bg)] px-2 py-0.5 font-mono font-bold text-[var(--soft-accent-ink)]">
                      {c.secret}
                    </code>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        void navigator.clipboard?.writeText(shareText);
                        toast(t("admin.copiedCredentialsMessage"), "success");
                      }}
                    >
                      <Copy className="h-3 w-3" />
                      {t("admin.copyMessage")}
                    </Button>
                    {isTg && (
                      <a
                        href={`https://t.me/${tgHandle}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] bg-[var(--soft-accent-bg)] px-2.5 text-xs font-bold text-[var(--soft-accent-ink)] hover:opacity-90"
                      >
                        <Send className="h-3 w-3" />
                        Telegram
                      </a>
                    )}
                    {c.contact && !isTg && (
                      <a
                        href={`sms:${c.contact.replace(/\s+/g, "")}?body=${encodeURIComponent(shareText)}`}
                        className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-[var(--border-subtle)] bg-[var(--soft-accent-bg)] px-2.5 text-xs font-bold text-[var(--soft-accent-ink)] hover:opacity-90"
                      >
                        <MessageCircle className="h-3 w-3" />
                        SMS
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
            {importErrors.length > 0 && (
              <div className="text-xs text-red-700 pt-1">
                Row errors:{" "}
                {importErrors.map((e) => `#${e.row}: ${e.message}`).join("; ")}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Method 1: Admin Direct Student Creation (Teacher -> Group + Optional Direct Password) + Bulk Import */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t("admin.createStudent")}</CardTitle>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {t("admin.createStudentSubtitle")}
            </p>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreate}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <div className="sm:col-span-2">
                <Label htmlFor="st-name">{t("auth.regFullNameLabel")}</Label>
                <Input
                  id="st-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t("auth.regFullNamePlaceholder")}
                  required
                />
              </div>
              <div>
                <Label htmlFor="st-phone">{t("auth.regPhoneLabel")}</Label>
                <Input
                  id="st-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+998 90 123 45 67"
                />
              </div>

              <div>
                <Label htmlFor="st-teacher">{t("student.teacherLabel")}</Label>
                <Select
                  id="st-teacher"
                  value={selectedTeacherId}
                  onChange={(e) => handleCreateTeacherChange(e.target.value)}
                >
                  <option value="">{t("auth.regAllTeachers")}</option>
                  {teachers.map((tch) => (
                    <option key={tch.id} value={tch.id}>
                      {tch.fullName}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="st-group">{t("student.groupLabel")}</Label>
                <Select
                  id="st-group"
                  value={groupId}
                  onChange={(e) => setGroupId(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {createGroupsForTeacher.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                      {!selectedTeacherId && g.teacherNames.length > 0
                        ? ` — ${g.teacherNames[0]}`
                        : ""}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="st-band">{t("teacher.targetBand")}</Label>
                <Input
                  id="st-band"
                  type="number"
                  step="0.5"
                  min="0"
                  max="9"
                  value={targetBand}
                  onChange={(e) => setTargetBand(e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="st-id">{t("admin.studentLoginIdOptional")}</Label>
                <Input
                  id="st-id"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="SRB-2026-..."
                />
              </div>
              <div>
                <Label htmlFor="st-password">{t("admin.directPasswordOptional")}</Label>
                <Input
                  id="st-password"
                  type="text"
                  value={directPassword}
                  onChange={(e) => setDirectPassword(e.target.value)}
                  placeholder={t("admin.directPasswordPlaceholder")}
                />
              </div>
              <div>
                <Label htmlFor="st-email">Email (optional)</Label>
                <Input
                  id="st-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="sm:col-span-3 flex justify-end pt-1">
                <Button type="submit" variant="gold" disabled={creating}>
                  <UserPlus className="h-4 w-4" />
                  {t("admin.createStudent")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("admin.importStudents")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-[var(--text-muted)]">
              Upload an <code>.xlsx</code> or <code>.csv</code> file with columns:{" "}
              <code>fullName</code>, <code>group</code>, <code>targetBand</code>,{" "}
              <code>email</code>, <code>phone</code>.
            </p>
            <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--brand-primary)]/40 bg-[var(--bg-paper)] p-6 cursor-pointer hover:bg-[var(--soft-accent-bg)]/50 transition-colors">
              <FileUp className="h-6 w-6 text-[var(--soft-accent-ink)]" />
              <span className="text-sm font-bold text-[var(--soft-accent-ink)]">
                {importing ? t("common.loading") : "Choose .xlsx / .csv"}
              </span>
              <input
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="hidden"
                disabled={importing}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleBulkImport(f);
                }}
              />
            </label>
          </CardContent>
        </Card>
      </div>

      {/* Filter & Students Table */}
      <Card>
        <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <CardTitle>
            {t("nav.students")} ({filtered.length})
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("common.search")}
              className="w-44 h-9"
            />
            <Select
              value={filterTeacher}
              onChange={(e) => setFilterTeacher(e.target.value)}
              className="w-40 h-9"
            >
              <option value="">{t("auth.regAllTeachers")}</option>
              {teachers.map((tch) => (
                <option key={tch.id} value={tch.id}>
                  {tch.fullName}
                </option>
              ))}
            </Select>
            <Select
              value={filterGroup}
              onChange={(e) => setFilterGroup(e.target.value)}
              className="w-40 h-9"
            >
              <option value="">{t("common.all")} Groups</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
            <Select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-36 h-9"
            >
              <option value="all">{t("common.all")} Status</option>
              <option value="active">{t("status.active")}</option>
              <option value="pending_activation">{t("status.pending_activation")}</option>
              <option value="deactivated">{t("status.deactivated")}</option>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>{t("nav.students")}</TableHead>
                <TableHead>{t("student.teacherLabel")}</TableHead>
                <TableHead>{t("student.groupLabel")}</TableHead>
                <TableHead>{t("teacher.targetBand")}</TableHead>
                <TableHead>{t("common.status")}</TableHead>
                <TableHead className="text-right">{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-mono text-xs text-[var(--text-ink)]">
                    {s.loginId}
                  </TableCell>
                  <TableCell>
                    <div className="font-bold text-[var(--text-ink)]">
                      {s.fullName}
                    </div>
                    {s.phone && (
                      <div className="text-xs font-mono text-[var(--text-muted)]">
                        {s.phone}
                      </div>
                    )}
                    {s.email && (
                      <div className="text-xs text-[var(--text-muted)]">{s.email}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    {editingId === s.id ? (
                      <Select
                        value={editTeacherId}
                        onChange={(e) => handleEditTeacherChange(e.target.value)}
                        className="h-8 text-xs w-36"
                      >
                        <option value="">{t("auth.regAllTeachers")}</option>
                        {teachers.map((tch) => (
                          <option key={tch.id} value={tch.id}>
                            {tch.fullName}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <span className="text-xs text-[var(--text-muted)]">
                        {s.teacherNames.join(", ") || "—"}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {editingId === s.id ? (
                      <div className="space-y-1.5">
                        <Select
                          value={editGroupId}
                          onChange={(e) => setEditGroupId(e.target.value)}
                          className="h-8 text-xs w-36"
                        >
                          <option value="">Unassigned</option>
                          {editGroupsForTeacher.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name}
                            </option>
                          ))}
                        </Select>
                        <Input
                          type="text"
                          value={editPassword}
                          onChange={(e) => setEditPassword(e.target.value)}
                          placeholder={t("admin.newPasswordOptional")}
                          className="h-7 text-xs w-36"
                        />
                      </div>
                    ) : (
                      <span className="text-xs font-semibold text-[var(--soft-accent-ink)]">
                        {s.groupNames.join(", ") || "—"}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {editingId === s.id ? (
                      <Input
                        type="number"
                        step="0.5"
                        min="0"
                        max="9"
                        value={editTarget}
                        onChange={(e) => setEditTarget(e.target.value)}
                        className="h-8 w-20 text-xs"
                      />
                    ) : (
                      s.targetBand.toFixed(1)
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      <Badge
                        variant={
                          s.status === "active"
                            ? "sage"
                            : s.status === "pending_activation"
                              ? "gold"
                              : "muted"
                        }
                      >
                        {t(`status.${s.status}`)}
                      </Badge>
                      {s.isLocked && <Badge variant="danger">Locked</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                      {editingId === s.id ? (
                        <>
                          <Button
                            size="sm"
                            onClick={() => {
                              const payload: Record<string, unknown> = {
                                targetBand: Number.parseFloat(editTarget) || 7.0,
                                groupIds: editGroupId ? [editGroupId] : [],
                              };
                              if (editPassword.trim()) {
                                if (editPassword.trim().length < 4) {
                                  toast(t("auth.regPasswordTooShort"), "error");
                                  return;
                                }
                                payload.password = editPassword.trim();
                              }
                              void patchStudent(s, payload);
                            }}
                          >
                            {t("common.save")}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingId(null);
                              setEditPassword("");
                            }}
                          >
                            {t("common.cancel")}
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingId(s.id);
                            setEditTarget(String(s.targetBand));
                            setEditTeacherId(s.teacherIds[0] ?? "");
                            setEditGroupId(s.groupIds[0] ?? "");
                            setEditPassword("");
                          }}
                        >
                          {t("common.edit")}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void patchStudent(s, { issueCode: "password_reset" })
                        }
                        title={t("admin.issueResetCode")}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                      </Button>
                      {s.isLocked && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void patchStudent(s, { unlock: true })}
                          title={t("admin.unlockAccount")}
                        >
                          <LockOpen className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className={
                          s.status === "deactivated"
                            ? "hover:border-emerald-200 hover:bg-emerald-50"
                            : "hover:border-red-200 hover:bg-red-50"
                        }
                        onClick={() =>
                          void patchStudent(s, {
                            status:
                              s.status === "deactivated" ? "active" : "deactivated",
                          })
                        }
                        title={
                          s.status === "deactivated"
                            ? t("admin.reactivate")
                            : t("admin.deactivate")
                        }
                      >
                        {s.status === "deactivated" ? (
                          <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                        ) : (
                          <UserX className="h-3.5 w-3.5 text-red-600" />
                        )}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
