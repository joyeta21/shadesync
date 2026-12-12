import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Download,
  Sparkles,
  TrendingUp,
  Wifi,
  WifiOff,
} from 'lucide-react';

export default function AnalyticsResilience({
  zones,
  analyticsTrends,
  simState,
  bufferedCount,
  alerts,
}) {
  const zoneComparison = zones.map((z) => ({
    zone: z.zone_id,
    risk: z.risk.score,
    predicted: z.prediction.predicted_score,
    temp: z.sensor.temperature,
  }));

  const handleExportReport = () => {
    const report = {
      generatedAt: new Date().toISOString(),
      location: simState.locationName,
      disclaimer:
        'Prototype report: all sensor readings are Simulated, resource usage is Estimated, and forecasts are Predicted.',
      offlineMode: simState.offlineMode,
      bufferedEvents: bufferedCount,
      zones: zones.map((z) => ({
        zone_id: z.zone_id,
        name: z.name,
        risk_score: z.risk.score,
        risk_category: z.risk.category,
        predicted_score_30m: z.prediction.predicted_score,
        temperature_sim: z.sensor.temperature,
      })),
      coolingImprovementSuggestions: {
        note: 'Suggestions, subject to site survey',
        actions: [
          { title: 'Street trees, pocket parks & green corridors', priority: 'High', cost: 'Medium', timeframe: 'Medium', actor: 'City / Residents' },
          { title: 'Cool roofs, rooftop gardens & reflective paint', priority: 'High', cost: 'Medium', timeframe: 'Short', actor: 'Building owners' },
          { title: 'Reflective/permeable pavements & shaded walkways', priority: 'Medium', cost: 'High', timeframe: 'Long', actor: 'The city' },
          { title: 'Shaded waiting areas & drinking water points', priority: 'High', cost: 'Low', timeframe: 'Short', actor: 'City / Building owners' },
        ],
      },
      recentAlerts: alerts.slice(0, 10),
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shadesync-report-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Autonomous Island Mode & Export Bar */}
      <div className="bg-[#0b1322] border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {simState.offlineMode ? (
            <div className="p-2.5 rounded-lg bg-amber-500/20 border border-amber-500/40">
              <WifiOff className="w-5 h-5 text-amber-400" />
            </div>
          ) : (
            <div className="p-2.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40">
              <Wifi className="w-5 h-5 text-emerald-400" />
            </div>
          )}
          <div>
            <h2 className="text-sm font-semibold text-white">
              {simState.offlineMode
                ? 'Autonomous Island Mode ACTIVE (Local Edge Logic)'
                : 'Cloud & Edge Synchronized'}
            </h2>
            <p className="text-xs text-slate-400">
              Local Event Buffer: <span className="text-cyan-300 font-bold">{bufferedCount}</span>{' '}
              events • Predictions labeled as <span className="text-indigo-300">Predicted</span>
            </p>
          </div>
        </div>

        <button
          onClick={handleExportReport}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/30 transition"
        >
          <Download className="w-4 h-4" />
          Export Summary Report (JSON)
        </button>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Hourly Environmental & Risk Trend */}
        <div className="bg-[#0b1322] border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
            <TrendingUp className="w-4 h-4 text-cyan-400" />
            Hourly Heat-Risk & Temperature Trend (Simulated)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analyticsTrends}>
                <defs>
                  <linearGradient id="riskGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="tempGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#060b14',
                    borderColor: '#334155',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="avgRisk"
                  name="Avg Risk Score"
                  stroke="#f97316"
                  fill="url(#riskGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="avgTemp"
                  name="Avg Temp (°C)"
                  stroke="#22d3ee"
                  fill="url(#tempGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Zone-wise Current vs Predicted Hotspot */}
        <div className="bg-[#0b1322] border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            Zone-Wise Risk vs +30 min Hotspot Forecast (Predicted)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={zoneComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="zone" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#060b14',
                    borderColor: '#334155',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="risk" name="Current Risk" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="predicted"
                  name="Predicted (+30m)"
                  fill="#818cf8"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
