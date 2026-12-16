"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface GroupMetricRow {
  groupId: string;
  groupName: string;
  listeningAvg: number;
  readingAvg: number;
  writingAvg: number;
  speakingAvg: number;
  overallAvg: number;
}

interface TrendPoint {
  date: string;
  averageBand: number;
  submissions: number;
}

export function GroupAnalyticsCharts({
  groupMetrics,
  trend,
}: {
  groupMetrics: GroupMetricRow[];
  trend: TrendPoint[];
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="sarbon-card p-5">
        <div className="text-sm font-semibold text-[var(--text-ink)] mb-3">
          Module Averages by Group
        </div>
        {groupMetrics.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)] py-12 text-center">
            No group data yet.
          </p>
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={groupMetrics}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis
                  dataKey="groupName"
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  stroke="var(--border-subtle)"
                />
                <YAxis
                  domain={[0, 9]}
                  ticks={[0, 3, 4, 5, 6, 7, 8, 9]}
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  stroke="var(--border-subtle)"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--bg-card)",
                    borderRadius: "10px",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-ink)",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar
                  dataKey="listeningAvg"
                  name="Listening"
                  fill="var(--brand-cta)"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="readingAvg"
                  name="Reading"
                  fill="#2E7D62"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="writingAvg"
                  name="Writing"
                  fill="var(--brand-primary)"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="speakingAvg"
                  name="Speaking"
                  fill="var(--text-muted)"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="sarbon-card p-5">
        <div className="text-sm font-semibold text-[var(--text-ink)] mb-3">
          Cohort Band Progression
        </div>
        {trend.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)] py-12 text-center">
            No scored submissions yet.
          </p>
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={trend}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  stroke="var(--border-subtle)"
                />
                <YAxis
                  domain={[0, 9]}
                  ticks={[0, 3, 4, 5, 6, 7, 8, 9]}
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  stroke="var(--border-subtle)"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--bg-card)",
                    borderRadius: "10px",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-ink)",
                    fontSize: "12px",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="averageBand"
                  name="Average Band"
                  stroke="var(--brand-primary)"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "var(--brand-primary)", stroke: "var(--bg-card)", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
