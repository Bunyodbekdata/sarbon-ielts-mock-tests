"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { KeyRound, LockOpen, UserCheck, UserPlus, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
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

interface TeacherRow {
  id: string;
  loginId: string;
  fullName: string;
  email: string | null;
  status: string;
  isLocked: boolean;
  canUploadTests: boolean;
  groupIds: string[];
  groupNames: string[];
}

interface GroupOption {
  id: string;
  name: string;
}

export function TeacherManager({
  teachers,
  groups,
}: {
  teachers: TeacherRow[];
  groups: GroupOption[];
}) {
  const t = useTranslations();
  const router = useRouter();
  const { toast } = useToast();

  const [fullName, setFullName] = useState("");
  const [loginId, setLoginId] = useState("");
  const [email, setEmail] = useState("");
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [canUploadTests, setCanUploadTests] = useState(true);
  const [issuedCred, setIssuedCred] = useState<{
    loginId: string;
    fullName: string;
    code: string;
  } | null>(null);
  const [creating, setCreating] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "teacher",
          fullName,
          loginId: loginId.trim() || undefined,
          email: email.trim() || undefined,
          canUploadTests,
          groupIds: selectedGroups,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      setIssuedCred({
        loginId: json.loginId,
        fullName: fullName.trim(),
        code: json.activationCode,
      });
      setFullName("");
      setLoginId("");
      setEmail("");
      setSelectedGroups([]);
      toast(t("common.saved"), "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setCreating(false);
    }
  }

  async function patchTeacher(row: TeacherRow, payload: Record<string, unknown>) {
    try {
      const res = await fetch(`/api/admin/users/${row.id}`, {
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
        setIssuedCred({
          loginId: row.loginId,
          fullName: row.fullName,
          code: json.issuedCode,
        });
      }
      toast(t("common.saved"), "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    }
  }

  return (
    <div className="space-y-6">
      {issuedCred && (
        <Card className="border-[#C8A64B] bg-[#FBF3DC]/40">
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-2 text-sm">
            <div>
              <strong>{issuedCred.fullName}</strong>{" "}
              <span className="font-mono text-xs text-[#6B7570]">({issuedCred.loginId})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#6B7570]">{t("admin.oneTimeCode")}:</span>
              <code className="rounded bg-[#DCEAE0] px-2.5 py-1 font-mono font-bold text-[#0C3F30]">
                {issuedCred.code}
              </code>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t("admin.createTeacher")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="tc-name">Full Name</Label>
                <Input
                  id="tc-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label htmlFor="tc-id">Teacher ID (optional auto)</Label>
                <Input
                  id="tc-id"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="TCH-..."
                />
              </div>
              <div>
                <Label htmlFor="tc-email">Email (optional)</Label>
                <Input
                  id="tc-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
            {groups.length > 0 && (
              <div>
                <Label>{t("nav.allGroups")}</Label>
                <div className="flex flex-wrap gap-2">
                  {groups.map((g) => {
                    const checked = selectedGroups.includes(g.id);
                    return (
                      <label
                        key={g.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E2DA] px-2.5 py-1.5 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedGroups((prev) =>
                              checked ? prev.filter((x) => x !== g.id) : [...prev, g.id]
                            )
                          }
                          className="accent-[#0C3F30]"
                        />
                        {g.name}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={canUploadTests}
                  onChange={(e) => setCanUploadTests(e.target.checked)}
                  className="h-4 w-4 accent-[#0C3F30]"
                />
                Allow uploading new examination tests
              </label>
              <Button type="submit" disabled={creating}>
                <UserPlus className="h-4 w-4" />
                {t("admin.createTeacher")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {t("nav.teachers")} ({teachers.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>{t("nav.teachers")}</TableHead>
                <TableHead>{t("nav.allGroups")}</TableHead>
                <TableHead>Upload Permission</TableHead>
                <TableHead>{t("common.status")}</TableHead>
                <TableHead className="text-right">{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {teachers.map((tc) => (
                <TableRow key={tc.id}>
                  <TableCell className="font-mono text-xs">{tc.loginId}</TableCell>
                  <TableCell className="font-medium">{tc.fullName}</TableCell>
                  <TableCell className="text-xs text-[#6B7570]">
                    {tc.groupNames.join(", ") || "—"}
                  </TableCell>
                  <TableCell>
                    <button
                      type="button"
                      onClick={() =>
                        void patchTeacher(tc, { canUploadTests: !tc.canUploadTests })
                      }
                      className="text-xs font-medium text-[#0C3F30] hover:underline cursor-pointer"
                    >
                      {tc.canUploadTests ? "Enabled" : "Disabled"}
                    </button>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        tc.status === "active"
                          ? "sage"
                          : tc.status === "pending_activation"
                            ? "gold"
                            : "muted"
                      }
                    >
                      {t(`status.${tc.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void patchTeacher(tc, { issueCode: "password_reset" })}
                        title={t("admin.issueResetCode")}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                      </Button>
                      {tc.isLocked && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void patchTeacher(tc, { unlock: true })}
                        >
                          <LockOpen className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className={
                          tc.status === "deactivated"
                            ? "hover:border-emerald-200 hover:bg-emerald-50"
                            : "hover:border-red-200 hover:bg-red-50"
                        }
                        onClick={() =>
                          void patchTeacher(tc, {
                            status: tc.status === "deactivated" ? "active" : "deactivated",
                          })
                        }
                        title={
                          tc.status === "deactivated"
                            ? t("admin.reactivate")
                            : t("admin.deactivate")
                        }
                      >
                        {tc.status === "deactivated" ? (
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
