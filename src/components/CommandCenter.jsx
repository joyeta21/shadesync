import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cpu,
  Droplets,
  Flame,
  MapPin,
  ShieldAlert,
  Thermometer,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';

const RISK_BADGE = {
  Low: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  Moderate: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  High: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
  Critical: 'bg-red-500/15 text-red-400 border-red-500/30',
};

export default function CommandCenter({
  zones,
  alerts,
  coolingEvents,
  simState,
  bufferedCount,
  onSelectZone,
  onNavigate,
  onAckAlert,
}) {
  const [riskFilter, setRiskFilter] = useState('ALL');

  const activeSensors = zones.filter((z) => z.sensor.status === 'active').length;
  const highRiskZones = zones.filter((z) => z.risk.score >= 60).length;
  const criticalAlerts = alerts.filter(
    (a) => a.status === 'active' && a.severity === 'critical'
  ).length;
  const activeDevices = zones.reduce(
    (acc, z) => acc + z.devices.filter((d) => d.state === 'on').length,
    0
  );

  const filteredZones =
    riskFilter === 'ALL'
      ? zones
      : zones.filter((z) => z.risk.category === riskFilter);

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard
          title="Monitored Zones"
          value={zones.length}
          sub="Bus Plaza & Civic Zones"
          icon={<MapPin className="w-5 h-5 text-cyan-400" />}
          accent="border-cyan-500/30"
        />
        <KpiCard
          title="Active Sensors"
          value={`${activeSensors}/${zones.length}`}
          sub="Simulated IoT Nodes"
          icon={<Cpu className="w-5 h-5 text-emerald-400" />}
          accent="border-emerald-500/30"
        />
        <KpiCard
          title="High-Risk Zones"
          value={highRiskZones}
          sub="Score ≥ 60 (High/Critical)"
          icon={<Flame className="w-5 h-5 text-orange-400" />}
          accent="border-orange-500/30"
        />
        <KpiCard
          title="Critical Alerts"
          value={criticalAlerts}
          sub="Active Unacknowledged"
          icon={<ShieldAlert className="w-5 h-5 text-red-400" />}
          accent="border-red-500/30"
        />
        <KpiCard
          title="Active Cooling"
          value={activeDevices}
          sub="Virtual Shades & Misting"
          icon={<Droplets className="w-5 h-5 text-sky-400" />}
          accent="border-sky-500/30"
        />
      </div>

      {/* Main Grid: Zone Status + Alerts & Ops */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Zone Status Table / Cards */}
        <div className="lg:col-span-2 bg-[#0b1322] border border-slate-800 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Thermometer className="w-5 h-5 text-cyan-400" />
                Live Zone Heat-Risk Overview
              </h2>
              <p className="text-xs text-slate-400">
                Location: {simState.locationName} • All readings{' '}
                <span className="text-cyan-400 font-medium">Simulated</span>
              </p>
            </div>
            <div className="flex items-center gap-1.5 bg-[#060b14] p-1 rounded-lg border border-slate-800">
              {['ALL', 'Low', 'Moderate', 'High', 'Critical'].map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setRiskFilter(lvl)}
                  className={`px-2.5 py-1 text-xs rounded-md font-medium transition ${
                    riskFilter === lvl
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {filteredZones.map((z) => (
              <div
                key={z.zone_id}
                onClick={() => {
                  onSelectZone(z.zone_id);
                  onNavigate('map');
                }}
                className="flex flex-wrap items-center justify-between gap-4 p-3.5 rounded-lg bg-[#0f172a]/70 border border-slate-800/80 hover:border-cyan-500/40 cursor-pointer transition"
              >
                <div className="min-w-[180px]">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">
                      {z.zone_id}
                    </span>
                    <span className="font-medium text-slate-100 text-sm">
                      {z.name}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    FSM: <span className="text-slate-300 font-mono">{z.risk.fsm_state}</span> •{' '}
                    Sensor: <span className={z.sensor.status === 'active' ? 'text-emerald-400' : 'text-red-400'}>{z.sensor.status}</span>
                  </div>
                </div>

                <div className="flex items-center gap-5 text-xs">
                  <div>
                    <div className="text-slate-400">Temp (Sim)</div>
                    <div className="text-sm font-semibold text-white">{z.sensor.temperature}°C</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Solar (Sim)</div>
                    <div className="text-sm font-semibold text-white">{z.sensor.solar} W/m²</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Crowd (Sim)</div>
                    <div className="text-sm font-semibold text-white">{z.sensor.crowd} p/m²</div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-400 mb-0.5">Risk Score</div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                        RISK_BADGE[z.risk.category]
                      }`}
                    >
                      {z.risk.score}/100 • {z.risk.category}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Network Health, Resource Est, Alerts */}
        <div className="space-y-6">
          {/* Network & Cooling Ops */}
          <div className="bg-[#0b1322] border border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              System & Resource Status
            </h3>

            <div className="flex items-center justify-between p-3 rounded-lg bg-[#060b14] border border-slate-800">
              <div className="flex items-center gap-2.5">
                {simState.offlineMode ? (
                  <WifiOff className="w-5 h-5 text-amber-400" />
                ) : (
                  <Wifi className="w-5 h-5 text-emerald-400" />
                )}
                <div>
                  <div className="text-sm font-medium text-white">
                    {simState.offlineMode ? 'Autonomous Island Mode' : 'Cloud & Edge Synced'}
                  </div>
                  <div className="text-xs text-slate-400">
                    {simState.offlineMode
                      ? `${bufferedCount} local events buffered`
                      : 'WebSocket telemetry active'}
                  </div>
                </div>
              </div>
              <span
                className={`text-xs px-2 py-0.5 rounded font-mono ${
                  simState.offlineMode
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {simState.offlineMode ? 'OFFLINE' : 'ONLINE'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-[#060b14] border border-slate-800">
                <div className="text-xs text-slate-400 flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5 text-sky-400" /> Water (Est.)
                </div>
                <div className="text-lg font-bold text-white mt-1">
                  {simState.totalWaterEstLiters} L
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#060b14] border border-slate-800">
                <div className="text-xs text-slate-400 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-amber-400" /> Energy (Est.)
                </div>
                <div className="text-lg font-bold text-white mt-1">
                  {simState.totalEnergyEstKwh} kWh
                </div>
              </div>
            </div>
          </div>

          {/* Live Alerts */}
          <div className="bg-[#0b1322] border border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                Recent Alerts
              </h3>
              <span className="text-xs text-slate-400">{alerts.length} total</span>
            </div>
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {alerts.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No active alerts. All zones operating normally.
                </p>
              ) : (
                alerts.slice(0, 8).map((a) => (
                  <div
                    key={a.alert_id}
                    className={`p-2.5 rounded-lg border text-xs ${
                      a.status === 'acknowledged'
                        ? 'bg-slate-900/40 border-slate-800 text-slate-500'
                        : a.severity === 'critical'
                        ? 'bg-red-950/30 border-red-500/30 text-red-200'
                        : 'bg-amber-950/30 border-amber-500/30 text-amber-200'
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span>
                        {a.zone_id} • {a.type}
                      </span>
                      {a.status === 'active' && (
                        <button
                          onClick={() => onAckAlert(a.alert_id)}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                        >
                          Ack
                        </button>
                      )}
                    </div>
                    <p className="mt-1 opacity-90">{a.message}</p>
                    <div className="mt-1 text-[10px] opacity-60">
                      {new Date(a.created_at).toLocaleTimeString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({ title, value, sub, icon, accent }) {
  return (
    <div className={`bg-[#0b1322] border ${accent} rounded-xl p-4 flex flex-col justify-between`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-400">{title}</span>
        <div className="p-2 rounded-lg bg-[#060b14] border border-slate-800">{icon}</div>
      </div>
      <div className="mt-3">
        <div className="text-2xl font-bold text-white">{value}</div>
        <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>
      </div>
    </div>
  );
}
