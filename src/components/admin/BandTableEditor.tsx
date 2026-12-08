"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { validateBandTableRows } from "@/lib/scoring/bands";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";

interface BandTableRowItem {
  minRaw: number;
  maxRaw: number;
  band: number;
}

interface BandTableData {
  id: string;
  name: string;
  module: string;
  totalQuestions: number;
  notes: string | null;
  rows: Array<{ id: string; minRaw: number; maxRaw: number; band: number }>;
}

export function BandTableEditor({ tables }: { tables: BandTableData[] }) {
  const t = useTranslations();
  const router = useRouter();
  const { toast } = useToast();

  const [selectedId, setSelectedId] = useState(tables[0]?.id ?? "");
  const activeTable = useMemo(
    () => tables.find((tbl) => tbl.id === selectedId) ?? tables[0],
    [tables, selectedId]
  );

  const [rowsByTable, setRowsByTable] = useState<Record<string, BandTableRowItem[]>>(
    () => {
      const init: Record<string, BandTableRowItem[]> = {};
      for (const tbl of tables) {
        init[tbl.id] = tbl.rows.map((r) => ({
          minRaw: r.minRaw,
          maxRaw: r.maxRaw,
          band: r.band,
        }));
      }
      return init;
    }
  );
  const [saving, setSaving] = useState(false);
  const [rescoring, setRescoring] = useState(false);

  if (!activeTable) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-[#6B7570]">
          {t("common.noData")}
        </CardContent>
      </Card>
    );
  }

  const currentRows = rowsByTable[activeTable.id] ?? [];
  const validation = validateBandTableRows(currentRows, activeTable.totalQuestions);

  function updateCell(
    idx: number,
    field: keyof BandTableRowItem,
    val: string
  ) {
    const parsed = field === "band" ? Number.parseFloat(val) : Number.parseInt(val, 10);
    setRowsByTable((prev) => ({
      ...prev,
      [activeTable.id]: (prev[activeTable.id] ?? []).map((r, i) =>
        i === idx
          ? { ...r, [field]: Number.isFinite(parsed) ? parsed : 0 }
          : r
      ),
    }));
  }

  async function handleSave() {
    if (!validation.valid) {
      toast(validation.error, "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/scoring/${activeTable.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: currentRows }),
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
      setSaving(false);
    }
  }

  async function handleRescore() {
    setRescoring(true);
    try {
      const res = await fetch(`/api/admin/scoring/${activeTable.id}/rescore`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || t("common.errorGeneric"), "error");
        return;
      }
      toast(`Rescored ${json.rescoredAttempts} attempt(s).`, "success");
      router.refresh();
    } catch {
      toast(t("common.errorGeneric"), "error");
    } finally {
      setRescoring(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {tables.map((tbl) => (
          <Button
            key={tbl.id}
            type="button"
            variant={tbl.id === activeTable.id ? "primary" : "outline"}
            onClick={() => setSelectedId(tbl.id)}
          >
            {tbl.name}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>{activeTable.name}</CardTitle>
            <p className="text-xs text-[#6B7570] mt-1">
              Total questions: {activeTable.totalQuestions} •{" "}
              {validation.valid ? (
                <span className="text-emerald-700 font-medium">
                  Coverage 0–{activeTable.totalQuestions} valid
                </span>
              ) : (
                <span className="text-red-600 font-medium">{validation.error}</span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={rescoring}
              onClick={() => void handleRescore()}
            >
              <RefreshCw className={`h-4 w-4 ${rescoring ? "animate-spin" : ""}`} />
              {t("admin.rescoreAttempts")}
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={saving || !validation.valid}
              onClick={() => void handleSave()}
            >
              <Save className="h-4 w-4" />
              {t("admin.saveBandTable")}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Min Raw Score</TableHead>
                <TableHead>Max Raw Score</TableHead>
                <TableHead>IELTS Band (0–9)</TableHead>
                <TableHead className="text-right">{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {currentRows.map((row, idx) => (
                <TableRow key={idx}>
                  <TableCell>
                    <Input
                      type="number"
                      min="0"
                      max={activeTable.totalQuestions}
                      value={row.minRaw}
                      onChange={(e) => updateCell(idx, "minRaw", e.target.value)}
                      className="w-28 h-8"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min="0"
                      max={activeTable.totalQuestions}
                      value={row.maxRaw}
                      onChange={(e) => updateCell(idx, "maxRaw", e.target.value)}
                      className="w-28 h-8"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      step="0.5"
                      min="0"
                      max="9"
                      value={row.band}
                      onChange={(e) => updateCell(idx, "band", e.target.value)}
                      className="w-28 h-8 font-semibold"
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setRowsByTable((prev) => ({
                          ...prev,
                          [activeTable.id]: (prev[activeTable.id] ?? []).filter(
                            (_, i) => i !== idx
                          ),
                        }))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-600" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setRowsByTable((prev) => ({
                ...prev,
                [activeTable.id]: [
                  ...(prev[activeTable.id] ?? []),
                  { minRaw: 0, maxRaw: 0, band: 0 },
                ],
              }))
            }
          >
            <Plus className="h-4 w-4" /> Add Range Row
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
