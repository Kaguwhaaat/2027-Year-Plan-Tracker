"use client";
import dynamic from "next/dynamic";
/** Recharts only loads on pages that draw a chart. */
export const TrendChart = dynamic(() => import("./charts").then((m) => m.TrendChart), { ssr: false, loading: () => <div className="hatch h-52" role="status" aria-label="Loading chart" /> });
