import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import {
  Compass,
  Crosshair,
  Loader2,
  RotateCw,
  Search,
} from 'lucide-react';

const RISK_COLORS = {
  Low: '#3DBB7A',
  Moderate: '#f59e0b',
  High: '#f97316',
  Critical: '#ef4444',
};

export default function HeatIntelligenceMap({
  gridCells = [],
  gridLoading = false,
  simState,
  selectedZoneId,
  onSelectZone,
  onRelocate,
  onBoundsChange,
  weatherLayers = [],
  userLocation,
  onRequestLocation,
  coolerRoute = null,
  compact = false,
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const popupRef = useRef(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [orbiting, setOrbiting] = useState(false);
  const [riskFilter, setRiskFilter] = useState('ALL');
  const [heatMode, setHeatMode] = useState('relative');
  const [mapLoaded, setMapLoaded] = useState(false);

  const heatLayer = weatherLayers.find((l) => l.id === 'heatRisk') || { enabled: true, opacity: 0.85 };

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: {
        version: 8,
        sources: {
          'esri-satellite': {
            type: 'raster',
            tiles: [
              'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            attribution: '© Esri, Maxar, Earthstar Geographics | © OpenStreetMap contributors',
          },
        },
        layers: [
          {
            id: 'esri-satellite-layer',
            type: 'raster',
            source: 'esri-satellite',
            paint: {
              'raster-brightness-max': 0.55,
              'raster-saturation': -0.25,
              'raster-contrast': 0.15,
            },
          },
        ],
      },
      center: [simState.centerLng, simState.centerLat],
      zoom: 15.2,
      pitch: 55,
      maxPitch: 70,
      bearing: -15,
      antialias: true,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 100, unit: 'metric' }), 'bottom-left');

    map.on('load', () => {
      map.addSource('heat-zones', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'heat-zones-layer',
        type: 'heatmap',
        source: 'heat-zones',
        paint: {
          'heatmap-weight': ['interpolate', ['linear'], ['get', 'weight'], 0, 0.15, 1, 1],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 10, 1.4, 18, 2.4],
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0, 'rgba(0, 0, 0, 0)',
            0.12, 'rgba(37, 99, 235, 0.45)',
            0.3, 'rgba(16, 185, 129, 0.72)',
            0.52, 'rgba(250, 204, 21, 0.85)',
            0.74, 'rgba(249, 115, 22, 0.92)',
            1, 'rgba(220, 38, 38, 1)',
          ],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 10, 38, 14, 70, 17, 115],
          'heatmap-opacity': 0.78,
        },
      });
      setMapLoaded(true);

      map.addSource('user-accuracy', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'user-accuracy-fill',
        type: 'fill',
        source: 'user-accuracy',
        paint: { 'fill-color': '#3DBB7A', 'fill-opacity': 0.14 },
      });

      map.addLayer({
        id: 'user-accuracy-outline',
        type: 'line',
        source: 'user-accuracy',
        paint: { 'line-color': '#3DBB7A', 'line-width': 1.5, 'line-opacity': 0.7 },
      });

      map.addSource('cooler-route', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'cooler-route-line',
        type: 'line',
        source: 'cooler-route',
        paint: {
          'line-color': '#3DBB7A',
          'line-width': 3,
          'line-dasharray': [2, 2],
        },
      });
    });

    // Click any map point -> reverse geocode & show popup
    map.on('click', async (e) => {
      const { lng, lat } = e.lngLat;
      try {
        const res = await fetch(`/api/geocode/reverse?lat=${lat}&lng=${lng}`);
        const geo = await res.json();
        if (popupRef.current) popupRef.current.remove();
        popupRef.current = new maplibregl.Popup({ offset: 12, closeButton: true })
          .setLngLat([lng, lat])
          .setHTML(`
            <div style="background:#111F22;color:#E8F1EE;padding:8px;border-radius:6px;font-size:11px;">
              <div style="font-weight:700;color:#3DBB7A;">${geo.displayName}</div>
              <div style="opacity:0.7;">${lat.toFixed(4)}, ${lng.toFixed(4)}</div>
              <div style="font-size:9px;opacity:0.5;margin-top:2px;">© OpenStreetMap contributors</div>
            </div>
          `)
          .addTo(map);
      } catch {
        // ignore
      }
    });

    // Recalculate grid on large map move
    map.on('moveend', () => {
      if (!onBoundsChange) return;
      const b = map.getBounds();
      onBoundsChange({
        north: b.getNorth(),
        south: b.getSouth(),
        east: b.getEast(),
        west: b.getWest(),
        centerLat: map.getCenter().lat,
        centerLng: map.getCenter().lng,
      });
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!orbiting || !mapRef.current) return;
    let frameId;
    const rotate = () => {
      if (mapRef.current) {
        mapRef.current.rotateTo((mapRef.current.getBearing() + 0.25) % 360, { duration: 0 });
      }
      frameId = requestAnimationFrame(rotate);
    };
    frameId = requestAnimationFrame(rotate);
    return () => cancelAnimationFrame(frameId);
  }, [orbiting]);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.flyTo({
      center: [simState.centerLng, simState.centerLat],
      zoom: 15.2,
      pitch: 55,
      essential: true,
    });
  }, [simState.centerLat, simState.centerLng]);

  // Update cooler route line
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const src = map.getSource('cooler-route');
    if (!src) return;
    if (coolerRoute && coolerRoute.from && coolerRoute.to) {
      src.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: [coolerRoute.from, coolerRoute.to],
            },
          },
        ],
      });
    } else {
      src.setData({ type: 'FeatureCollection', features: [] });
    }
  }, [coolerRoute]);

  // Update heatmap opacity & data from 49-cell grid
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const filtered =
      riskFilter === 'ALL' ? gridCells : gridCells.filter((c) => c.category === riskFilter);

    const minScore = filtered.length ? Math.min(...filtered.map((c) => c.score)) : 0;
    const maxScore = filtered.length ? Math.max(...filtered.map((c) => c.score)) : 100;
    const span = Math.max(1, maxScore - minScore);

    // Interpolate dense sub-points between grid cells for continuous, organic heat patches
    const denseFeatures = [];
    if (heatLayer.enabled && filtered.length) {
      filtered.forEach((c) => {
        const w = heatMode === 'relative' ? (c.score - minScore) / span : c.score / 100;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            denseFeatures.push({
              type: 'Feature',
              properties: { weight: Math.max(0.05, w) },
              geometry: {
                type: 'Point',
                coordinates: [c.lng + dx * 0.0012, c.lat + dy * 0.0012],
              },
            });
          }
        }
      });
    }

    const heatSource = map.getSource('heat-zones');
    if (heatSource) {
      heatSource.setData({
        type: 'FeatureCollection',
        features: denseFeatures,
      });
    }
    if (map.getLayer('heat-zones-layer')) {
      map.setPaintProperty('heat-zones-layer', 'heatmap-opacity', heatLayer.enabled ? Math.min(0.75, heatLayer.opacity) : 0);
    }

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    // Show round pins for sampled/hot cells to keep map crisp
    filtered
      .filter((_, idx) => idx % 2 === 0 || filtered[idx].score >= 70)
      .forEach((c) => {
        const color = RISK_COLORS[c.category] || '#3DBB7A';
        const isSelected = c.id === selectedZoneId;
        const el = document.createElement('div');
        el.className = 'cursor-pointer';
        el.title = `Cell ${c.id} • Risk Score: ${c.score}/100 (${c.category})`;
        el.innerHTML = `
          <div style="
            width:${isSelected ? '28px' : '22px'};
            height:${isSelected ? '28px' : '22px'};
            border-radius:9999px;
            background:${color};
            border:2px solid #E8F1EE;
            display:flex;
            align-items:center;
            justify-content:center;
            color:#0B1416;
            font-weight:800;
            font-size:10px;
            transform:translate(-50%,-50%);
          ">${c.score}</div>
        `;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          onSelectZone && onSelectZone(c.id);
        });
        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([c.lng, c.lat])
          .addTo(map);
        markersRef.current.push(marker);
      });
  }, [gridCells, selectedZoneId, riskFilter, heatLayer.enabled, heatLayer.opacity, heatMode, mapLoaded]);

  const handleSearchLocation = async (e) => {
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
        await onRelocate(parseFloat(lat), parseFloat(lon), display_name.split(',')[0]);
      } else {
        alert('Location not found.');
      }
    } catch {
      alert('Location search failed.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#111F22] border border-[#1F3437] rounded-xl p-2.5">
        <form onSubmit={handleSearchLocation} className="flex items-center gap-2 flex-1 min-w-[200px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#E8F1EE]/50 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search place & press Enter..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[#0B1416] border border-[#1F3437] rounded-lg text-[#E8F1EE] placeholder-[#E8F1EE]/40 focus:outline-none focus:border-[#3DBB7A]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#3DBB7A] text-[#0B1416] hover:bg-[#34a369] transition"
          >
            {searching ? '...' : 'Go'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          {gridLoading && (
            <span className="flex items-center gap-1 text-[11px] text-[#3DBB7A] mr-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Analyzing 49 cells...
            </span>
          )}
          <button
            onClick={onRequestLocation}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0B1416] text-[#3DBB7A] border border-[#1F3437] hover:border-[#3DBB7A] transition"
          >
            <Crosshair className="w-3.5 h-3.5" />
            My location
          </button>
          <button
            onClick={() => setOrbiting((o) => !o)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition ${
              orbiting
                ? 'bg-[#3DBB7A] text-[#0B1416] border-[#3DBB7A]'
                : 'bg-[#0B1416] text-[#E8F1EE] border-[#1F3437] hover:border-[#3DBB7A]'
            }`}
          >
            <RotateCw className={`w-3.5 h-3.5 ${orbiting ? 'animate-spin' : ''}`} />
            Orbit
          </button>
          <button
            onClick={() => mapRef.current?.easeTo({ bearing: 0, pitch: 55, duration: 500 })}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0B1416] text-[#E8F1EE] border border-[#1F3437] hover:border-[#3DBB7A]"
          >
            <Compass className="w-3.5 h-3.5 text-[#3DBB7A]" />
            North
          </button>
        </div>
      </div>

      <div
        className={`relative rounded-xl overflow-hidden border border-[#1F3437] bg-[#0B1416] ${
          compact ? 'h-[360px]' : 'h-[520px]'
        }`}
      >
        <div ref={mapContainerRef} className="w-full h-full" />

        <div className="absolute top-3 left-3 flex items-center gap-1 bg-[#111F22]/90 backdrop-blur-md border border-[#1F3437] rounded-lg p-1 text-[11px]">
          {['ALL', 'Low', 'Moderate', 'High', 'Critical'].map((lvl) => (
            <button
              key={lvl}
              onClick={() => setRiskFilter(lvl)}
              className={`px-2 py-0.5 rounded font-medium transition ${
                riskFilter === lvl
                  ? 'bg-[#3DBB7A] text-[#0B1416]'
                  : 'text-[#E8F1EE]/70 hover:text-[#E8F1EE]'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>

        <div className="absolute bottom-3 right-3 bg-[#111F22]/90 backdrop-blur-md border border-[#1F3437] rounded-lg px-3 py-2 text-[10px] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#E8F1EE]/80 font-semibold">
              Heat ({heatMode === 'relative' ? 'Relative' : 'Risk score'})
            </span>
            <div className="flex rounded bg-[#0B1416] border border-[#1F3437] p-0.5">
              <button
                onClick={() => setHeatMode('relative')}
                className={`px-1.5 py-0.5 rounded text-[9px] ${
                  heatMode === 'relative' ? 'bg-[#3DBB7A] text-[#0B1416] font-bold' : 'text-[#E8F1EE]/60'
                }`}
              >
                Relative
              </button>
              <button
                onClick={() => setHeatMode('score')}
                className={`px-1.5 py-0.5 rounded text-[9px] ${
                  heatMode === 'score' ? 'bg-[#3DBB7A] text-[#0B1416] font-bold' : 'text-[#E8F1EE]/60'
                }`}
              >
                Risk score
              </button>
            </div>
          </div>
          <div className="w-32 h-2 rounded-full bg-gradient-to-r from-yellow-400 via-orange-500 to-red-600" />
          <div className="flex justify-between text-[#E8F1EE]/60">
            <span>Cooler</span>
            <span>Warm</span>
            <span>Hot</span>
          </div>
        </div>
      </div>
    </div>
  );
}
