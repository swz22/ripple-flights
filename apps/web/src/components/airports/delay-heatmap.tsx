"use client";

import { useMemo } from "react";
import { EChart } from "@/components/charts/echart";
import { TableView } from "@/components/charts/table-view";
import { number, percent } from "@/components/charts/theme";
import { useChartTheme } from "@/components/charts/use-chart-theme";
import { hourLabel } from "@/lib/analytics/data";
import type { HeatmapCell } from "@/lib/analytics/types";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * The run of hours to draw: from the first to the last hour with data on most days.
 * A lone midnight flight on Mondays would otherwise stretch the chart over empty
 * early-morning hours. Every cell is still in the table view.
 */
export function visibleHours(cells: HeatmapCell[], minDays = 4): number[] {
  const days = new Map<number, number>();
  for (const c of cells) days.set(c.hour, (days.get(c.hour) ?? 0) + 1);
  const busy = [...days].filter(([, n]) => n >= minDays).map(([h]) => h);
  if (busy.length === 0) return [];
  const lo = Math.min(...busy);
  const hi = Math.max(...busy);
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

/** Share of departures leaving 15+ min late, by weekday and scheduled hour. */
export function DelayHeatmap({ cells, airport }: { cells: HeatmapCell[]; airport: string }) {
  const theme = useChartTheme();
  const hours = useMemo(() => visibleHours(cells), [cells]);
  const max = Math.ceil(Math.max(...cells.map((c) => c.late_share)) * 10) / 10;

  const option = useMemo(
    () => ({
      animation: false,
      grid: { left: 40, right: 8, top: 4, bottom: 64 },
      tooltip: {
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.textPrimary, fontSize: 12 },
        formatter: (p: { data: [number, number, number, number] }) => {
          const [h, d, share, flights] = p.data;
          return `<b>${WEEKDAYS[d]} ${hourLabel(hours[h])}</b><br/>${percent(share)} of ${number(flights)} departures left late`;
        },
      },
      xAxis: {
        type: "category",
        data: hours.map(hourLabel),
        axisLine: { lineStyle: { color: theme.axis } },
        axisTick: { show: false },
        axisLabel: { color: theme.textSecondary, fontSize: 10, interval: 2 },
        splitArea: { show: false },
      },
      yAxis: {
        type: "category",
        data: WEEKDAYS,
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: theme.textSecondary, fontSize: 11 },
      },
      visualMap: {
        // Colour by the "% late" value (third number in each cell), not the flight count.
        dimension: 2,
        min: 0,
        max,
        calculable: false,
        orient: "horizontal",
        left: "center",
        bottom: 0,
        itemWidth: 10,
        itemHeight: 160,
        text: [`${percent(max)} late`, "0%"],
        // The label shown on the key while hovering a cell; without it ECharts rounds the
        // raw share (0.55) to a whole number and shows "1".
        formatter: (value: unknown) => percent(Number(value)),
        textStyle: { color: theme.textSecondary, fontSize: 11 },
        inRange: { color: theme.sequential },
      },
      series: [
        {
          type: "heatmap",
          data: cells
            .filter((c) => hours.includes(c.hour))
            .map((c) => [hours.indexOf(c.hour), c.weekday, c.late_share, c.flights]),
          // 2px gaps between cells, in the surface colour.
          itemStyle: { borderColor: theme.surface, borderWidth: 2, borderRadius: 3 },
          emphasis: { itemStyle: { borderColor: theme.textPrimary, borderWidth: 1 } },
        },
      ],
    }),
    [cells, hours, max, theme],
  );

  return (
    <>
      <EChart
        option={option}
        height={300}
        label={`Heatmap of how often ${airport} departures leave late, by weekday and hour`}
      />
      <TableView
        caption={`Share of ${airport} departures leaving 15+ minutes late, by weekday and scheduled hour`}
        columns={["Day", "Hour", "Departures", "Left late"]}
        rows={cells.map((c) => [
          WEEKDAYS[c.weekday],
          hourLabel(c.hour),
          number(c.flights),
          percent(c.late_share),
        ])}
      />
    </>
  );
}
