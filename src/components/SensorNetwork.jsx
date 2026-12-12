import React from 'react';
import {
  Cpu,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  WifiOff,
  Zap,
} from 'lucide-react';

const SCENARIOS = [
  { id: 'normal', label: 'Normal Day' },
  { id: 'rising_heat', label: 'Rising Heat' },
  { id: 'crowd_surge', label: 'Crowd Surge' },
  { id: 'faulty_sensor', label: 'Faulty Sensor' },
  { id: 'network_outage', label: 'Network Outage' },
];

export default function SensorNetwork({
  zones,
  simState,
  onToggleRun,
  onReset,
  onChangeScenario,
  onInjectFailure,
}) {
  return (
    <div className="space-y-6">
      {/* Simulation Controls & Scenario Presets */}
      <div className="bg-[#0b1322] border border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleRun}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border transition ${
              simState.running
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
            }`}
          >
            {simState.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {simState.running ? 'Pause Simulation' : 'Start Simulation'}
          </button>

          <button
            onClick={onReset}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#060b14] text-slate-300 border border-slate-700 hover:border-slate-500"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
        </div>

        {/* Scenario Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400 mr-1">Scenario:</span>
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              onClick={() => onChangeScenario(s.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                simState.scenario === s.id
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                  : 'bg-[#060b14] text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Fault Injection Bar */}
      <div className="bg-[#0b1322] border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-semibold text-slate-300 flex items-center gap-2">
          <Zap className="w-4 h-4 text-amber-400" />
          Fault & Resilience Injection:
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onInjectFailure('low_pressure', 'Z-01')}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25"
          >
            Inject Low Pressure (Z-01)
          </button>
          <button
            onClick={() => onInjectFailure('restore_pressure', 'Z-01')}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25"
          >
            Restore Pressure
          </button>
          <button
            onClick={() => onInjectFailure('sensor_fault', 'Z-02')}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25"
          >
            Toggle Sensor Fault (Z-02)
          </button>
          <button
            onClick={() =>
              onInjectFailure(simState.offlineMode ? 'restore_network' : 'network_loss')
            }
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-500/25"
          >
            <WifiOff className="w-3.5 h-3.5" />
            {simState.offlineMode ? 'Restore Connectivity & Sync' : 'Inject Internet Loss'}
          </button>
        </div>
      </div>

      {/* Sensor Node Table */}
      <div className="bg-[#0b1322] border border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Cpu className="w-4 h-4 text-cyan-400" />
            Virtual Sensor Nodes (Provenance: <span className="text-cyan-400">Simulated</span>)
          </h3>
          <span className="text-xs text-slate-400">Tick #{simState.tickCount}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#060b14] text-slate-400 uppercase">
              <tr>
                <th className="px-4 py-3">Node ID</th>
                <th className="px-4 py-3">Zone</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Temp (Sim)</th>
                <th className="px-4 py-3">Humidity (Sim)</th>
                <th className="px-4 py-3">Solar (Sim)</th>
                <th className="px-4 py-3">Crowd (Sim)</th>
                <th className="px-4 py-3">Water Press.</th>
                <th className="px-4 py-3">Last Seen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {zones.map((z) => {
                const s = z.sensor;
                const isFault = s.status === 'faulty' || s.status === 'offline';
                return (
                  <tr key={s.sensor_id} className="hover:bg-slate-900/40">
                    <td className="px-4 py-3 font-mono text-cyan-300 font-semibold">
                      {s.sensor_id}
                    </td>
                    <td className="px-4 py-3 text-slate-200">{z.name}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          isFault
                            ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {isFault && <ShieldAlert className="w-3 h-3" />}
                        {s.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-white">
                      {isFault ? 'QUARANTINED' : `${s.temperature} °C`}
                    </td>
                    <td className="px-4 py-3 text-slate-300">{s.humidity} %</td>
                    <td className="px-4 py-3 text-slate-300">{s.solar} W/m²</td>
                    <td className="px-4 py-3 text-slate-300">{s.crowd} p/m²</td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          s.pressure < 2.0 ? 'text-red-400 font-bold' : 'text-sky-300'
                        }
                      >
                        {s.pressure} bar
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-400 font-mono">
                      {new Date(s.last_seen).toLocaleTimeString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
