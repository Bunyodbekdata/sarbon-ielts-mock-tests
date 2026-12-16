"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import { cn } from "@/lib/utils";

export interface BandProgressPoint {
  label: string;
  overall?: number | null;
  listening?: number | null;
  reading?: number | null;
  writing?: number | null;
  speaking?: number | null;
}

type SeriesFilter = "overall" | "listening" | "reading" | "writing" | "speaking";

export function BandProgressChart({
  data,
  targetBand,
}: {
  data: BandProgressPoint[];
  targetBand?: number;
}) {
  const tModules = useTranslations("modules");
  const tStudent = useTranslations("student");

  const initialSeries: SeriesFilter = (() => {
    const order: SeriesFilter[] = [
      "overall",
      "listening",
      "reading",
      "writing",
      "speaking",
    ];
    for (const key of order) {
      if (data.some((d) => typeof d[key] === "number")) {
        return key;
      }
    }
    return "overall";
  })();

  const [series, setSeries] = useState<SeriesFilter>(initialSeries);

  if (data.length === 0) return null;

  const hasSeriesData = data.some((d) => typeof d[series] === "number");

  const filterButtons: Array<{ key: SeriesFilter; shortLabel: string; name: string; color: string }> = [
    { key: "overall", shortLabel: tStudent("profileFilterOverall"), name: tStudent("overall"), color: "#0C3F30" },
    { key: "listening", shortLabel: "L", name: tModules("listening"), color: "#C8A64B" },
    { key: "reading", shortLabel: "R", name: tModules("reading"), color: "#2E7D62" },
    { key: "writing", shortLabel: "W", name: tModules("writing"), color: "#4B5563" },
    { key: "speaking", shortLabel: "S", name: tModules("speaking"), color: "#0F766E" },
  ];

  const activeConfig =
    filterButtons.find((f) => f.key === series) ?? filterButtons[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-medium text-[var(--text-muted)]">
          {activeConfig.name}
        </div>
        <div
          className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-canvas)] p-1 border border-[var(--border-subtle)]"
          role="group"
          aria-label="Chart module filter"
        >
          {filterButtons.map((btn) => {
            const active = series === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                onClick={() => setSeries(btn.key)}
                aria-pressed={active}
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                  active
                    ? "bg-[var(--brand-primary)] text-[var(--brand-primary-text)] shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                )}
              >
                {btn.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {!hasSeriesData ? (
        <div className="flex h-[260px] items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-paper)] px-6 text-center text-sm text-[var(--text-muted)]">
          {tStudent("noExamsYet")}
        </div>
      ) : (
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data}
              margin={{ top: 14, right: 18, left: -12, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
              <XAxis
                dataKey="label"
                padding={{ left: 16, right: 16 }}
                tick={{ fontSize: 12, fill: "var(--text-muted)" }}
                stroke="var(--border-subtle)"
              />
              <YAxis
                domain={[0, 9]}
                ticks={[0, 3, 4, 5, 6, 7, 8, 9]}
                tick={{ fontSize: 12, fill: "var(--text-muted)" }}
                stroke="var(--border-subtle)"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-ink)",
                  borderRadius: "10px",
                  fontSize: "12px",
                  boxShadow: "var(--card-shadow)",
                }}
              />
              {typeof targetBand === "number" && targetBand > 0 && (
                <ReferenceLine
                  y={targetBand}
                  stroke="var(--brand-cta)"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                  label={{
                    value: `${tStudent("targetBandLabel")} ${targetBand.toFixed(1)}`,
                    position: "insideTopRight",
                    fill: "var(--gold-soft-ink)",
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
              )}
              <Line
                type="monotone"
                dataKey={activeConfig.key}
                name={activeConfig.name}
                stroke={activeConfig.key === "overall" ? "var(--brand-primary)" : activeConfig.color}
                strokeWidth={2.75}
                dot={{ r: 4.5, fill: activeConfig.key === "overall" ? "var(--brand-primary)" : activeConfig.color, strokeWidth: 2, stroke: "var(--bg-card)" }}
                activeDot={{ r: 6 }}
                connectNulls
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
