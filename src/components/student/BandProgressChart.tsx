"use client";

import React from "react";
import { useTranslations } from "next-intl";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

export interface BandProgressPoint {
  label: string;
  overall?: number | null;
  listening?: number | null;
  reading?: number | null;
  writing?: number | null;
  speaking?: number | null;
}

export function BandProgressChart({ data }: { data: BandProgressPoint[] }) {
  const tModules = useTranslations("modules");
  const tStudent = useTranslations("student");

  if (data.length === 0) return null;

  return (
    <div className="h-[280px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E4E2DA" />
          <XAxis
            dataKey="label"
            padding={{ left: 14, right: 14 }}
            tick={{ fontSize: 12, fill: "#5A625E" }}
            stroke="#E4E2DA"
          />
          <YAxis
            domain={[0, 9]}
            ticks={[0, 3, 4, 5, 6, 7, 8, 9]}
            tick={{ fontSize: 12, fill: "#5A625E" }}
            stroke="#E4E2DA"
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#E4E2DA",
              borderRadius: "10px",
              fontSize: "12px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "12px" }} />
          <Line
            type="monotone"
            dataKey="overall"
            name={tStudent("overall")}
            stroke="#0C3F30"
            strokeWidth={2.5}
            dot={{ r: 4 }}
            connectNulls
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="listening"
            name={tModules("listening")}
            stroke="#C8A64B"
            strokeWidth={2}
            dot={{ r: 3 }}
            connectNulls
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="reading"
            name={tModules("reading")}
            stroke="#2E7D62"
            strokeWidth={2}
            dot={{ r: 3 }}
            connectNulls
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="writing"
            name={tModules("writing")}
            stroke="#5A625E"
            strokeWidth={1.8}
            dot={{ r: 3 }}
            connectNulls
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="speaking"
            name={tModules("speaking")}
            stroke="#0F766E"
            strokeWidth={1.8}
            dot={{ r: 3 }}
            connectNulls
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
