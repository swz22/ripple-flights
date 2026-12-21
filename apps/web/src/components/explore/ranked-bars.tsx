"use client";

import { useMemo } from "react";
import { EChart } from "@/components/charts/echart";
import { TableView } from "@/components/charts/table-view";
import { number, percent } from "@/components/charts/theme";
import { useChartTheme } from "@/components/charts/use-chart-theme";

interface RankedBarsProps {
  label: string;
  valueLabel: string;
  rows: { name: string; value: number; flights: number }[];
}

/** Ranked horizontal bars in one colour, each labelled with its value and sample size. */
export function RankedBars({ label, valueLabel, rows }: RankedBarsProps) {
  const theme = useChartTheme();
  const option = useMemo(
    () => ({
      animation: false,
      grid: { left: 92, right: 120, top: 4, bottom: 4 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.textPrimary, fontSize: 12 },
        formatter: (ps: { dataIndex: number }[]) => {
          const r = rows[ps[0].dataIndex];
          return `<b>${r.name}</b><br/>${valueLabel}: ${percent(r.value, 1)}<br/>${number(r.flights)} flights`;
        },
      },
      xAxis: { type: "value", show: false, min: 0, max: Math.max(...rows.map((r) => r.value)) },
      yAxis: {
        type: "category",
        inverse: true,
        data: rows.map((r) => r.name),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: theme.textSecondary, fontSize: 12 },
      },
      series: [
        {
          type: "bar",
          data: rows.map((r) => r.value),
          barWidth: 12,
          itemStyle: { color: theme.emphasis, borderRadius: [0, 4, 4, 0] },
          label: {
            show: true,
            position: "right",
            color: theme.textPrimary,
            fontSize: 11,
            formatter: (p: { dataIndex: number; value: number }) =>
              `${percent(p.value)}  {n|${number(rows[p.dataIndex].flights)} flights}`,
            rich: { n: { color: theme.textSecondary, fontSize: 10 } },
          },
        },
      ],
    }),
    [rows, theme, valueLabel],
  );
  return (
    <>
      <EChart option={option} height={rows.length * 30 + 8} label={label} />
      <TableView
        caption={label}
        columns={["Airline", valueLabel, "Flights"]}
        rows={rows.map((r) => [r.name, percent(r.value, 1), number(r.flights)])}
      />
    </>
  );
}
