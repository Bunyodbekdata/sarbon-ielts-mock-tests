"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/input";

interface GroupOption {
  id: string;
  name: string;
}

export function ExportCenter({ groups }: { groups: GroupOption[] }) {
  const t = useTranslations();
  const [groupId, setGroupId] = useState("");

  const cards = [
    {
      type: "results",
      title: t("admin.exportResults"),
      desc: "Complete student examination results, raw scores, band scores, and submission timestamps.",
      supportsGroup: true,
    },
    {
      type: "students",
      title: t("admin.exportStudents"),
      desc: "Student directory with Sarbon IDs, emails, phone numbers, assigned groups, and target bands.",
      supportsGroup: true,
    },
    {
      type: "groups",
      title: t("admin.exportGroups"),
      desc: "Active and archived groups with assigned teachers and student counts.",
      supportsGroup: false,
    },
    {
      type: "logs",
      title: t("admin.exportLogs"),
      desc: "Platform audit trail showing user, assessment, scoring, and security events.",
      supportsGroup: false,
    },
  ];

  function buildUrl(type: string, format: "csv" | "xlsx", supportsGroup: boolean) {
    const params = new URLSearchParams({ type, format });
    if (supportsGroup && groupId) params.set("groupId", groupId);
    return `/api/admin/exports?${params.toString()}`;
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-end gap-4">
          <div className="sm:w-72">
            <Label htmlFor="exp-group">Optional Group Filter</Label>
            <Select
              id="exp-group"
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
            >
              <option value="">{t("common.all")} Groups</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cards.map((c) => (
          <Card key={c.type}>
            <CardHeader>
              <CardTitle>{c.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-[#6B7570]">{c.desc}</p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={buildUrl(c.type, "xlsx", c.supportsGroup)}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0C3F30] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#093226]"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  {t("common.exportXlsx")}
                </a>
                <a
                  href={buildUrl(c.type, "csv", c.supportsGroup)}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E4E2DA] bg-white px-3.5 py-2 text-xs font-medium text-[#1F2A26] hover:bg-[#F5F4EF]"
                >
                  <FileText className="h-4 w-4" />
                  <Download className="h-3.5 w-3.5" />
                  {t("common.exportCsv")}
                </a>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
