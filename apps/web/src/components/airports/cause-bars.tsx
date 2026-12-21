"use client";

import { useMemo } from "react";
import { EChart } from "@/components/charts/echart";
import { TableView } from "@/components/charts/table-view";
import { percent } from "@/components/charts/theme";
import { useChartTheme } from "@/components/charts/use-chart-theme";
import { CAUSE_LABELS, type Cause } from "@/lib/analytics/types";

interface CauseBarsProps {
  airport: string;
  causes: Record<Cause, number>;
  national: Record<Cause, number>;
}

/** Ranked bars: this airport in the accent colour, the US average in gray beside it. */
export function CauseBars({ airport, causes, national }: CauseBarsProps) {
  const theme = useChartTheme();
  const order = (Object.keys(causes) as Cause[])
    .filter((c) => causes[c] >= 0.005 || national[c] >= 0.005)
    .sort((a, b) => causes[b] - causes[a]);

  const option = useMemo(() => {
    const bar = (name: string, color: string, values: number[], label: boolean) => ({
      name,
      type: "bar",
      data: values,
      barWidth: 10,
      barGap: "30%",
      itemStyle: { color, borderRadius: [0, 4, 4, 0] },
      // Only the airport's bars carry numbers; the US figures are in the tooltip and table.
      label: label
        ? {
            show: true,
            position: "right",
            color: theme.textPrimary,
            fontSize: 11,
            formatter: (p: { value: number }) => percent(p.value),
          }
        : { show: false },
    });
    return {
      animation: false,
      grid: { left: 140, right: 48, top: 28, bottom: 8 },
      legend: { show: false },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.textPrimary, fontSize: 12 },
        valueFormatter: (v: number) => percent(v, 1),
      },
      // Scale to the largest share (both series share it), leaving room for the labels.
      xAxis: {
        type: "value",
        show: false,
        min: 0,
        max: Math.max(...order.flatMap((c) => [causes[c], national[c]])) * 1.08,
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: order.map((c) => CAUSE_LABELS[c]),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: theme.textSecondary, fontSize: 12 },
      },
      series: [
        bar(
          airport,
          theme.emphasis,
          order.map((c) => causes[c]),
          true,
        ),
        bar(
          "US average",
          theme.context,
          order.map((c) => national[c]),
          false,
        ),
      ],
    };
  }, [airport, causes, national, order, theme]);

  return (
    <>
      <div className="flex items-center gap-4 text-xs text-muted" aria-hidden="true">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-sm" style={{ background: theme.emphasis }} />
          {airport}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-sm" style={{ background: theme.context }} />
          US average
        </span>
      </div>
      <EChart
        option={option}
        height={order.length * 40 + 36}
        label={`Bar chart of delay causes at ${airport} compared with the US average`}
      />
      <TableView
        caption={`Share of delay minutes by cause at ${airport} and across the US`}
        columns={["Cause", airport, "US average"]}
        rows={order.map((c) => [CAUSE_LABELS[c], percent(causes[c], 1), percent(national[c], 1)])}
      />
    </>
  );
}
