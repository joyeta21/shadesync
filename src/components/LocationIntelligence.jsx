import React, { useEffect, useState } from 'react';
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
  AlertTriangle,
  Bell,
  CloudRain,
  Crosshair,
  Flame,
  Gauge,
  MapPin,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Thermometer,
  Trash2,
  Wind,
} from 'lucide-react';

const RISK_STYLE = {
  LOW: { color: '#3DBB7A', bg: 'bg-[#3DBB7A]/15 text-[#3DBB7A] border-[#3DBB7A]/30' },
  MODERATE: { color: '#f59e0b', bg: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
  HIGH: { color: '#f97316', bg: 'bg-orange-500/15 text-orange-400 border-orange-500/30' },
  CRITICAL: { color: '#ef4444', bg: 'bg-red-500/15 text-red-400 border-red-500/30' },
};

export default function LocationIntelligence() {
  const [locations, setLocations] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [alertFilter, setAlertFilter] = useState('ALL');
  const [settings, setSettings] = useState(null);
  const [showSettings, setShowSettings] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notifStatus, setNotifStatus] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  // Demo simulation state (clearly labelled)
  const [simTemp, setSimTemp] = useState(39);
  const [simHum, setSimHum] = useState(82);
  const [timeIdx, setTimeIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  const loadAll = async () => {
    try {
      const [lRes, aRes, sRes] = await Promise.all([
        fetch('/api/location-monitor/locations'),
        fetch('/api/location-monitor/alerts'),
        fetch('/api/location-monitor/settings'),
      ]);
      const locs = await lRes.json();
      setLocations(locs);
      if (locs.length > 0 && !selectedId) setSelectedId(locs[0].id);
      setAlerts(await aRes.json());
      setSettings(await sRes.json());
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAll();
    const id = setInterval(loadAll, 15000);
    return () => clearInterval(id);
  }, []);

  const selected = locations.find((l) => l.id === selectedId) || locations[0] || null;

  const handleSearchAndMonitor = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=1`
      );
      const data = await res.json();
      if (data && data.length > 0) {
        const { lat, lon, display_name } = data[0];
        const addRes = await fetch('/api/location-monitor/locations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: display_name.split(',').slice(0, 2).join(', '),
            lat: parseFloat(lat),
            lng: parseFloat(lon),
          }),
        });
        const newLoc = await addRes.json();
        await loadAll();
        setSelectedId(newLoc.id);
        setSearchQuery('');
      } else {
        alert('Location not found.');
      }
    } catch {
      alert('Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) return alert('Geolocation not supported.');
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const addRes = await fetch('/api/location-monitor/locations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: `My Location (${latitude.toFixed(3)}, ${longitude.toFixed(3)})`,
            lat: latitude,
            lng: longitude,
          }),
        });
        const newLoc = await addRes.json();
        await loadAll();
        setSelectedId(newLoc.id);
        setLoading(false);
      },
      () => {
        alert('Location permission denied.');
        setLoading(false);
      }
    );
  };

  const handleRefresh = async (simulateObj = null) => {
    if (!selected) return;
    setLoading(true);
    try {
      await fetch(`/api/location-monitor/locations/${selected.id}/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(simulateObj ? { simulate: simulateObj } : {}),
      });
      await loadAll();
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePause = async (loc) => {
    await fetch(`/api/location-monitor/locations/${loc.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: loc.status === 'active' ? 'paused' : 'active' }),
    });
    await loadAll();
  };

  const handleDelete = async (id) => {
    await fetch(`/api/location-monitor/locations/${id}`, { method: 'DELETE' });
    if (selectedId === id) setSelectedId(null);
    await loadAll();
  };

  const handleEnableNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setNotifStatus(perm);
    if (perm === 'granted' && 'serviceWorker' in navigator) {
      try {
        await navigator.serviceWorker.register('/sw.js');
        new Notification('ShadeSync Notifications Enabled', {
          body: 'You will receive alerts when monitored locations cross heat-risk thresholds.',
        });
      } catch {
        // ignore
      }
    }
  };

  const handleSaveSettings = async (newSettings) => {
    const res = await fetch('/api/location-monitor/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newSettings),
    });
    setSettings(await res.json());
    setShowSettings(false);
  };

  const filteredAlerts = alerts.filter((a) => {
    if (alertFilter === 'ALL') return true;
    if (alertFilter === 'CRITICAL') return a.category === 'CRITICAL';
    return a.type.toUpperCase() === alertFilter;
  });

  useEffect(() => {
    if (!playing || !selected?.hourly?.length) return;
    const id = setInterval(() => {
      setTimeIdx((prev) => (prev + 1) % selected.hourly.length);
    }, 1000 / speed);
    return () => clearInterval(id);
  }, [playing, speed, selected?.hourly?.length]);

  const obs = selected?.observation;
  const risk = selected?.risk;
  const riskStyle = RISK_STYLE[risk?.category || 'LOW'];

  return (
    <div className="space-y-5">
      {/* Section A: Header */}
      <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#E8F1EE] tracking-tight">
            SHADE SYNC
          </h1>
          <p className="text-xs text-[#E8F1EE]/65 mt-0.5">
            Personalised environmental monitoring, heat-risk prediction and intelligent alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleEnableNotifications}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
              notifStatus === 'granted'
                ? 'bg-[#3DBB7A]/15 text-[#3DBB7A] border-[#3DBB7A]/30'
                : 'bg-[#0B1416] text-[#E8F1EE] border-[#1F3437] hover:border-[#3DBB7A]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            {notifStatus === 'granted' ? 'Notifications Enabled' : 'Enable Notifications'}
          </button>

          <button
            onClick={() => setShowSettings((s) => !s)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0B1416] text-[#E8F1EE] border border-[#1F3437] hover:border-[#3DBB7A]"
          >
            <Settings className="w-3.5 h-3.5 text-[#3DBB7A]" />
            Preferences
          </button>
        </div>
      </div>

      {/* Section B: Location Selector & Saved Locations */}
      <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSearchAndMonitor} className="flex items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#E8F1EE]/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search location (e.g. Sunkenahalli, Bengaluru)..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#0B1416] border border-[#1F3437] rounded-lg text-[#E8F1EE] focus:outline-none focus:border-[#3DBB7A]"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3DBB7A] text-[#0B1416] text-xs font-bold hover:bg-[#34a369]"
            >
              <Plus className="w-3.5 h-3.5" />
              {searching ? 'Adding...' : 'MONITOR THIS LOCATION'}
            </button>
          </form>

          <button
            onClick={handleUseMyLocation}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B1416] border border-[#1F3437] text-xs font-semibold text-[#3DBB7A] hover:border-[#3DBB7A]"
          >
            <Crosshair className="w-3.5 h-3.5" />
            My Location
          </button>
        </div>

        {/* Saved Monitored Locations Pills */}
        {locations.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {locations.map((loc) => (
              <div
                key={loc.id}
                onClick={() => setSelectedId(loc.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs cursor-pointer transition ${
                  loc.id === selected?.id
                    ? 'bg-[#3DBB7A]/15 border-[#3DBB7A] text-[#E8F1EE]'
                    : 'bg-[#0B1416] border-[#1F3437] text-[#E8F1EE]/70 hover:border-[#3DBB7A]/50'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 text-[#3DBB7A]" />
                <span className="font-semibold">{loc.name}</span>
                {loc.risk && (
                  <span className={`text-[10px] px-1.5 py-0.5 rounded border ${RISK_STYLE[loc.risk.category]?.bg}`}>
                    {loc.risk.score}
                  </span>
                )}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleTogglePause(loc);
                  }}
                  title={loc.status === 'active' ? 'Pause' : 'Resume'}
                  className="text-[#E8F1EE]/60 hover:text-[#3DBB7A]"
                >
                  {loc.status === 'active' ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(loc.id);
                  }}
                  title="Remove"
                  className="text-[#E8F1EE]/40 hover:text-red-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {!selected ? (
        <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-10 text-center text-sm text-[#E8F1EE]/60">
          Search for a location above or click <b>My Location</b> to start continuous monitoring.
        </div>
      ) : (
        <>
          {selected.error && (
            <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-xs text-red-300">
              {selected.error}
            </div>
          )}

          {/* Timeline Slider */}
          {selected.hourly?.length > 0 && (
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
                max={selected.hourly.length - 1}
                value={timeIdx}
                onChange={(e) => setTimeIdx(Number(e.target.value))}
                className="flex-1 accent-[#3DBB7A]"
              />
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2 py-0.5 rounded bg-[#0B1416] border border-[#1F3437] text-[#3DBB7A] font-semibold">
                  {timeIdx === 0 ? 'Now' : 'Forecast'}
                </span>
                <span className="font-mono text-[#E8F1EE]/80">
                  {new Date(selected.hourly[timeIdx]?.time || Date.now()).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            </div>
          )}

          {/* Section C: Current Environmental Conditions (8 Metric Cards) */}
          <div className="flex items-center justify-between">
            <div className="text-xs text-[#E8F1EE]/70">
              Source: <span className="text-[#3DBB7A] font-semibold">{obs?.source || 'Open-Meteo'}</span> •
              Updated: {obs?.timestamp ? new Date(obs.timestamp).toLocaleTimeString() : '—'}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleRefresh(null)}
                disabled={loading}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111F22] border border-[#1F3437] text-xs font-semibold text-[#3DBB7A] hover:border-[#3DBB7A]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh Live Weather
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            <MetricCard label="Temperature" value={obs?.temperature != null ? `${obs.temperature}°C` : 'N/A'} icon={<Thermometer className="w-4 h-4 text-orange-400" />} />
            <MetricCard label="Feels-like" value={obs?.apparent_temperature != null ? `${obs.apparent_temperature}°C` : 'N/A'} icon={<Flame className="w-4 h-4 text-red-400" />} />
            <MetricCard label="Humidity" value={obs?.humidity != null ? `${obs.humidity}%` : 'N/A'} icon={<Gauge className="w-4 h-4 text-[#3DBB7A]" />} />
            <MetricCard label="Wind Speed" value={obs?.wind_speed != null ? `${obs.wind_speed} km/h` : 'N/A'} icon={<Wind className="w-4 h-4 text-[#3DBB7A]" />} />
            <MetricCard label="Wind Gusts" value={obs?.wind_gusts != null ? `${obs.wind_gusts} km/h` : 'N/A'} icon={<Wind className="w-4 h-4 text-amber-400" />} />
            <MetricCard label="UV Index" value={obs?.uv_index != null ? obs.uv_index : 'N/A'} icon={<Sun className="w-4 h-4 text-yellow-400" />} />
            <MetricCard label="Solar Rad." value={obs?.solar_radiation != null ? `${obs.solar_radiation} W/m²` : 'N/A'} icon={<Sun className="w-4 h-4 text-orange-400" />} />
            <MetricCard label="Precip Prob." value={obs?.precipitation_probability != null ? `${obs.precipitation_probability}%` : 'N/A'} icon={<CloudRain className="w-4 h-4 text-sky-400" />} />
          </div>

          {/* Section D & Peak Prediction */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Heat-Risk Overview */}
            <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E8F1EE]/80">
                  ShadeSync Heat-Risk Score
                </h2>
                {risk && (
                  <span className={`text-[10px] px-2 py-0.5 rounded border font-bold ${riskStyle.bg}`}>
                    {risk.category}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4">
                <div
                  className="w-20 h-20 rounded-full flex items-center justify-center border-4 text-2xl font-bold shrink-0"
                  style={{ borderColor: riskStyle.color, color: riskStyle.color }}
                >
                  {risk?.score ?? '—'}
                </div>
                <div className="text-xs space-y-1">
                  <p className="text-[#E8F1EE]/90">{risk?.explanation}</p>
                  <p className="text-[10px] text-[#E8F1EE]/50">{risk?.model}</p>
                </div>
              </div>

              {risk?.factors && (
                <div className="pt-2 border-t border-[#1F3437] flex flex-wrap gap-1.5">
                  {risk.factors.map((f, i) => (
                    <span key={i} className="text-[10px] px-2 py-0.5 rounded bg-[#0B1416] border border-[#1F3437] text-[#E8F1EE]/80">
                      {f}
                    </span>
                  ))}
                </div>
              )}

              {/* Clearly-labelled Demo Simulation Mode */}
              <div className="pt-2 border-t border-[#1F3437] space-y-2">
                <div className="text-[10px] font-semibold text-amber-400 uppercase">
                  Demo Simulation Mode (Testing Only)
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <label className="text-[#E8F1EE]/70">Temp °C:</label>
                  <input
                    type="number"
                    value={simTemp}
                    onChange={(e) => setSimTemp(Number(e.target.value))}
                    className="w-16 px-2 py-1 rounded bg-[#0B1416] border border-[#1F3437] text-[#E8F1EE]"
                  />
                  <label className="text-[#E8F1EE]/70">Hum %:</label>
                  <input
                    type="number"
                    value={simHum}
                    onChange={(e) => setSimHum(Number(e.target.value))}
                    className="w-16 px-2 py-1 rounded bg-[#0B1416] border border-[#1F3437] text-[#E8F1EE]"
                  />
                  <button
                    onClick={() => handleRefresh({ temperature: simTemp, apparent_temperature: simTemp + 3, humidity: simHum })}
                    className="px-2.5 py-1 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[11px] font-semibold"
                  >
                    Simulate
                  </button>
                </div>
              </div>
            </div>

            {/* Expected Temperature Peak */}
            <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E8F1EE]/80">
                Expected Temperature Peak (Next 24h)
              </h2>
              {selected.peak ? (
                <div className="space-y-2.5 text-xs">
                  <div className="p-3 rounded-lg bg-[#0B1416] border border-[#1F3437] flex items-center justify-between">
                    <span className="text-[#E8F1EE]/70">Maximum Temperature</span>
                    <span className="text-lg font-bold text-orange-400">{selected.peak.maxTemp}°C</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437]">
                      <div className="text-[10px] text-[#E8F1EE]/60">Expected Peak Hour</div>
                      <div className="font-bold text-[#3DBB7A] mt-0.5">
                        {new Date(selected.peak.peakTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437]">
                      <div className="text-[10px] text-[#E8F1EE]/60">Minimum Temp</div>
                      <div className="font-bold text-[#E8F1EE] mt-0.5">{selected.peak.minTemp}°C</div>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437] flex items-center justify-between">
                    <span className="text-[#E8F1EE]/70">Peak Risk Category</span>
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${RISK_STYLE[selected.peak.peakRiskCategory]?.bg}`}>
                      {selected.peak.peakRiskCategory} ({selected.peak.peakRiskScore}/100)
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#E8F1EE]/50">No hourly forecast available.</p>
              )}
            </div>

            {/* Section F: Upcoming Weather & Heat Risks */}
            <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E8F1EE]/80">
                UPCOMING WEATHER & HEAT RISKS
              </h2>
              <div className="space-y-2 text-xs">
                {selected.peak && (
                  <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437]">
                    Peak heat of <b>{selected.peak.maxTemp}°C</b> expected at{' '}
                    <b>{new Date(selected.peak.peakTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</b>.
                  </div>
                )}
                {obs?.humidity >= 75 && (
                  <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437]">
                    High humidity ({obs.humidity}%) may increase thermal discomfort.
                  </div>
                )}
                {obs?.precipitation_probability >= 40 && (
                  <div className="p-2.5 rounded-lg bg-[#0B1416] border border-[#1F3437]">
                    Rain probability is {obs.precipitation_probability}%.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Section E: 24-Hour & 7-Day Forecast Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-4">
              <h3 className="text-xs font-semibold uppercase text-[#E8F1EE]/80 mb-3">
                24-Hour Temperature & Heat-Risk Forecast
              </h3>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={selected.hourly || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1F3437" />
                    <XAxis
                      dataKey="time"
                      tickFormatter={(t) => new Date(t).getHours() + ':00'}
                      stroke="#64748b"
                      fontSize={10}
                    />
                    <YAxis stroke="#64748b" fontSize={10} />
                    <Tooltip contentStyle={{ backgroundColor: '#0B1416', borderColor: '#1F3437', fontSize: '11px' }} />
                    <Area type="monotone" dataKey="temperature" name="Temp (°C)" stroke="#f97316" fill="#f9731633" />
                    <Area type="monotone" dataKey="riskScore" name="Risk Score" stroke="#3DBB7A" fill="#3DBB7A33" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-4">
              <h3 className="text-xs font-semibold uppercase text-[#E8F1EE]/80 mb-3">
                7-Day Temperature Outlook (Min / Max)
              </h3>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={selected.daily || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1F3437" />
                    <XAxis dataKey="date" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={10} />
                    <Tooltip contentStyle={{ backgroundColor: '#0B1416', borderColor: '#1F3437', fontSize: '11px' }} />
                    <Bar dataKey="tempMax" name="Max °C" fill="#f97316" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="tempMin" name="Min °C" fill="#3DBB7A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Section G: Alert Centre */}
          <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E8F1EE]/80 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                Location Alert Centre
              </h2>
              <div className="flex gap-1 text-[11px]">
                {['ALL', 'HEAT', 'WEATHER', 'FORECAST', 'CRITICAL'].map((f) => (
                  <button
                    key={f}
                    onClick={() => setAlertFilter(f)}
                    className={`px-2.5 py-1 rounded border ${
                      alertFilter === f ? 'bg-[#3DBB7A] text-[#0B1416] font-bold border-[#3DBB7A]' : 'border-[#1F3437] text-[#E8F1EE]/70'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
              {filteredAlerts.length === 0 ? (
                <p className="text-[#E8F1EE]/50 py-3 text-center">No alerts matching this filter.</p>
              ) : (
                filteredAlerts.map((a) => (
                  <div
                    key={a.id}
                    className="p-3 rounded-lg bg-[#0B1416] border border-[#1F3437] flex flex-wrap items-start justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 font-semibold text-[#E8F1EE]">
                        <span>{a.title}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded border ${RISK_STYLE[a.category]?.bg}`}>
                          {a.category}
                        </span>
                        <span className="text-[10px] text-[#E8F1EE]/50">{a.locationName}</span>
                      </div>
                      <p className="text-[#E8F1EE]/75">{a.message}</p>
                      <p className="text-[10px] text-[#3DBB7A]">Action: {a.recommendedAction}</p>
                      <p className="text-[10px] text-[#E8F1EE]/40">{new Date(a.createdAt).toLocaleString()}</p>
                    </div>
                    {!a.acknowledged && (
                      <button
                        onClick={async () => {
                          await fetch(`/api/location-monitor/alerts/${a.id}/ack`, { method: 'POST' });
                          loadAll();
                        }}
                        className="px-2.5 py-1 rounded bg-[#1F3437] text-[#3DBB7A] text-[10px] font-semibold"
                      >
                        Acknowledge
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}

      {/* User Settings Modal */}
      {showSettings && settings && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#111F22] border border-[#1F3437] rounded-2xl p-6 max-w-md w-full space-y-4 text-xs">
            <h3 className="text-base font-bold text-[#E8F1EE]">Monitoring Preferences</h3>
            <div className="space-y-2.5">
              <label className="flex items-center justify-between">
                <span>Temperature Alert Threshold (°C)</span>
                <input
                  type="number"
                  value={settings.tempThreshold}
                  onChange={(e) => setSettings({ ...settings, tempThreshold: Number(e.target.value) })}
                  className="w-20 px-2 py-1 rounded bg-[#0B1416] border border-[#1F3437]"
                />
              </label>
              <label className="flex items-center justify-between">
                <span>Humidity Alert Threshold (%)</span>
                <input
                  type="number"
                  value={settings.humidityThreshold}
                  onChange={(e) => setSettings({ ...settings, humidityThreshold: Number(e.target.value) })}
                  className="w-20 px-2 py-1 rounded bg-[#0B1416] border border-[#1F3437]"
                />
              </label>
              <label className="flex items-center justify-between">
                <span>Wind Speed Threshold (km/h)</span>
                <input
                  type="number"
                  value={settings.windThreshold}
                  onChange={(e) => setSettings({ ...settings, windThreshold: Number(e.target.value) })}
                  className="w-20 px-2 py-1 rounded bg-[#0B1416] border border-[#1F3437]"
                />
              </label>
              <label className="flex items-center justify-between">
                <span>Alert Cooldown (minutes)</span>
                <input
                  type="number"
                  value={settings.cooldownMinutes}
                  onChange={(e) => setSettings({ ...settings, cooldownMinutes: Number(e.target.value) })}
                  className="w-20 px-2 py-1 rounded bg-[#0B1416] border border-[#1F3437]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowSettings(false)}
                className="px-3 py-1.5 rounded bg-[#0B1416] border border-[#1F3437]"
              >
                Cancel
              </button>
              <button
                onClick={() => handleSaveSettings(settings)}
                className="px-4 py-1.5 rounded bg-[#3DBB7A] text-[#0B1416] font-bold"
              >
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({ label, value, icon }) {
  return (
    <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-3 flex flex-col justify-between">
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-[#E8F1EE]/60">{label}</span>
        {icon}
      </div>
      <div className="text-base font-bold text-[#E8F1EE] mt-1.5">{value}</div>
    </div>
  );
}
