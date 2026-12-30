"use client";

import { useMemo } from "react";
import { EChart } from "@/components/charts/echart";
import { TableView } from "@/components/charts/table-view";
import { percent } from "@/components/charts/theme";
import { useChartTheme } from "@/components/charts/use-chart-theme";

interface TrendLineProps {
  title: string;
  points: { label: string; value: number }[];
  /** The takeaway, read out to screen readers with the chart's name. */
  finding?: string;
}

/** One measure over time, on its own axis. */
export function TrendLine({ title, points, finding }: TrendLineProps) {
  const theme = useChartTheme();
  const last = points[points.length - 1];
  const option = useMemo(
    () => ({
      animation: false,
      grid: { left: 40, right: 48, top: 12, bottom: 28 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: theme.axis } },
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.textPrimary, fontSize: 12 },
        valueFormatter: (v: number) => percent(v, 1),
      },
      xAxis: {
        type: "category",
        data: points.map((p) => p.label),
        boundaryGap: false,
        axisLine: { lineStyle: { color: theme.axis } },
        axisTick: { show: false },
        axisLabel: { color: theme.textSecondary, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        min: 0,
        splitNumber: 3,
        axisLabel: {
          color: theme.textSecondary,
          fontSize: 11,
          formatter: (v: number) => percent(v),
        },
        splitLine: { lineStyle: { color: theme.grid } },
      },
      series: [
        {
          name: title,
          type: "line",
          data: points.map((p) => p.value),
          symbol: "circle",
          symbolSize: 8,
          lineStyle: { width: 2, color: theme.emphasis },
          itemStyle: { color: theme.emphasis, borderColor: theme.surface, borderWidth: 2 },
          // Label only the latest point; the axis and tooltip carry the rest.
          endLabel: {
            show: true,
            color: theme.textPrimary,
            fontSize: 11,
            // One decimal for small values, so 0.4% doesn't read as "0%".
            formatter: () => percent(last.value, last.value < 0.1 ? 1 : 0),
          },
        },
      ],
    }),
    [last, points, theme, title],
  );
  return (
    <>
      <EChart
        option={option}
        height={200}
        label={`Line chart: ${title} by month.${finding ? ` ${finding}` : ""}`}
      />
      <TableView
        caption={`${title} by month`}
        columns={["Month", title]}
        rows={points.map((p) => [p.label, percent(p.value, 1)])}
      />
    </>
  );
}
