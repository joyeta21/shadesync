import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Cpu,
  Droplets,
  FileText,
  LayoutDashboard,
  Map,
  MapPin,
  Settings,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import HomePage from './components/HomePage';
import GeoOverview from './components/GeoOverview';
import HeatIntelligenceMap from './components/HeatIntelligenceMap';
import SensorNetwork from './components/SensorNetwork';
import AutonomousCooling from './components/AutonomousCooling';
import AnalyticsResilience from './components/AnalyticsResilience';
import LocationIntelligence from './components/LocationIntelligence';

const DEFAULT_WEATHER_LAYERS = [
  { id: 'heatRisk', label: 'Heat Risk', enabled: true, opacity: 0.85, blend: 'normal' },
  { id: 'temperature', label: 'Temperature', enabled: false, opacity: 0.7, blend: 'screen' },
  { id: 'humidity', label: 'Humidity', enabled: false, opacity: 0.6, blend: 'normal' },
  { id: 'wind', label: 'Wind', enabled: false, opacity: 0.6, blend: 'normal' },
  { id: 'solar', label: 'Solar Radiation', enabled: false, opacity: 0.7, blend: 'screen' },
];

const SIDEBAR_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'location-intelligence', label: 'Location Intelligence', icon: MapPin },
  { id: 'map', label: 'Heat Map', icon: Map },
  { id: 'sensors', label: 'Sensors', icon: Cpu },
  { id: 'cooling', label: 'Cooling', icon: Droplets },
  { id: 'analytics', label: 'Analytics', icon: Activity },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [route, setRoute] = useState(
    window.location.pathname === '/dashboard' ||
      window.location.pathname === '/location-intelligence' ||
      window.location.pathname === '/location-monitor'
      ? window.location.pathname
      : '/'
  );
  const [activeView, setActiveView] = useState(
    window.location.pathname === '/location-intelligence' || window.location.pathname === '/location-monitor'
      ? 'location-intelligence'
      : 'overview'
  );
  const [role, setRole] = useState('Operator');
  const [selectedZoneId, setSelectedZoneId] = useState('Z-01');

  const [showLocationPrompt, setShowLocationPrompt] = useState(true);
  const [userLocation, setUserLocation] = useState(null);
  const [openMeteo, setOpenMeteo] = useState(null);
  const watchIdRef = useRef(null);

  const [layers, setLayers] = useState({
    heatZones: true,
    sensors: true,
    cooling: true,
    predictions: true,
  });

  const [weatherLayers, setWeatherLayers] = useState(DEFAULT_WEATHER_LAYERS);
  const [gridCells, setGridCells] = useState([]);
  const [gridLoading, setGridLoading] = useState(false);
  const [hourlyData, setHourlyData] = useState(null);
  const [nowIdx, setNowIdx] = useState(168);
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  );
  const [lastUpdated, setLastUpdated] = useState(null);
  const [liveClock, setLiveClock] = useState(new Date());

  const [zones, setZones] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [coolingEvents, setCoolingEvents] = useState([]);
  const [analyticsTrends, setAnalyticsTrends] = useState([]);
  const [bufferedCount, setBufferedCount] = useState(0);
  const [simState, setSimState] = useState({
    running: true,
    scenario: 'normal',
    emergencyStop: false,
    offlineMode: false,
    centerLat: 12.9716,
    centerLng: 77.5946,
    locationName: 'Central Plaza',
    tickCount: 0,
    totalWaterEstLiters: 0,
    totalEnergyEstKwh: 0,
  });

  const navigateTo = (path) => {
    window.history.pushState({}, '', path);
    setRoute(path);
  };

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname === '/dashboard' ? '/dashboard' : '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const t = setInterval(() => setLiveClock(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Fetch Open-Meteo current weather (Modelled) + timezone
  const fetchOpenMeteo = async (lat, lng) => {
    try {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,shortwave_radiation&timezone=auto`
      );
      const data = await res.json();
      if (data.timezone && data.timezone !== 'UTC') setTimezone(data.timezone);
      if (data.current) {
        setOpenMeteo({
          temperature: data.current.temperature_2m,
          humidity: data.current.relative_humidity_2m,
          solar: data.current.shortwave_radiation,
        });
      }
    } catch {
      // ignore if offline
    }
  };

  const analyzeGrid = async (bounds) => {
    setGridLoading(true);
    try {
      const res = await fetch('/api/grid/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bounds),
      });
      const data = await res.json();
      if (data.cells) setGridCells(data.cells);
      if (data.hourly) setHourlyData(data.hourly);
      if (typeof data.nowIdx === 'number') setNowIdx(data.nowIdx);
      if (data.timezone && data.timezone !== 'UTC') setTimezone(data.timezone);
      if (data.lastUpdated) setLastUpdated(data.lastUpdated);
    } catch {
      // ignore
    } finally {
      setGridLoading(false);
    }
  };

  // Initial data + WebSocket
  useEffect(() => {
    const fetchInitial = async () => {
      try {
        const [zRes, aRes, cRes, tRes, sRes] = await Promise.all([
          fetch('/api/zones'),
          fetch('/api/alerts'),
          fetch('/api/cooling/events'),
          fetch('/api/analytics/trends'),
          fetch('/api/system/status'),
        ]);
        setZones(await zRes.json());
        setAlerts(await aRes.json());
        setCoolingEvents(await cRes.json());
        setAnalyticsTrends(await tRes.json());
        const status = await sRes.json();
        setSimState(status);
        setBufferedCount(status.bufferedCount || 0);
        fetchOpenMeteo(status.centerLat, status.centerLng);
        analyzeGrid({ centerLat: status.centerLat, centerLng: status.centerLng });
      } catch (err) {
        console.error('Initial fetch failed:', err);
      }
    };
    fetchInitial();

    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsHost = window.location.hostname === 'localhost' ? 'localhost:3001' : window.location.host;
    const ws = new WebSocket(`${wsProtocol}//${wsHost}`);
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === 'TELEMETRY_UPDATE') {
        setZones(msg.zones);
        setAlerts(msg.alerts);
        setCoolingEvents(msg.coolingEvents);
        setSimState(msg.simState);
        setBufferedCount(msg.bufferedCount || 0);
      }
    };
    return () => {
      ws.close();
      if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
    };
  }, []);

  const apiPost = async (url, body = {}) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.json();
  };

  const handleRelocate = async (lat, lng, locationName) => {
    let resolvedName = locationName;
    try {
      const gRes = await fetch(`/api/geocode/reverse?lat=${lat}&lng=${lng}`);
      const gData = await gRes.json();
      if (gData.displayName) resolvedName = gData.displayName;
    } catch {
      // fallback
    }
    const data = await apiPost('/api/zones/relocate', { lat, lng, locationName: resolvedName });
    if (data.zones) setZones(data.zones);
    if (data.simState) setSimState(data.simState);
    fetchOpenMeteo(lat, lng);
    analyzeGrid({ centerLat: lat, centerLng: lng });
  };

  const handleRequestLocation = () => {
    setShowLocationPrompt(false);
    if (!navigator.geolocation) return;
    if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);

    let firstFix = true;
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        setUserLocation({ lat: latitude, lng: longitude, accuracy });
        if (firstFix) {
          firstFix = false;
          handleRelocate(latitude, longitude, 'Your Live GPS Location');
        }
      },
      () => {
        // Permission denied: user can search or pick a place on the map
      },
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
  };

  if (route === '/') {
    return <HomePage onOpenDashboard={() => navigateTo('/dashboard')} />;
  }

  return (
    <div className="min-h-screen bg-[#0B1416] text-[#E8F1EE] flex">
      {/* Left Sidebar (GeoIntelligence style) */}
      <aside className="w-60 shrink-0 bg-[#111F22] border-r border-[#1F3437] flex flex-col justify-between p-4 hidden md:flex">
        <div className="space-y-6">
          <button
            onClick={() => navigateTo('/')}
            className="flex items-center gap-2.5 text-left w-full"
          >
            <div className="w-8 h-8 rounded-lg bg-[#3DBB7A] flex items-center justify-center text-[#0B1416]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-[#E8F1EE]">ShadeSync</div>
              <div className="text-[10px] text-[#3DBB7A]">Urban Heat Intelligence</div>
            </div>
          </button>

          <nav className="space-y-1">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveView(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition ${
                    active
                      ? 'bg-[#3DBB7A]/15 text-[#3DBB7A] border border-[#3DBB7A]/30'
                      : 'text-[#E8F1EE]/70 hover:bg-[#0B1416] hover:text-[#E8F1EE]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Weather Layers with Opacity, Reorder & Reset */}
          <div className="pt-4 border-t border-[#1F3437] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E8F1EE]/60">
                Weather Layers
              </span>
              <button
                onClick={() => setWeatherLayers(DEFAULT_WEATHER_LAYERS)}
                className="text-[10px] text-[#3DBB7A] hover:underline"
              >
                Reset
              </button>
            </div>
            {weatherLayers.map((l, idx) => (
              <div key={l.id} className="space-y-1 bg-[#0B1416] p-2 rounded border border-[#1F3437]">
                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={l.enabled}
                      onChange={() =>
                        setWeatherLayers((prev) =>
                          prev.map((x) => (x.id === l.id ? { ...x, enabled: !x.enabled } : x))
                        )
                      }
                      className="accent-[#3DBB7A]"
                    />
                    {l.label}
                  </label>
                  <div className="flex gap-1 text-[10px] text-[#E8F1EE]/50">
                    {idx > 0 && (
                      <button
                        onClick={() =>
                          setWeatherLayers((prev) => {
                            const arr = [...prev];
                            [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                            return arr;
                          })
                        }
                      >
                        ↑
                      </button>
                    )}
                  </div>
                </div>
                {l.enabled && (
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={l.opacity}
                    onChange={(e) =>
                      setWeatherLayers((prev) =>
                        prev.map((x) => (x.id === l.id ? { ...x, opacity: parseFloat(e.target.value) } : x))
                      )
                    }
                    className="w-full h-1 accent-[#3DBB7A]"
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="text-[10px] text-[#E8F1EE]/50 border-t border-[#1F3437] pt-3">
          Weather: Open-Meteo (Modelled)
          <br />
          Crowd & Devices: Simulated
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-14 border-b border-[#1F3437] bg-[#111F22]/80 px-5 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-[#E8F1EE]/80">
            <MapPin className="w-4 h-4 text-[#3DBB7A]" />
            <span className="font-semibold">{simState.locationName}</span>
          </div>

          <div className="flex items-center gap-4 text-[11px] text-[#E8F1EE]/70">
            <div>
              <span className="font-mono text-[#E8F1EE]">
                {liveClock.toLocaleString('en-US', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'medium' })}
              </span>{' '}
              <span className="text-[#3DBB7A]">({timezone})</span>
            </div>
            {lastUpdated && (
              <div className="hidden lg:block text-[#E8F1EE]/50">
                Data last updated: {new Date(lastUpdated).toLocaleTimeString()}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 bg-[#0B1416] px-3 py-1 rounded-lg border border-[#1F3437] text-xs">
            <UserCheck className="w-3.5 h-3.5 text-[#3DBB7A]" />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="bg-transparent text-[#3DBB7A] font-semibold focus:outline-none cursor-pointer"
            >
              <option value="Admin" className="bg-[#111F22]">Admin</option>
              <option value="Operator" className="bg-[#111F22]">Operator</option>
              <option value="Manager" className="bg-[#111F22]">Manager</option>
              <option value="Citizen" className="bg-[#111F22]">Citizen</option>
            </select>
          </div>
        </header>

        <main className="flex-1 p-5 overflow-y-auto">
          {activeView === 'overview' && (
            <GeoOverview
              zones={zones}
              gridCells={gridCells}
              gridLoading={gridLoading}
              hourlyData={hourlyData}
              nowIdx={nowIdx}
              alerts={alerts}
              simState={simState}
              analyticsTrends={analyticsTrends}
              selectedZoneId={selectedZoneId}
              onSelectZone={setSelectedZoneId}
              onRelocate={handleRelocate}
              onBoundsChange={analyzeGrid}
              weatherLayers={weatherLayers}
              userLocation={userLocation}
              onRequestLocation={handleRequestLocation}
              onAckAlert={(id) => apiPost(`/api/alerts/${id}/ack`)}
            />
          )}
          {activeView === 'location-intelligence' && <LocationIntelligence />}
          {activeView === 'map' && (
            <HeatIntelligenceMap
              gridCells={gridCells}
              gridLoading={gridLoading}
              simState={simState}
              selectedZoneId={selectedZoneId}
              onSelectZone={setSelectedZoneId}
              onRelocate={handleRelocate}
              onBoundsChange={analyzeGrid}
              weatherLayers={weatherLayers}
              userLocation={userLocation}
              onRequestLocation={handleRequestLocation}
            />
          )}
          {activeView === 'sensors' && (
            <SensorNetwork
              zones={zones}
              simState={simState}
              onToggleRun={() => apiPost(simState.running ? '/api/simulation/stop' : '/api/simulation/start')}
              onReset={() => apiPost('/api/simulation/reset')}
              onChangeScenario={(s) => apiPost('/api/simulation/scenario', { scenario: s })}
              onInjectFailure={(type, zone_id) => apiPost('/api/simulation/failure', { type, zone_id })}
            />
          )}
          {activeView === 'cooling' && (
            <AutonomousCooling
              zones={zones}
              coolingEvents={coolingEvents}
              simState={simState}
              role={role}
              onCommandDevice={(id, payload) => apiPost(`/api/cooling/${id}/command`, { ...payload, role })}
              onEmergencyStop={(active) => apiPost('/api/cooling/emergency-stop', { active })}
            />
          )}
          {(activeView === 'analytics' || activeView === 'reports') && (
            <AnalyticsResilience
              zones={zones}
              analyticsTrends={analyticsTrends}
              simState={simState}
              bufferedCount={bufferedCount}
              alerts={alerts}
            />
          )}
          {activeView === 'settings' && (
            <div className="bg-[#111F22] border border-[#1F3437] rounded-xl p-6 max-w-xl space-y-4">
              <h2 className="text-lg font-bold">Settings & Provenance</h2>
              <p className="text-xs text-[#E8F1EE]/70">
                Weather metrics (temperature, humidity, solar radiation) are fetched from Open-Meteo and labelled <b>Modelled</b>. Crowd density, water pressure, and cooling actuators are <b>Simulated</b>.
              </p>
              <button
                onClick={handleRequestLocation}
                className="px-4 py-2 rounded-lg bg-[#3DBB7A] text-[#0B1416] text-xs font-bold"
              >
                Re-sync Live GPS Location
              </button>
            </div>
          )}
        </main>
      </div>

      {/* Location Permission Explanation Modal */}
      {showLocationPrompt && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111F22] border border-[#1F3437] rounded-2xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center gap-2.5 text-[#3DBB7A]">
              <MapPin className="w-5 h-5" />
              <h2 className="text-base font-bold text-[#E8F1EE]">Enable Live Location</h2>
            </div>
            <p className="text-xs text-[#E8F1EE]/75 leading-relaxed">
              ShadeSync uses your live GPS location to center the 360° map on your area,
              create 5 local heat-monitoring zones around you, and fetch real-time
              Open-Meteo weather data. If you decline, you can search any city instead.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowLocationPrompt(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0B1416] border border-[#1F3437] text-[#E8F1EE]/80"
              >
                Search Manually
              </button>
              <button
                onClick={handleRequestLocation}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-[#3DBB7A] text-[#0B1416]"
              >
                Allow GPS Location
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
