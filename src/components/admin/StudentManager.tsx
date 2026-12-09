"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Copy,
  Download,
  FileUp,
  KeyRound,
  LockOpen,
  UserCheck,
  UserPlus,
  UserX,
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
}

interface GroupOption {
  id: string;
  name: string;
  level: string;
}

interface IssuedCredential {
  loginId: string;
  fullName: string;
  code: string;
}

export function StudentManager({
  students,
  groups,
}: {
  students: StudentRow[];
  groups: GroupOption[];
}) {
  const t = useTranslations();
  const router = useRouter();
  const { toast } = useToast();

  // Filters
  const [search, setSearch] = useState("");
  const [filterGroup, setFilterGroup] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");

  // Create form
  const [fullName, setFullName] = useState("");
  const [loginId, setLoginId] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [targetBand, setTargetBand] = useState("7.0");
  const [groupId, setGroupId] = useState(groups[0]?.id ?? "");
  const [creating, setCreating] = useState(false);

  // Issued code / bulk import results
  const [latestCreds, setLatestCreds] = useState<IssuedCredential[]>([]);
  const [importErrors, setImportErrors] = useState<Array<{ row: number; message: string }>>([]);
  const [importing, setImporting] = useState(false);

  // Inline edit student
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState("7.0");
  const [editGroupId, setEditGroupId] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (filterStatus !== "all" && s.status !== filterStatus) return false;
      if (filterGroup && !s.groupIds.includes(filterGroup)) return false;
      if (q) {
        const hay = `${s.fullName} ${s.loginId} ${s.email ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, search, filterGroup, filterStatus]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) return;
    setCreating(true);
    try {
      const tb = Number.parseFloat(targetBand);
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "student",
          fullName,
          loginId: loginId.trim() || undefined,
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
      setLatestCreds([{ loginId: json.loginId, fullName: fullName.trim(), code: json.activationCode }]);
      setImportErrors([]);
      setFullName("");
      setLoginId("");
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
            code: c.activationCode,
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
    const lines = ["Student ID,Full Name,Activation Code"];
    for (const c of latestCreds) {
      lines.push(`"${c.loginId}","${c.fullName.replace(/"/g, '""')}","${c.code}"`);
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
          { loginId: s.loginId, fullName: s.fullName, code: json.issuedCode },
        ]);
      }
      setEditingId(null);
      toast(t("common.saved"), "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    }
  }

  return (
    <div className="space-y-6">
      {/* Credentials Banner */}
      {latestCreds.length > 0 && (
        <Card className="border-[#C8A64B] bg-[#FBF3DC]/40">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base text-[#0C3F30]">
              {t("admin.oneTimeCode")} ({latestCreds.length})
            </CardTitle>
            <Button size="sm" variant="primary" onClick={downloadCredentialsCsv}>
              <Download className="h-3.5 w-3.5" />
              {t("admin.downloadCredentialsCsv")}
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {latestCreds.slice(0, 8).map((c) => (
              <div
                key={c.loginId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E2DA] bg-white px-3 py-2 text-xs"
              >
                <div>
                  <strong className="text-[#1F2A26]">{c.fullName}</strong>{" "}
                  <span className="font-mono text-[#5A625E]">({c.loginId})</span>
                </div>
                <div className="flex items-center gap-2">
                  <code className="rounded bg-[#DCEAE0] px-2 py-0.5 font-mono font-bold text-[#0C3F30]">
                    {c.code}
                  </code>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard?.writeText(`${c.loginId} / ${c.code}`)}
                    className="text-[#5A625E] hover:text-[#0C3F30] cursor-pointer"
                    aria-label="Copy"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {importErrors.length > 0 && (
              <div className="text-xs text-red-700 pt-1">
                Row errors: {importErrors.map((e) => `#${e.row}: ${e.message}`).join("; ")}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Create + Bulk Import */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t("admin.createStudent")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <Label htmlFor="st-name">Full Name</Label>
                <Input
                  id="st-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label htmlFor="st-id">Student ID (optional auto)</Label>
                <Input
                  id="st-id"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="SRB-2026-..."
                />
              </div>
              <div>
                <Label htmlFor="st-group">{t("student.groupLabel")}</Label>
                <Select
                  id="st-group"
                  value={groupId}
                  onChange={(e) => setGroupId(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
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
                <Label htmlFor="st-phone">Phone (optional)</Label>
                <Input
                  id="st-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="st-email">Email (optional)</Label>
                <Input
                  id="st-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="flex items-end">
                <Button type="submit" disabled={creating} className="w-full">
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
            <p className="text-xs text-[#5A625E]">
              Upload an <code>.xlsx</code> or <code>.csv</code> file with columns: <code>fullName</code>,{" "}
              <code>group</code>, <code>targetBand</code>, <code>email</code>, <code>phone</code>.
            </p>
            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#0C3F30]/40 bg-[#F5F4EF]/60 p-6 cursor-pointer hover:bg-[#DCEAE0]/30">
              <FileUp className="h-6 w-6 text-[#0C3F30]" />
              <span className="text-sm font-medium text-[#0C3F30]">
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

      {/* Filter & Table */}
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
              className="w-48 h-9"
            />
            <Select
              value={filterGroup}
              onChange={(e) => setFilterGroup(e.target.value)}
              className="w-44 h-9"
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
                <TableHead>{t("student.groupLabel")}</TableHead>
                <TableHead>{t("teacher.targetBand")}</TableHead>
                <TableHead>{t("common.status")}</TableHead>
                <TableHead className="text-right">{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-mono text-xs">{s.loginId}</TableCell>
                  <TableCell>
                    <div className="font-medium">{s.fullName}</div>
                    {s.email && <div className="text-xs text-[#5A625E]">{s.email}</div>}
                  </TableCell>
                  <TableCell>
                    {editingId === s.id ? (
                      <Select
                        value={editGroupId}
                        onChange={(e) => setEditGroupId(e.target.value)}
                        className="h-8 text-xs w-40"
                      >
                        <option value="">Unassigned</option>
                        {groups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <span className="text-xs text-[#5A625E]">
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
                        <Button
                          size="sm"
                          onClick={() =>
                            void patchStudent(s, {
                              targetBand: Number.parseFloat(editTarget) || 7.0,
                              groupIds: editGroupId ? [editGroupId] : [],
                            })
                          }
                        >
                          {t("common.save")}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingId(s.id);
                            setEditTarget(String(s.targetBand));
                            setEditGroupId(s.groupIds[0] ?? "");
                          }}
                        >
                          {t("common.edit")}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void patchStudent(s, { issueCode: "password_reset" })}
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
                            status: s.status === "deactivated" ? "active" : "deactivated",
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
