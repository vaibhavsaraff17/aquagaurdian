import React from 'react'

// Helper math for arc paths
const toRad = (deg) => (Math.PI / 180) * deg
const polar = (cx, cy, r, angle) => ({
	x: cx + r * Math.cos(toRad(angle)),
	y: cy + r * Math.sin(toRad(angle)),
})
const norm = (a) => ((a % 360) + 360) % 360
const resolveAngles = (start, end) => {
	let s = norm(start)
	let e = norm(end)
	if (e <= s) e += 360
	return { s, e }
}
const arcPath = (cx, cy, r, startAngle, endAngle) => {
	const { s, e } = resolveAngles(startAngle, endAngle)
	const start = polar(cx, cy, r, s)
	const end = polar(cx, cy, r, e)
	const largeArc = (e - s) > 180 ? 1 : 0
	const sweep = 1 // always clockwise
	return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} ${sweep} ${end.x} ${end.y}`
}

/**
 * Speedometer-style gauge (semi/three-quarter arc with ticks and a needle)
 * Props:
 * - value, min, max
 * - unit, label
 * - ticks: optional explicit tick values (array of numbers). If omitted, 6 evenly spaced.
 * - size: viewport size in px (default 260)
 * - startAngle, endAngle: arc angles (default -135 to 135)
 * - arcPadding: trim degrees from both ends (default 12) to create end gaps
 * - segmentCount: number of segment separators across the arc (default 0 for none)
 * - colors: { from, to }
 */
export default function Gauge({
	value = 0,
	min = 0,
	max = 100,
	unit = '',
	label = '',
	ticks,
		size = 260,
		startAngle = 135,
		endAngle = 45,
		arcPadding = 6,
  segmentCount = 0,
	colors = { from: '#06b6d4', to: '#86efac' },
}) {
	const id = React.useId().replace(/[:]/g, '')

	// Responsive sizing: shrink on small containers
	const containerRef = React.useRef(null)
	const [computedSize, setComputedSize] = React.useState(size)
	React.useEffect(() => {
		const el = containerRef.current
		if (!el) return
		const ro = new ResizeObserver(entries => {
			for (const entry of entries) {
				const w = entry.contentRect.width
				// keep a comfortable size on small widths
				const next = Math.max(180, Math.min(size, Math.floor(w)))
				setComputedSize(next)
			}
		})
		ro.observe(el)
		return () => ro.disconnect()
	}, [size])
	const clamped = Math.max(min, Math.min(max, Number(value)))
	const span = Math.max(1e-6, max - min)
		const { s: sRaw, e: eRaw } = resolveAngles(startAngle, endAngle)
		const sA = sRaw + arcPadding
		const eA = eRaw - arcPadding
	const angle = sA + ((clamped - min) / span) * (eA - sA)

	const s = computedSize
	const cx = s / 2
	const cy = s / 2
	const r = s * 0.38
	const sw = Math.max(12, Math.round(s * 0.09)) // stroke width

		const tickValues = React.useMemo(() => {
		if (Array.isArray(ticks) && ticks.length > 1) return ticks
		const n = 6
		return Array.from({ length: n }, (_, i) => min + (i / (n - 1)) * span)
	}, [ticks, min, span])

		const valueToAngle = (v) => sA + ((v - min) / span) * (eA - sA)

	// Paths
			const track = arcPath(cx, cy, r, sA, eA)
			const progress = arcPath(cx, cy, r, sA, angle)

	return (
		<div ref={containerRef} className="flex items-center justify-center w-full">
			<svg width={s} height={s * 0.75} viewBox={`0 0 ${s} ${s}`} className="overflow-visible">
				<defs>
					<linearGradient id={`g-${id}`} x1="0%" x2="100%" y1="0%" y2="0%">
						<stop offset="0%" stopColor={colors.from} />
						<stop offset="100%" stopColor={colors.to} />
					</linearGradient>
					<filter id={`shadow-${id}`} x="-50%" y="-50%" width="200%" height="200%">
						<feDropShadow dx="0" dy="2" stdDeviation="2" floodOpacity="0.35" />
					</filter>
				</defs>

				{/* Track */}
				<path d={track} fill="none" stroke="#e5e7eb" strokeWidth={sw} strokeLinecap="round" />
				{/* Progress */}
				<path d={progress} fill="none" stroke={`url(#g-${id})`} strokeWidth={sw} strokeLinecap="round" />

						{/* Optional segment separators */}
						{segmentCount > 0 && (
							<g>
								{Array.from({ length: segmentCount - 1 }, (_, i) => {
									const a = sA + ((i + 1) / segmentCount) * (eA - sA)
									const p1 = polar(cx, cy, r + sw * 0.02, a)
									const p2 = polar(cx, cy, r - sw * 0.8, a)
									return (
										<line
											key={i}
											x1={p1.x}
											y1={p1.y}
											x2={p2.x}
											y2={p2.y}
											stroke="#e5e7eb"
											strokeWidth={Math.max(2, sw * 0.08)}
											strokeLinecap="round"
											opacity="0.9"
										/>
									)
								})}
							</g>
						)}

				{/* Ticks and labels */}
				{tickValues.map((tv, i) => {
					const a = valueToAngle(tv)
					const p1 = polar(cx, cy, r + 2, a)
					const p2 = polar(cx, cy, r - 10, a)
					const pt = polar(cx, cy, r - 26, a)
					return (
						<g key={i}>
							<line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#9ca3af" strokeWidth={2} />
							<text x={pt.x} y={pt.y} textAnchor="middle" dominantBaseline="middle" className="fill-gray-400 text-xs select-none">
								{Math.round(tv * 100) / 100}
							</text>
						</g>
					)
				})}

				{/* Needle */}
				{(() => {
					const base = polar(cx, cy, 6, angle + 90)
					const base2 = polar(cx, cy, 6, angle - 90)
					const tip = polar(cx, cy, r - 6, angle)
					return (
						<g filter={`url(#shadow-${id})`}>
							<polygon points={`${base.x},${base.y} ${base2.x},${base2.y} ${tip.x},${tip.y}`} fill="#1f2937" opacity="0.9" />
							<circle cx={cx} cy={cy} r={sw * 0.35} fill="#111827" stroke="#e5e7eb" strokeWidth="2" />
						</g>
					)
				})()}

				{/* Value and label */}
				<g transform={`translate(0, ${s * 0.15})`}>
					<text x={cx} y={cy} textAnchor="middle" className="fill-gray-900" style={{ fontSize: s * 0.16, fontWeight: 600 }}>
						{Number.isFinite(clamped) ? clamped : '--'}
						{unit ? ` ${unit}` : ''}
					</text>
					<text x={cx} y={cy + s * 0.11} textAnchor="middle" className="fill-gray-500" style={{ fontSize: s * 0.07 }}>
						{label}
					</text>
				</g>
			</svg>
		</div>
	)
}
