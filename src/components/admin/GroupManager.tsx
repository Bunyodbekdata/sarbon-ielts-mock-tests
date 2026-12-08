"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Layers, Plus, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";

interface UserOption {
  id: string;
  fullName: string;
  loginId: string;
}

interface GroupDataRow {
  id: string;
  name: string;
  level: string;
  status: string;
  teacherIds: string[];
  studentIds: string[];
  teachers: UserOption[];
  students: UserOption[];
}

export function GroupManager({
  groups,
  allTeachers,
  allStudents,
}: {
  groups: GroupDataRow[];
  allTeachers: UserOption[];
  allStudents: UserOption[];
}) {
  const t = useTranslations();
  const router = useRouter();
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [level, setLevel] = useState("IELTS Academic");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTeacherIds, setEditTeacherIds] = useState<string[]>([]);
  const [editStudentIds, setEditStudentIds] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/admin/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, level }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      setName("");
      toast(t("common.saved"), "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setCreating(false);
    }
  }

  async function saveMembership(groupId: string) {
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/groups/${groupId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherIds: editTeacherIds,
          studentIds: editStudentIds,
        }),
      });
      if (!res.ok) {
        toast(t("common.errorGeneric"), "error");
        return;
      }
      setEditingId(null);
      toast(t("common.saved"), "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("admin.createGroup")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="grp-name">Group Name</Label>
              <Input
                id="grp-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. IELTS Intensive B2"
                required
              />
            </div>
            <div>
              <Label htmlFor="grp-level">Level / Track</Label>
              <Input
                id="grp-level"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={creating} className="w-full sm:w-auto">
                <Plus className="h-4 w-4" />
                {t("admin.createGroup")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {groups.map((grp) => {
          const isEditing = editingId === grp.id;
          return (
            <Card key={grp.id}>
              <CardHeader className="flex flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-[#DCEAE0] text-[#0C3F30] flex items-center justify-center">
                    <Layers className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base">{grp.name}</CardTitle>
                    <p className="text-xs text-[#6B7570]">
                      {grp.level} • {grp.teachers.length} {t("nav.teachers")} •{" "}
                      {grp.students.length} {t("nav.students")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={grp.status === "active" ? "sage" : "muted"}>
                    {t(`status.${grp.status}`)}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (isEditing) {
                        setEditingId(null);
                      } else {
                        setEditingId(grp.id);
                        setEditTeacherIds(grp.teacherIds);
                        setEditStudentIds(grp.studentIds);
                      }
                    }}
                  >
                    {isEditing ? t("common.cancel") : t("common.edit")}
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {!isEditing ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div>
                      <div className="text-xs font-semibold uppercase text-[#6B7570] mb-1">
                        {t("nav.teachers")}
                      </div>
                      <div className="text-[#1F2A26]">
                        {grp.teachers.map((x) => `${x.fullName} (${x.loginId})`).join(", ") || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold uppercase text-[#6B7570] mb-1">
                        {t("nav.students")}
                      </div>
                      <div className="text-[#1F2A26]">
                        {grp.students.map((x) => `${x.fullName} (${x.loginId})`).join(", ") || "—"}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 border-t border-[#E4E2DA] pt-4">
                    <div>
                      <Label>{t("admin.assignTeachers")}</Label>
                      <div className="flex flex-wrap gap-2">
                        {allTeachers.map((tc) => {
                          const checked = editTeacherIds.includes(tc.id);
                          return (
                            <label
                              key={tc.id}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E2DA] px-2.5 py-1.5 text-xs cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setEditTeacherIds((prev) =>
                                    checked ? prev.filter((x) => x !== tc.id) : [...prev, tc.id]
                                  )
                                }
                                className="accent-[#0C3F30]"
                              />
                              {tc.fullName} ({tc.loginId})
                            </label>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <Label>{t("admin.assignStudents")}</Label>
                      <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-1">
                        {allStudents.map((st) => {
                          const checked = editStudentIds.includes(st.id);
                          return (
                            <label
                              key={st.id}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E2DA] px-2.5 py-1.5 text-xs cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setEditStudentIds((prev) =>
                                    checked ? prev.filter((x) => x !== st.id) : [...prev, st.id]
                                  )
                                }
                                className="accent-[#0C3F30]"
                              />
                              {st.fullName} ({st.loginId})
                            </label>
                          );
                        })}
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => void saveMembership(grp.id)}
                      >
                        <Save className="h-4 w-4" />
                        {t("common.save")}
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
