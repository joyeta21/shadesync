import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BrainCircuit,
  Cpu,
  Droplets,
  Flame,
  MapPin,
  Pause,
  Play,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import HeatIntelligenceMap from './HeatIntelligenceMap';

const RISK_COLORS = {
  Low: '#3DBB7A',
  Moderate: '#f59e0b',
  High: '#f97316',
  Critical: '#ef4444',
};

export default function GeoOverview({
  zones,
  gridCells,
  gridLoading,
  hourlyData,
  nowIdx,
  alerts,
  simState,
  analyticsTrends,
  selectedZoneId,
  onSelectZone,
  onRelocate,
  onBoundsChange,
  weatherLayers,
  userLocation,
  onRequestLocation,
  onAckAlert,
}) {
  const [timeIdx, setTimeIdx] = useState(nowIdx || 168);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [aiReport, setAiReport] = useState(null);
  const [searchRadiusKm, setSearchRadiusKm] = useState(3);
  const [coolerRoute, setCoolerRoute] = useState(null);
  const [coolerNames, setCoolerNames] = useState({});
  const [areaData, setAreaData] = useState(null);
  const [heatWaveBanner, setHeatWaveBanner] = useState(null);

  useEffect(() => {
    setTimeIdx(nowIdx || 168);
  }, [nowIdx]);

  useEffect(() => {
    if (!playing || !hourlyData?.time?.length) return;
    const id = setInterval(() => {
      setTimeIdx((prev) => (prev + 1) % hourlyData.time.length);
    }, 1000 / speed);
    return () => clearInterval(id);
  }, [playing, speed, hourlyData]);

  const currentWeather = hourlyData?.time
    ? {
        time: hourlyData.time[timeIdx],
        temperature: hourlyData.temperature_2m?.[timeIdx] ?? 32,
        humidity: hourlyData.relative_humidity_2m?.[timeIdx] ?? 50,
        solar: hourlyData.shortwave_radiation?.[timeIdx] ?? 600,
        uv: hourlyData.uv_index?.[timeIdx] ?? 0,
        wind: hourlyData.wind_speed_10m?.[timeIdx] ?? 10,
        pressure: Math.round(hourlyData.surface_pressure?.[timeIdx] ?? 1012),
        visibility: +((hourlyData.visibility?.[timeIdx] ?? 10000) / 1000).toFixed(1),
      }
    : {
        time: new Date().toISOString(),
        temperature: 32,
        humidity: 50,
        solar: 600,
        uv: 0,
        wind: 10,
        pressure: 1012,
        visibility: 10.0,
      };

  const timeTag =
    timeIdx < (nowIdx || 168) - 1
      ? 'History'
      : timeIdx > (nowIdx || 168) + 1
      ? 'Forecast'
      : 'Now';

  // Fetch AI Climate Intelligence
  useEffect(() => {
    if (!gridCells.length) return;
    fetch('/api/ai/intelligence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        areaName: simState.locationName,
        cells: gridCells,
        weather: currentWeather,
      }),
    })
      .then((r) => r.json())
      .then(setAiReport)
      .catch(() => {});
  }, [gridCells.length, simState.locationName]);

  const totalCells = gridCells.length || 1;
  const riskCounts = ['Low', 'Moderate', 'High', 'Critical'].map((cat) => {
    const count = gridCells.filter((c) => c.category === cat).length;
    return {
      name: cat,
      value: count,
      pct: Math.round((count / totalCells) * 100),
      color: RISK_COLORS[cat],
    };
  });

  const highRiskCells = gridCells.filter((c) => c.score >= 60).length;
  const maxRiskScore = gridCells.length ? Math.max(...gridCells.map((c) => c.score)) : 0;

  // Cooler Area Suggestion logic (deterministic from real scores)
  const RISK_RANK = { Low: 0, Moderate: 1, High: 2, Critical: 3 };
  const centerCell = gridCells.find((c) => c.id === 'C-3-3') || gridCells[0];
  const areaScore = centerCell?.score ?? 0;
  const areaCat = centerCell?.category ?? 'Low';

  const haversineKm = (lat1, lon1, lat2, lon2) => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const getDirection = (lat1, lon1, lat2, lon2) => {
    const dy = lat2 - lat1;
    const dx = lon2 - lon1;
    const angle = (Math.atan2(dx, dy) * 180) / Math.PI;
    const dirs = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
    return dirs[Math.round(((angle + 360) % 360) / 45) % 8];
  };

  const coolerCandidates =
    centerCell && RISK_RANK[areaCat] > 0
      ? gridCells
          .map((c) => ({
            ...c,
            distKm: +haversineKm(centerCell.lat, centerCell.lng, c.lat, c.lng).toFixed(2),
            dir: getDirection(centerCell.lat, centerCell.lng, c.lat, c.lng),
          }))
          .filter((c) => RISK_RANK[c.category] < RISK_RANK[areaCat] && c.distKm <= searchRadiusKm && c.distKm > 0.05)
          .sort((a, b) => {
            if (RISK_RANK[a.category] !== RISK_RANK[b.category]) return RISK_RANK[a.category] - RISK_RANK[b.category];
            if (Math.abs(a.distKm - b.distKm) > 0.2) return a.distKm - b.distKm;
            return a.osmAdj - b.osmAdj;
          })
      : [];

  const bestCooler = coolerCandidates[0] || null;
  const altCoolers = coolerCandidates.slice(1, 3);

  const triggerHeatWaveAlert = (isTest = false) => {
    const placeText = bestCooler
      ? `${coolerNames[bestCooler.id] || `Zone ${bestCooler.id}`}, ${bestCooler.distKm} km`
      : 'indoors and drink water';
    const msg = `Heat wave in ${simState.locationName}. Go to ${placeText}. Tap for directions.`;
    setHeatWaveBanner({ msg, isTest, place: bestCooler });
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(isTest ? 'ShadeSync (Test): Heat Wave Alert' : 'ShadeSync: Heat Wave Alert', {
        body: `${msg} (ShadeSync estimate, not an official IMD warning)`,
      });
    }
  };

  const next24Temps = hourlyData?.temperature_2m?.slice(nowIdx, nowIdx + 24) || [];
  const peakTemp = next24Temps.length ? Math.max(...next24Temps) : currentWeather.temperature;
  const peakIdx = next24Temps.indexOf(peakTemp);
  const peakTimeStr =
    peakIdx >= 0 && hourlyData?.time?.[nowIdx + peakIdx]
      ? new Date(hourlyData.time[nowIdx + peakIdx]).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '14:00';

  // IMD Heat Wave Check (every 15 min, once per area per day)
  useEffect(() => {
    const checkIMD = () => {
      setHeatWaveBanner(null);
      const todayKey = `hw_${simState.locationName}_${new Date().toISOString().slice(0, 10)}`;
      if (localStorage.getItem(todayKey)) return;
      const normalTemp = 34.0; // historical baseline
      const isHeatWave = peakTemp >= 45 || (peakTemp >= 40 && peakTemp - normalTemp >= 4.5);
      if (isHeatWave) {
        localStorage.setItem(todayKey, '1');
        triggerHeatWaveAlert(false);
      }
    };
    checkIMD();
    const id = setInterval(checkIMD, 15 * 60 * 1000);
    return () => clearInterval(id);
  }, [peakTemp, simState.locationName]);

  // Fetch area-specific Overpass data (trees, buildings, roads, named parks)
  useEffect(() => {
    if (!centerCell) return;
    setAreaData(null);
    fetch('/api/ai/area-suggestions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: centerCell.lat,
        lng: centerCell.lng,
        score: areaScore,
        category: areaCat,
      }),
    })
      .then((r) => r.json())
      .then(setAreaData)
      .catch(() => setAreaData({ unavailable: true }));
  }, [centerCell?.lat, centerCell?.lng, simState.locationName, areaScore]);

  // Resolve real OpenStreetMap names for bestCooler and alternatives
  useEffect(() => {
    const targets = [bestCooler, ...altCoolers].filter(Boolean);
    targets.forEach((t) => {
      if (coolerNames[t.id]) return;
      fetch(`/api/geocode/reverse?lat=${t.lat}&lng=${t.lng}`)
        .then((r) => r.json())
        .then((g) => {
          if (g.displayName) {
            setCoolerNames((prev) => ({ ...prev, [t.id]: g.displayName }));
          }
        })
        .catch(() => {});
    });
  }, [bestCooler?.id, altCoolers.length]);
  const activeDevices = zones.reduce((acc, z) => acc + z.devices.filter((d) => d.state === 'on').length, 0);
  const totalDevices = zones.reduce((acc, z) => acc + z.devices.length, 0);

  return (
    <div className="space-y-4">
      {/* Heat Wave On-Screen Banner */}
      {heatWaveBanner && (
        <div className="bg-red-950/60 border border-red-500/50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-red-200">
          <div>
            <span className="font-bold">{heatWaveBanner.isTest ? '[TEST] ' : ''}</span>
            {heatWaveBanner.msg}{' '}
            <span className="text-[10px] text-red-300/70">
              (ShadeSync estimate, not an official IMD warning)
            </span>
          </div>
          <div className="flex items-center gap-2">
            {heatWaveBanner.place && (
              <a
                href={`https://www.google.com/maps/dir/?api=1&origin=${centerCell?.lat},${centerCell?.lng}&destination=${heatWaveBanner.place.lat},${heatWaveBanner.place.lng}&travelmode=walking`}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1 rounded bg-red-500 text-white font-semibold text-[10px]"
              >
                Directions
              </a>
            )}
            <button onClick={() => setHeatWaveBanner(null)} className="text-[10px] underline">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <KpiCard title="Grid Cells (Estimated)" value={gridCells.length} icon={<MapPin className="w-4 h-4 text-[#3DBB7A]" />} />
        <KpiCard title="High-Risk Cells" value={highRiskCells} icon={<Flame className="w-4 h-4 text-orange-400" />} />
        <KpiCard title="Max Risk Score" value={`${maxRiskScore}/100`} icon={<ShieldAlert className="w-4 h-4 text-red-400" />} />
        <KpiCard title="Active Cooling (Sim)" value={`${activeDevices}/${totalDevices}`} icon={<Droplets className="w-4 h-4 text-[#3DBB7A]" />} />
        <KpiCard title="Water Pressure (Sim)" value={`${zones[0]?.sensor?.pressure ?? 3.4} bar`} icon={<Cpu className="w-4 h-4 text-[#3DBB7A]" />} />
      </div>

      {/* Timeline Slider (Past 7d to Next 7d, Hourly) */}
      <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-3 flex flex-wrap items-center gap-3">
        <button
          onClick={() => setPlaying((p) => !p)}
          className="p-2 rounded-lg bg-[#3DBB7A] text-[#0B1416] hover:bg-[#34a369]"
        >
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        </button>
        <div className="flex items-center gap-1 text-[11px]">
          {[1, 2, 4].map((sp) => (
            <button
              key={sp}
              onClick={() => setSpeed(sp)}
              className={`px-2 py-0.5 rounded border ${
                speed === sp ? 'bg-[#3DBB7A]/20 text-[#3DBB7A] border-[#3DBB7A]' : 'border-[#1F3437] text-[#E8F1EE]/60'
              }`}
            >
              {sp}x
            </button>
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={Math.max(0, (hourlyData?.time?.length || 336) - 1)}
          value={timeIdx}
          onChange={(e) => setTimeIdx(Number(e.target.value))}
          className="flex-1 accent-[#3DBB7A]"
        />
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2 py-0.5 rounded bg-[#0B1416] border border-[#1F3437] text-[#3DBB7A] font-semibold">
            {timeTag}
          </span>
          <span className="font-mono text-[#E8F1EE]/80">
            {new Date(currentWeather.time).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      </div>

      {/* Middle Row: Central 360° Map + Right Column (Circular Gauges & Forecast Analytics) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <HeatIntelligenceMap
            gridCells={gridCells}
            gridLoading={gridLoading}
            simState={simState}
            selectedZoneId={selectedZoneId}
            onSelectZone={onSelectZone}
            onRelocate={onRelocate}
            onBoundsChange={onBoundsChange}
            weatherLayers={weatherLayers}
            userLocation={userLocation}
            onRequestLocation={onRequestLocation}
            coolerRoute={coolerRoute}
            compact
          />
        </div>

        {/* Right Column: Environmental Monitoring + Operational Gauges + Forecast Analytics */}
        <div className="space-y-4">
          <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#E8F1EE]/80">
                Environmental Monitoring
              </h3>
              <span className="text-[10px] text-[#3DBB7A]">Open-Meteo: Modelled</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <CircularGauge label="Temp" value={currentWeather.temperature} unit="°C" max={50} />
              <CircularGauge label="Humidity" value={currentWeather.humidity} unit="%" max={100} />
              <CircularGauge label="Solar" value={currentWeather.solar} unit="W/m²" max={1100} />
              <CircularGauge label="UV Index" value={currentWeather.uv} unit="" max={12} />
            </div>
          </div>

          <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#E8F1EE]/80">
                Operational Gauges
              </h3>
              <span className="text-[10px] text-[#3DBB7A]">Open-Meteo: Modelled</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <CircularGauge label="Wind Speed" value={currentWeather.wind} unit="km/h" max={50} />
              <CircularGauge label="Air Pressure" value={currentWeather.pressure} unit="hPa" max={1050} />
              <CircularGauge label="Humidity" value={currentWeather.humidity} unit="%" max={100} />
              <CircularGauge label="Visibility" value={currentWeather.visibility} unit="km" max={25} />
            </div>
          </div>

          {/* Forecast Analytics */}
          <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#E8F1EE]/80 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#3DBB7A]" />
                Forecast Analytics (24h & 7d)
              </h3>
              <span className="text-[10px] text-[#E8F1EE]/50">Modelled</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437]">
                <div className="text-[10px] text-[#E8F1EE]/60">Next 24h Peak</div>
                <div className="font-bold text-[#E8F1EE] flex items-center gap-1 mt-0.5">
                  {peakTemp}°C <ArrowUpRight className="w-3.5 h-3.5 text-orange-400" />
                </div>
                <div className="text-[10px] text-[#3DBB7A]">at {peakTimeStr}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437]">
                <div className="text-[10px] text-[#E8F1EE]/60">7-Day Outlook</div>
                <div className="font-bold text-[#E8F1EE] flex items-center gap-1 mt-0.5">
                  {maxRiskScore}/100 <ArrowDownRight className="w-3.5 h-3.5 text-[#3DBB7A]" />
                </div>
                <div className="text-[10px] text-[#E8F1EE]/60">{highRiskCells} high-risk cells</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: AI Climate Intelligence, Zone Risk Ranking, Risk Distribution (49 cells), Recent Alerts */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* AI Climate Intelligence */}
        <div className="lg:col-span-1 bg-[#111F22] border border-[#1F3437] rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#E8F1EE]/80 flex items-center gap-1.5">
              <BrainCircuit className="w-4 h-4 text-[#3DBB7A]" />
              AI Climate Intelligence
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => typeof Notification !== 'undefined' && Notification.requestPermission()}
                className="text-[10px] px-1.5 py-0.5 rounded bg-[#0B1416] border border-[#1F3437] text-[#3DBB7A]"
              >
                Enable heat alerts
              </button>
              <button
                onClick={() => triggerHeatWaveAlert(true)}
                className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300"
              >
                Test heat wave alert
              </button>
            </div>
          </div>

          <div className="text-xs text-[#E8F1EE]/90 font-semibold">
            AREA: {simState.locationName} • {areaCat} ({areaScore}/100)
          </div>

          {areaData?.unavailable ? (
            <>
              <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437] space-y-1 text-xs">
                <div className="font-semibold text-[#3DBB7A]">WHERE TO GO</div>
                {areaCat === 'Low' ? (
                  <p className="text-[#E8F1EE]/80">
                    This area is comfortable. Protect the existing trees — you can also visit a nearby shaded place or park to stay cool.
                  </p>
                ) : bestCooler ? (
                  <p className="text-[#E8F1EE]/80">
                    {simState.locationName} is at <b>{areaCat}</b> risk. Suggested: go to <b>{coolerNames[bestCooler.id] || `Zone ${bestCooler.id}`}</b>, {bestCooler.distKm} km {bestCooler.dir} ({bestCooler.category} risk, {bestCooler.score}).
                  </p>
                ) : (
                  <p className="text-[#E8F1EE]/75">Stay indoors, drink water, and avoid direct sun.</p>
                )}
              </div>
              <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437] space-y-1 text-xs">
                <div className="font-semibold text-[#3DBB7A]">BY RISK LEVEL</div>
                <p className="text-[11px] text-[#E8F1EE]/85">
                  {areaCat === 'Low' && 'This area is comfortable. Protect the existing trees.'}
                  {areaCat === 'Moderate' && 'Consider visiting a cooler shaded area and planting street trees.'}
                  {areaCat === 'High' && 'Avoid going out between 12 and 4 PM.'}
                  {areaCat === 'Critical' && 'Move to shade or indoors now.'}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437] space-y-1 text-xs">
                <div className="font-semibold text-[#3DBB7A]">HOW TO ESCAPE HEAT</div>
                <p className="text-[11px] text-[#E8F1EE]/85">
                  {areaCat === 'Low' && currentWeather.temperature < 32
                    ? `${simState.locationName} is mild (${currentWeather.temperature}°C, UV ${currentWeather.uv}). Outdoor walking is comfortable; use shaded paths if UV is above 5.`
                    : `${simState.locationName} is ${currentWeather.temperature}°C with ${currentWeather.humidity}% humidity and UV ${currentWeather.uv}. ${
                        bestCooler
                          ? `Head ${bestCooler.distKm} km ${bestCooler.dir} toward ${coolerNames[bestCooler.id] || `Zone ${bestCooler.id}`} (${bestCooler.category} ${bestCooler.score}). `
                          : ''
                      }${currentWeather.humidity >= 70 ? 'High humidity slows sweat cooling—stay hydrated and rest in AC/shade. ' : 'Drink water regularly and wear light clothing. '}${currentWeather.uv >= 6 ? 'High UV: avoid direct sun 12–4 PM.' : ''}`}
                </p>
              </div>
            </>
          ) : (
            <>
              {/* WHERE TO GO */}
              <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437] space-y-1.5 text-xs">
                <div className="font-semibold text-[#3DBB7A]">WHERE TO GO</div>
                {areaCat === 'Low' ? (
                  <p className="text-[#E8F1EE]/80">This area is comfortable. Protect the existing trees.</p>
                ) : areaData?.bestPlace ? (
                  <div className="space-y-1.5">
                    <p className="text-[#E8F1EE]">
                      {simState.locationName} is at <b>{areaCat}</b> risk. Suggested: go to <b>{areaData.bestPlace.name}</b>, {areaData.bestPlace.distKm} km {areaData.bestPlace.dir}. It has more trees and a lower risk ({areaData.bestPlace.score}).
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          setCoolerRoute({
                            from: [centerCell.lng, centerCell.lat],
                            to: [areaData.bestPlace.lng, areaData.bestPlace.lat],
                          })
                        }
                        className="px-2 py-1 rounded bg-[#3DBB7A]/20 text-[#3DBB7A] border border-[#3DBB7A]/40 text-[10px] font-semibold"
                      >
                        Show on map
                      </button>
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&origin=${centerCell.lat},${centerCell.lng}&destination=${areaData.bestPlace.lat},${areaData.bestPlace.lng}&travelmode=walking`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-1 rounded bg-[#111F22] text-[#E8F1EE] border border-[#1F3437] text-[10px] font-semibold"
                      >
                        Get directions
                      </a>
                    </div>
                  </div>
                ) : (
                  <p className="text-[#E8F1EE]/75">
                    {areaData ? 'No named park or lake found nearby within 3.5 km.' : 'Loading nearby green spaces...'}
                  </p>
                )}
              </div>

              {/* WHAT THIS AREA NEEDS */}
              {areaData?.counts && (
                <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437] space-y-1 text-xs">
                  <div className="font-semibold text-[#3DBB7A]">WHAT THIS AREA NEEDS</div>
                  <ul className="list-disc list-inside text-[11px] text-[#E8F1EE]/85 space-y-0.5">
                    {areaData.counts.trees < 5 && (
                      <li>
                        Plant more trees along {areaData.roadNames?.length ? areaData.roadNames.join(', ') : 'local streets'}.
                      </li>
                    )}
                    {areaData.counts.buildings >= 15 && <li>Use cool roofs and rooftop gardens.</li>}
                    {areaData.counts.roads >= 10 && <li>Add shaded walkways and reflective pavements.</li>}
                    {areaData.counts.waterShelters < 2 && <li>Add drinking water points and shade shelters.</li>}
                  </ul>
                </div>
              )}

              {/* BY RISK LEVEL */}
              <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437] space-y-1 text-xs">
                <div className="font-semibold text-[#3DBB7A]">BY RISK LEVEL</div>
                <p className="text-[11px] text-[#E8F1EE]/85">
                  {areaCat === 'Low' && 'This area is comfortable. Protect the existing trees.'}
                  {areaCat === 'Moderate' && 'Consider visiting a cooler shaded area and planting street trees.'}
                  {areaCat === 'High' && 'Avoid going out between 12 and 4 PM.'}
                  {areaCat === 'Critical' && 'Move to shade or indoors now.'}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437] space-y-1 text-xs">
                <div className="font-semibold text-[#3DBB7A]">HOW TO ESCAPE HEAT</div>
                <p className="text-[11px] text-[#E8F1EE]/85">
                  {areaCat === 'Low' && currentWeather.temperature < 32
                    ? `${simState.locationName} is mild (${currentWeather.temperature}°C, UV ${currentWeather.uv}). Outdoor walking is comfortable; use shaded paths if UV is above 5.`
                    : `${simState.locationName} is ${currentWeather.temperature}°C with ${currentWeather.humidity}% humidity and UV ${currentWeather.uv}. ${
                        bestCooler
                          ? `Head ${bestCooler.distKm} km ${bestCooler.dir} toward ${coolerNames[bestCooler.id] || `Zone ${bestCooler.id}`} (${bestCooler.category} ${bestCooler.score}). `
                          : ''
                      }${currentWeather.humidity >= 70 ? 'High humidity slows sweat cooling—stay hydrated and rest in AC/shade. ' : 'Drink water regularly and wear light clothing. '}${currentWeather.uv >= 6 ? 'High UV: avoid direct sun 12–4 PM.' : ''}`}
                </p>
              </div>
            </>
          )}

          {/* Cooling Improvement Suggestions */}
          {areaCat !== 'Low' && (
            <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#3DBB7A]">Cooling Improvement Suggestions</span>
                <span className="text-[9px] text-[#E8F1EE]/50">Suggestions, subject to site survey</span>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {[
                  centerCell?.osmAdj > 0 && {
                    title: 'Street trees, pocket parks & green corridors',
                    why: 'Low tree/park cover detected in this area',
                    priority: 'High',
                    cost: 'Medium',
                    timeframe: 'Medium',
                    actor: 'City / Residents',
                  },
                  centerCell?.osmAdj >= 4 && {
                    title: 'Cool roofs, rooftop gardens & reflective paint',
                    why: 'Dense building footprint retaining heat',
                    priority: 'High',
                    cost: 'Medium',
                    timeframe: 'Short',
                    actor: 'Building owners',
                  },
                  {
                    title: 'Reflective/permeable pavements & shaded walkways',
                    why: 'Extensive paved roads & concrete surfaces',
                    priority: 'Medium',
                    cost: 'High',
                    timeframe: 'Long',
                    actor: 'The city',
                  },
                  {
                    title: 'Shaded waiting areas, drinking water points & cooling shelters',
                    why: 'High pedestrian/transit exposure risk',
                    priority: 'High',
                    cost: 'Low',
                    timeframe: 'Short',
                    actor: 'City / Building owners',
                  },
                  currentWeather.temperature >= 32 &&
                    currentWeather.humidity < 60 && {
                      title: 'Evaporative misting systems (subject to water availability)',
                      why: `High heat (${currentWeather.temperature}°C) with moderate/low humidity (${currentWeather.humidity}%)`,
                      priority: 'Medium',
                      cost: 'Medium',
                      timeframe: 'Short',
                      actor: 'The city',
                    },
                ]
                  .filter(Boolean)
                  .slice(0, 5)
                  .map((item, idx) => (
                    <div key={idx} className="p-2 rounded bg-[#111F22] border border-[#1F3437] space-y-0.5">
                      <div className="font-semibold text-[#E8F1EE]">{item.title}</div>
                      <div className="text-[10px] text-[#E8F1EE]/70">{item.why}</div>
                      <div className="text-[10px] text-[#3DBB7A]">
                        Priority: {item.priority} • Cost: {item.cost} • {item.timeframe}-term • By: {item.actor}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>

        {/* Risk Distribution (All 49 Cells with Counts & Percentages) */}
        <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-4 flex items-center gap-4">
          <div className="w-32 h-32 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={riskCounts} dataKey="value" nameKey="name" innerRadius={28} outerRadius={48} paddingAngle={2}>
                  {riskCounts.map((e) => (
                    <Cell key={e.name} fill={e.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#0B1416', borderColor: '#1F3437', fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex-1 space-y-1.5 text-xs">
            <div className="text-xs font-semibold uppercase text-[#E8F1EE]/80 mb-1">
              Risk Distribution ({gridCells.length} Cells)
            </div>
            {riskCounts.map((r) => (
              <div key={r.name} className="flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: r.color }} />
                  {r.name}
                </span>
                <span className="font-mono text-[#E8F1EE]">
                  {r.value} ({r.pct}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Zone Risk Ranking */}
        <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-4">
          <h3 className="text-xs font-semibold uppercase text-[#E8F1EE]/80 mb-2.5">
            Zone Risk Ranking
          </h3>
          <div className="space-y-1.5 text-xs max-h-32 overflow-y-auto">
            {[...gridCells]
              .sort((a, b) => b.score - a.score)
              .slice(0, 6)
              .map((c, i) => (
                <div
                  key={c.id}
                  onClick={() => onRelocate(c.lat, c.lng, `${simState.locationName} (${c.id})`)}
                  className="flex items-center justify-between cursor-pointer hover:text-[#3DBB7A] p-1 rounded hover:bg-[#0B1416]"
                >
                  <span className="truncate">
                    {i + 1}. {c.id} • {c.category}
                  </span>
                  <span className="font-bold" style={{ color: RISK_COLORS[c.category] }}>
                    {c.score}
                  </span>
                </div>
              ))}
          </div>
        </div>

        {/* Recent Alerts */}
        <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-4">
          <h3 className="text-xs font-semibold uppercase text-[#E8F1EE]/80 mb-2.5 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            Recent Alerts
          </h3>
          <div className="space-y-2 max-h-32 overflow-y-auto text-[11px]">
            {alerts.length === 0 ? (
              <p className="text-[#E8F1EE]/40">No active alerts</p>
            ) : (
              alerts.slice(0, 5).map((a) => (
                <div key={a.alert_id} className="p-2 rounded bg-[#0B1416] border border-[#1F3437] flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#E8F1EE]">
                      {a.zone_id} • {a.severity?.toUpperCase()} • {a.type}
                    </div>
                    <div className="text-[#E8F1EE]/60 line-clamp-1">{a.message}</div>
                    <div className="text-[9px] text-[#E8F1EE]/40 mt-0.5">
                      {new Date(a.created_at).toLocaleString()}
                    </div>
                  </div>
                  {a.status === 'active' && (
                    <button onClick={() => onAckAlert(a.alert_id)} className="text-[10px] px-1.5 py-0.5 rounded bg-[#1F3437] text-[#3DBB7A]">
                      Ack
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({ title, value, icon }) {
  return (
    <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-3.5 flex items-center justify-between">
      <div>
        <div className="text-[11px] text-[#E8F1EE]/60">{title}</div>
        <div className="text-xl font-bold text-[#E8F1EE] mt-0.5">{value}</div>
      </div>
      <div className="p-2 rounded-lg bg-[#0B1416] border border-[#1F3437]">{icon}</div>
    </div>
  );
}

function CircularGauge({ label, value, unit, max }) {
  const pct = Math.min(100, Math.max(5, Math.round((value / max) * 100)));
  const r = 22;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  return (
    <div className="p-2 rounded-lg bg-[#0B1416] border border-[#1F3437] flex items-center gap-2.5">
      <svg width="54" height="54" className="shrink-0 -rotate-90">
        <circle cx="27" cy="27" r={r} stroke="#1F3437" strokeWidth="5" fill="none" />
        <circle
          cx="27"
          cy="27"
          r={r}
          stroke="#3DBB7A"
          strokeWidth="5"
          fill="none"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <div>
        <div className="text-xs font-bold text-[#E8F1EE]">
          {value} <span className="text-[10px] font-normal text-[#E8F1EE]/60">{unit}</span>
        </div>
        <div className="text-[10px] text-[#E8F1EE]/60">{label}</div>
      </div>
    </div>
  );
}
