"use client";

import React from "react";
import { useTranslations } from "next-intl";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface DailyStudyBarPoint {
  dateKey: string;
  minutes: number;
  mockMinutes: number;
  practiceMinutes: number;
  reviewMinutes: number;
  generalMinutes: number;
}

export function StudyTimeChart({ data }: { data: DailyStudyBarPoint[] }) {
  const t = useTranslations();

  const formatted = data.map((d) => ({
    ...d,
    label: d.dateKey.slice(5), // MM-DD
  }));

  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={formatted} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "var(--text-muted)" }}
            axisLine={{ stroke: "var(--border-subtle)" }}
          />
          <YAxis
            unit="m"
            allowDecimals={false}
            tick={{ fontSize: 11, fill: "var(--text-muted)" }}
            axisLine={{ stroke: "var(--border-subtle)" }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "var(--bg-card)",
              border: "2px solid var(--border-subtle)",
              borderRadius: "12px",
              fontSize: "12px",
              color: "var(--text-ink)",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "12px" }} />
          <Bar
            dataKey="mockMinutes"
            name={t("teacher.studyCatMock")}
            stackId="study"
            fill="#1D5B45"
            radius={[0, 0, 0, 0]}
          />
          <Bar
            dataKey="practiceMinutes"
            name={t("teacher.studyCatPractice")}
            stackId="study"
            fill="#E0A134"
            radius={[0, 0, 0, 0]}
          />
          <Bar
            dataKey="reviewMinutes"
            name={t("teacher.studyCatReview")}
            stackId="study"
            fill="#2E7D9B"
            radius={[0, 0, 0, 0]}
          />
          <Bar
            dataKey="generalMinutes"
            name={t("teacher.studyCatGeneral")}
            stackId="study"
            fill="#8C9A93"
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
