import React from 'react'
import { AlertTriangle, Circle } from 'lucide-react'

/**
 * AlertsLog renders a compact list of alerts.
 * Props: alerts: Array<{ id: string|number, severity: 'warning'|'critical', text: string, value?: string }>
 */
export default function AlertsLog({ alerts = [] }) {
	const badge = (sev) => (
		<span className={`inline-flex items-center text-xs px-1.5 py-0.5 rounded-full font-medium ${
			sev === 'critical' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'
		}`}>
			<AlertTriangle className="w-3 h-3 mr-1" />
			{sev === 'critical' ? 'Critical' : 'Warning'}
		</span>
	)

	return (
		<div className="space-y-3">
			<div className="hidden sm:grid grid-cols-3 text-xs text-gray-500 font-medium">
				<span>Time</span>
				<span>Type</span>
				<span className="text-right">Value</span>
			</div>
			<div className="divide-y rounded-md border bg-white">
				{alerts.map((a) => (
					<div key={a.id} className="grid grid-cols-1 sm:grid-cols-3 items-center p-3 text-sm gap-1 sm:gap-0">
						<span className="flex items-center space-x-2 text-gray-600 order-1 sm:order-none">
							<Circle className={`w-2 h-2 ${a.severity==='critical'?'text-red-500':'text-yellow-500'}`} fill="currentColor" />
							<span>{a.time || '--:--'}</span>
						</span>
						<span className="flex items-center space-x-2 order-3 sm:order-none">{badge(a.severity)}<span className="truncate max-w-[12rem] sm:max-w-full">{a.text}</span></span>
						<span className="text-left sm:text-right text-gray-700 order-2 sm:order-none">{a.value || '-'}</span>
					</div>
				))}
				{alerts.length === 0 && (
					<div className="p-4 text-center text-gray-500 text-sm">No alerts</div>
				)}
			</div>
		</div>
	)
}
