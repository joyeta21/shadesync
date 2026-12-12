import React from 'react';
import {
  AlertOctagon,
  Droplets,
  History,
  Lock,
  Power,
  ShieldCheck,
  SunDim,
} from 'lucide-react';

export default function AutonomousCooling({
  zones,
  coolingEvents,
  simState,
  role,
  onCommandDevice,
  onEmergencyStop,
}) {
  const canOverride = role !== 'Citizen';

  return (
    <div className="space-y-6">
      {/* Top Safety & Emergency Stop Bar */}
      <div className="bg-[#0b1322] border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30">
            <ShieldCheck className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              Virtual Cooling Actuators & Safety Interlocks
            </h2>
            <p className="text-xs text-slate-400">
              Active Role: <span className="text-cyan-300 font-semibold">{role}</span> •
              Low-pressure (&lt;2.0 bar) blocks misting • Virtual outputs only
            </p>
          </div>
        </div>

        <button
          onClick={() => onEmergencyStop(!simState.emergencyStop)}
          disabled={!canOverride}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold border transition ${
            simState.emergencyStop
              ? 'bg-red-600 text-white border-red-400 shadow-[0_0_20px_rgba(239,68,68,0.5)]'
              : 'bg-red-500/15 text-red-300 border-red-500/40 hover:bg-red-500/25'
          } disabled:opacity-40`}
        >
          <AlertOctagon className="w-4 h-4" />
          {simState.emergencyStop ? 'CLEAR EMERGENCY STOP' : 'EMERGENCY STOP ALL'}
        </button>
      </div>

      {/* Devices Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {zones.map((z) => (
          <div
            key={z.zone_id}
            className="bg-[#0b1322] border border-slate-800 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-mono text-cyan-300">{z.zone_id}</span>
                <h3 className="text-sm font-semibold text-white">{z.name}</h3>
              </div>
              <span
                className={`text-[11px] px-2 py-0.5 rounded font-mono ${
                  z.sensor.pressure < 2.0
                    ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {z.sensor.pressure} bar
              </span>
            </div>

            <div className="space-y-2.5">
              {z.devices.map((d) => {
                const isMist = d.type === 'Misting System';
                const pressureBlocked = isMist && z.sensor.pressure < 2.0;
                const isOn = d.state === 'on';

                return (
                  <div
                    key={d.device_id}
                    className={`p-3 rounded-lg border ${
                      isOn
                        ? 'bg-sky-950/30 border-sky-500/40'
                        : 'bg-[#060b14] border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {isMist ? (
                          <Droplets
                            className={`w-4 h-4 ${
                              isOn ? 'text-sky-400' : 'text-slate-500'
                            }`}
                          />
                        ) : (
                          <SunDim
                            className={`w-4 h-4 ${
                              isOn ? 'text-cyan-400' : 'text-slate-500'
                            }`}
                          />
                        )}
                        <div>
                          <div className="text-xs font-semibold text-slate-100">
                            {d.type}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {d.device_id} • {d.mode.toUpperCase()}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                          isOn
                            ? 'bg-sky-500/25 text-sky-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {d.state.toUpperCase()}
                      </span>
                    </div>

                    {pressureBlocked && (
                      <div className="mt-2 text-[10px] text-red-400 flex items-center gap-1">
                        <Lock className="w-3 h-3" /> Interlock: Low water pressure blocks misting
                      </div>
                    )}

                    <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                      <div className="flex gap-1">
                        <button
                          disabled={!canOverride}
                          onClick={() =>
                            onCommandDevice(d.device_id, {
                              mode: d.mode === 'auto' ? 'manual' : 'auto',
                            })
                          }
                          className="px-2 py-1 text-[10px] rounded bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-40"
                        >
                          Switch to {d.mode === 'auto' ? 'Manual' : 'Auto'}
                        </button>
                      </div>

                      <button
                        disabled={!canOverride || pressureBlocked || simState.emergencyStop}
                        onClick={() =>
                          onCommandDevice(d.device_id, {
                            mode: 'manual',
                            state: isOn ? 'off' : 'on',
                          })
                        }
                        className={`flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold rounded transition disabled:opacity-40 ${
                          isOn
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        {isOn ? 'Turn OFF' : 'Turn ON'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Trigger-Reason Action Log */}
      <div className="bg-[#0b1322] border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
          <History className="w-4 h-4 text-cyan-400" />
          Autonomous & Manual Cooling Action Log
        </h3>
        <div className="space-y-2 max-h-60 overflow-y-auto pr-1 text-xs">
          {coolingEvents.length === 0 ? (
            <p className="text-slate-500 py-4 text-center">
              No cooling activations recorded yet.
            </p>
          ) : (
            coolingEvents.map((ev) => (
              <div
                key={ev.event_id}
                className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-[#060b14] border border-slate-800"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-cyan-300 font-semibold">
                    {ev.zone_id}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 font-semibold">
                    {ev.action}
                  </span>
                  <span className="text-slate-300">{ev.trigger_reason}</span>
                </div>
                <div className="flex items-center gap-3 text-slate-400">
                  <span>{ev.estimated_usage}</span>
                  <span className="font-mono text-[11px]">
                    {new Date(ev.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
