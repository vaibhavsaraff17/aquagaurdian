import React from 'react'
import {
	LineChart,
	Line,
	XAxis,
	YAxis,
	CartesianGrid,
	ResponsiveContainer,
	Tooltip,
	Area,
	AreaChart,
} from 'recharts'

import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from '@/components/ui/chart.jsx'

/**
 * Individual metric chart configurations
 */
const METRIC_CONFIGS = {
	ph: {
		label: 'pH Level',
		dataKey: 'ph',
		unit: '',
		color: '#3b82f6',
		gradientFrom: '#3b82f6',
		gradientTo: '#3b82f620',
		domain: [0, 14],
		ticks: [0, 3.5, 7, 10.5, 14],
		safeMin: 6.5,
		safeMax: 8.5,
		safeLabel: 'Safe: 6.5 – 8.5',
	},
	turbidity: {
		label: 'Turbidity',
		dataKey: 'turbidity',
		unit: ' NTU',
		color: '#06b6d4',
		gradientFrom: '#06b6d4',
		gradientTo: '#06b6d420',
		domain: [0, 50],
		ticks: [0, 10, 20, 30, 40, 50],
		safeMin: 0,
		safeMax: 5,
		safeLabel: 'Safe: < 5 NTU',
	},
	tds: {
		label: 'TDS',
		dataKey: 'tds',
		unit: ' ppm',
		color: '#f59e0b',
		gradientFrom: '#f59e0b',
		gradientTo: '#f59e0b20',
		domain: [0, 1000],
		ticks: [0, 250, 500, 750, 1000],
		safeMin: 0,
		safeMax: 500,
		safeLabel: 'Safe: < 500 ppm',
	},
	temperature: {
		label: 'Temperature',
		dataKey: 'temperature',
		unit: '°C',
		color: '#ef4444',
		gradientFrom: '#ef4444',
		gradientTo: '#ef444420',
		domain: [0, 60],
		ticks: [0, 15, 30, 45, 60],
		safeMin: 15,
		safeMax: 35,
		safeLabel: 'Safe: 15 – 35°C',
	},
}

/**
 * A single metric mini-chart with gradient area fill
 */
function MetricChart({ data, metricKey }) {
	const cfg = METRIC_CONFIGS[metricKey]
	if (!cfg) return null

	const id = `gradient-${metricKey}`
	const config = { [metricKey]: { label: cfg.label, color: cfg.color } }

	// Get latest value for the header
	const latest = data.length > 0 ? data[data.length - 1]?.[metricKey] : null
	const latestDisplay =
		latest != null && Number.isFinite(Number(latest))
			? `${Number(latest).toFixed(metricKey === 'tds' ? 0 : 1)}${cfg.unit}`
			: '--'

	return (
		<div className="rounded-xl border bg-white shadow-sm overflow-hidden">
			{/* Header */}
			<div className="flex items-center justify-between px-4 pt-4 pb-1">
				<div>
					<div className="text-xs font-medium text-gray-500 uppercase tracking-wide">
						{cfg.label}
					</div>
					<div className="text-xl font-bold text-gray-900 mt-0.5">
						{latestDisplay}
					</div>
				</div>
				<div
					className="text-[10px] font-medium px-2 py-0.5 rounded-full"
					style={{
						background: `${cfg.color}15`,
						color: cfg.color,
					}}
				>
					{cfg.safeLabel}
				</div>
			</div>

			{/* Chart */}
			<ChartContainer className="w-full h-36" config={config}>
				<AreaChart
					data={data}
					margin={{ left: 0, right: 0, top: 4, bottom: 0 }}
				>
					<defs>
						<linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0%" stopColor={cfg.gradientFrom} stopOpacity={0.35} />
							<stop offset="95%" stopColor={cfg.gradientTo} stopOpacity={0.05} />
						</linearGradient>
					</defs>
					<CartesianGrid
						strokeDasharray="3 3"
						stroke="#f1f5f9"
						vertical={false}
					/>
					<XAxis
						dataKey="time"
						tickMargin={4}
						tick={{ fontSize: 10, fill: '#94a3b8' }}
						axisLine={false}
						tickLine={false}
						interval="preserveStartEnd"
						minTickGap={40}
					/>
					<YAxis
						domain={cfg.domain}
						ticks={cfg.ticks}
						tickMargin={4}
						tick={{ fontSize: 10, fill: '#94a3b8' }}
						axisLine={false}
						tickLine={false}
						width={36}
					/>
					<ChartTooltip
						content={
							<ChartTooltipContent
								formatter={(value) =>
									`${Number(value).toFixed(metricKey === 'tds' ? 0 : 1)}${cfg.unit}`
								}
							/>
						}
					/>
					<Area
						type="monotone"
						dataKey={metricKey}
						stroke={cfg.color}
						strokeWidth={2}
						fill={`url(#${id})`}
						dot={false}
						activeDot={{ r: 3, strokeWidth: 2, fill: '#fff' }}
					/>
				</AreaChart>
			</ChartContainer>
		</div>
	)
}

/**
 * HistoricalChart — renders a 2×2 grid of individual metric area charts.
 * Expects pre-filtered data from the parent.
 *
 * Props:
 *   data: Array<{ time: string, ph, turbidity, tds, temperature }>
 */
export default function HistoricalChart({ data = [] }) {
	if (!data.length) {
		return (
			<div className="text-sm text-center text-gray-500 py-10">
				Collecting data…
			</div>
		)
	}

	return (
		<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
			<MetricChart data={data} metricKey="ph" />
			<MetricChart data={data} metricKey="turbidity" />
			<MetricChart data={data} metricKey="tds" />
			<MetricChart data={data} metricKey="temperature" />
		</div>
	)
}
