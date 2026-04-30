import React from 'react'
import { Button } from '@/components/ui/button.jsx'
import {
	LineChart,
	Line,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	Legend,
} from 'recharts'

import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
	ChartLegend,
	ChartLegendContent,
} from '@/components/ui/chart.jsx'

/**
 * HistoricalChart renders multi-series line chart for water metrics.
 * Props: data: Array<{ time: string, ph: number, turbidity: number, tds: number, temperature: number }>
 */
export default function HistoricalChart({ data = [] }) {
	// time ranges in minutes; 'ALL' shows everything
	const RANGES = [
		{ key: '1m', label: '1m', minutes: 1 },
		{ key: '6m', label: '6m', minutes: 6 },
		{ key: '15m', label: '15m', minutes: 15 },
		{ key: 'VTD', label: 'VTD', minutes: 60 * 24 }, // Visited/Today
		{ key: 'ALL', label: 'All', minutes: null },
	]

	const [range, setRange] = React.useState('6m')

	const filtered = React.useMemo(() => {
		if (!Array.isArray(data) || data.length === 0) return []
		const selected = RANGES.find(r => r.key === range)
		if (!selected || !selected.minutes) return data
		const cutoff = Date.now() - selected.minutes * 60 * 1000
		// Prefer 'ts' if present, fallback to latest N points as approximation
		const byTs = data[0] && typeof data[0].ts === 'number'
		const approxCount = Math.ceil((selected.minutes * 60) / 3) // ~3s sampling
		const out = byTs ? data.filter(d => d.ts >= cutoff) : data.slice(-approxCount)
		return out.length ? out : data.slice(-Math.min(5, data.length))
	}, [data, range])

		const config = {
			ph: { label: 'pH', color: '#3b82f6' },
			turbidity: { label: 'Turbidity', color: '#06b6d4' },
			tds: { label: 'TDS', color: '#f59e0b' },
			temperature: { label: 'Temperature', color: '#ef4444' },
		}

	return (
		<div className="w-full">
			{/* Range controls */}
			<div className="flex items-center justify-end pb-2">
				<div className="bg-muted text-muted-foreground rounded-lg p-[3px] flex gap-1 overflow-x-auto no-scrollbar">
					{RANGES.map(r => (
						<Button
							key={r.key}
							variant={range === r.key ? 'default' : 'outline'}
							size="sm"
							className={`h-7 px-2.5 py-0.5 ${range === r.key ? '' : 'bg-background'}`}
							onClick={() => setRange(r.key)}
						>
							{r.label}
						</Button>
					))}
				</div>
			</div>
			<ChartContainer className="w-full h-64 sm:h-72" config={config}>
				<LineChart data={filtered} margin={{ left: 8, right: 8, top: 8, bottom: 8 }}>
				<CartesianGrid strokeDasharray="3 3" />
					<XAxis dataKey="time" tickMargin={8} />
				<YAxis tickMargin={8} />
				<ChartTooltip content={<ChartTooltipContent />} />
				<ChartLegend content={<ChartLegendContent />} />
				<Line type="monotone" dataKey="ph" stroke="var(--color-ph)" dot={false} strokeWidth={2} />
				<Line type="monotone" dataKey="turbidity" stroke="var(--color-turbidity)" dot={false} strokeWidth={2} />
				<Line type="monotone" dataKey="tds" stroke="var(--color-tds)" dot={false} strokeWidth={2} />
				<Line type="monotone" dataKey="temperature" stroke="var(--color-temperature)" dot={false} strokeWidth={2} />
				</LineChart>
			</ChartContainer>
		</div>
	)
}
