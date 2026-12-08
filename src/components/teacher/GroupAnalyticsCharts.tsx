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
        <div className="text-sm font-semibold text-[#1F2A26] mb-3">
          Module Averages by Group
        </div>
        {groupMetrics.length === 0 ? (
          <p className="text-sm text-[#6B7570] py-12 text-center">No group data yet.</p>
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={groupMetrics} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E2DA" />
                <XAxis dataKey="groupName" tick={{ fontSize: 11, fill: "#6B7570" }} stroke="#E4E2DA" />
                <YAxis domain={[0, 9]} ticks={[0, 3, 4, 5, 6, 7, 8, 9]} tick={{ fontSize: 11, fill: "#6B7570" }} stroke="#E4E2DA" />
                <Tooltip contentStyle={{ borderRadius: "10px", borderColor: "#E4E2DA", fontSize: "12px" }} />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="listeningAvg" name="Listening" fill="#C8A64B" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="readingAvg" name="Reading" fill="#2E7D62" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="writingAvg" name="Writing" fill="#0C3F30" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="speakingAvg" name="Speaking" fill="#6B7570" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="sarbon-card p-5">
        <div className="text-sm font-semibold text-[#1F2A26] mb-3">
          Cohort Band Progression
        </div>
        {trend.length === 0 ? (
          <p className="text-sm text-[#6B7570] py-12 text-center">No scored submissions yet.</p>
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E2DA" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#6B7570" }} stroke="#E4E2DA" />
                <YAxis domain={[0, 9]} ticks={[0, 3, 4, 5, 6, 7, 8, 9]} tick={{ fontSize: 11, fill: "#6B7570" }} stroke="#E4E2DA" />
                <Tooltip contentStyle={{ borderRadius: "10px", borderColor: "#E4E2DA", fontSize: "12px" }} />
                <Line type="monotone" dataKey="averageBand" name="Average Band" stroke="#0C3F30" strokeWidth={2.5} dot={{ r: 4 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
