const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// --- Simulation State & Data Model ---
const WEIGHTS = { wT: 0.35, wH: 0.15, wS: 0.25, wC: 0.15, wR: 0.10 };
const SCORING_VERSION = 'v1.0-weighted';

let simState = {
  running: true,
  speed: 1,
  scenario: 'normal',
  emergencyStop: false,
  offlineMode: false,
  centerLat: 12.9716,
  centerLng: 77.5946,
  locationName: 'Central Bus Interchange & Civic Plaza (Demo)',
  tickCount: 0,
  totalWaterEstLiters: 142.5,
  totalEnergyEstKwh: 18.4,
};

const ZONE_TEMPLATES = [
  {
    zone_id: 'Z-01',
    name: 'Bus Bay Alpha (Exposed Concrete)',
    zone_type: 'Transit Bay',
    offsetLat: 0.0009,
    offsetLng: -0.0012,
    baseTemp: 36.2,
    baseHumidity: 48,
    baseSolar: 860,
    baseCrowd: 5.4,
  },
  {
    zone_id: 'Z-02',
    name: 'Central Civic Plaza',
    zone_type: 'Open Plaza',
    offsetLat: 0.0001,
    offsetLng: 0.0002,
    baseTemp: 34.8,
    baseHumidity: 52,
    baseSolar: 790,
    baseCrowd: 6.2,
  },
  {
    zone_id: 'Z-03',
    name: 'Solar Canopy Walkway',
    zone_type: 'Shaded Corridor',
    offsetLat: -0.0008,
    offsetLng: -0.0006,
    baseTemp: 30.4,
    baseHumidity: 58,
    baseSolar: 340,
    baseCrowd: 4.1,
  },
  {
    zone_id: 'Z-04',
    name: 'East Pedestrian Crossing',
    zone_type: 'Crosswalk',
    offsetLat: 0.0005,
    offsetLng: 0.0014,
    baseTemp: 35.5,
    baseHumidity: 46,
    baseSolar: 820,
    baseCrowd: 4.8,
  },
  {
    zone_id: 'Z-05',
    name: 'South Green Mist Pavilion',
    zone_type: 'Cooling Shelter',
    offsetLat: -0.0010,
    offsetLng: 0.0009,
    baseTemp: 28.9,
    baseHumidity: 64,
    baseSolar: 280,
    baseCrowd: 3.2,
  },
];

let zones = [];
let alerts = [];
let coolingEvents = [];
let systemEvents = [];
let bufferedEvents = [];
let readingsHistory = {};
let analyticsHistory = [];

function classifyRisk(score) {
  if (score < 40) return 'Low';
  if (score < 60) return 'Moderate';
  if (score < 80) return 'High';
  return 'Critical';
}

function computeRisk(temp, humidity, solar, crowd, prevTemp) {
  const sT = Math.min(100, Math.max(0, ((temp - 24) / 20) * 100));
  const sH = Math.min(100, Math.max(0, ((humidity - 20) / 70) * 100));
  const sS = Math.min(100, Math.max(0, (solar / 1000) * 100));
  const sC = Math.min(100, Math.max(0, (crowd / 10) * 100));
  const trendDelta = temp - prevTemp;
  const sR = Math.min(100, Math.max(0, 50 + trendDelta * 25));

  const score = Math.round(
    WEIGHTS.wT * sT +
      WEIGHTS.wH * sH +
      WEIGHTS.wS * sS +
      WEIGHTS.wC * sC +
      WEIGHTS.wR * sR
  );
  return {
    score,
    category: classifyRisk(score),
    sub_scores: {
      temp: Math.round(sT),
      humidity: Math.round(sH),
      solar: Math.round(sS),
      crowd: Math.round(sC),
      trend: Math.round(sR),
    },
    calculation_version: SCORING_VERSION,
  };
}

function addEvent(type, details) {
  const evt = {
    event_id: `EVT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    event_type: type,
    details,
    timestamp: new Date().toISOString(),
    sync_status: simState.offlineMode ? 'buffered' : 'synced',
  };
  if (simState.offlineMode) {
    bufferedEvents.unshift(evt);
  }
  systemEvents.unshift(evt);
  if (systemEvents.length > 100) systemEvents.pop();
}

function addAlert(zone_id, type, severity, message) {
  const existing = alerts.find(
    (a) => a.zone_id === zone_id && a.type === type && a.status === 'active'
  );
  if (existing) return;
  const alert = {
    alert_id: `ALT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    zone_id,
    type,
    severity,
    message,
    status: 'active',
    created_at: new Date().toISOString(),
    resolved_at: null,
  };
  alerts.unshift(alert);
  if (alerts.length > 50) alerts.pop();
  addEvent('ALERT_CREATED', `${zone_id}: ${message}`);
}

function initSimulation() {
  simState.tickCount = 0;
  simState.emergencyStop = false;
  simState.offlineMode = false;
  alerts = [];
  coolingEvents = [];
  systemEvents = [];
  bufferedEvents = [];
  readingsHistory = {};
  analyticsHistory = [];

  zones = ZONE_TEMPLATES.map((tpl, idx) => {
    const risk = computeRisk(
      tpl.baseTemp,
      tpl.baseHumidity,
      tpl.baseSolar,
      tpl.baseCrowd,
      tpl.baseTemp
    );
    readingsHistory[tpl.zone_id] = [];
    for (let i = 12; i >= 1; i--) {
      const t = new Date(Date.now() - i * 5 * 60000).toISOString();
      readingsHistory[tpl.zone_id].push({
        timestamp: t,
        temperature: +(tpl.baseTemp - Math.sin(i) * 0.8).toFixed(1),
        humidity: Math.round(tpl.baseHumidity + Math.cos(i) * 2),
        solar: Math.round(tpl.baseSolar - i * 10),
        crowd: +(tpl.baseCrowd - 0.3).toFixed(1),
        riskScore: Math.max(15, risk.score - i),
        source: 'Simulated',
      });
    }

    return {
      zone_id: tpl.zone_id,
      name: tpl.name,
      zone_type: tpl.zone_type,
      offsetLat: tpl.offsetLat,
      offsetLng: tpl.offsetLng,
      latitude: +(simState.centerLat + tpl.offsetLat).toFixed(6),
      longitude: +(simState.centerLng + tpl.offsetLng).toFixed(6),
      sensor: {
        sensor_id: `SNS-0${idx + 1}`,
        sensor_type: 'Multi-Env + Crowd',
        status: 'active',
        temperature: tpl.baseTemp,
        humidity: tpl.baseHumidity,
        solar: tpl.baseSolar,
        crowd: tpl.baseCrowd,
        pressure: 3.4,
        last_seen: new Date().toISOString(),
        source: 'Simulated',
      },
      risk: {
        ...risk,
        fsm_state: risk.category === 'High' ? 'HIGH_RISK' : 'NORMAL',
      },
      prediction: {
        predicted_category: risk.category,
        predicted_score: Math.min(100, risk.score + 4),
        horizon: '+30 min',
        method_version: 'trend-extrap-v1',
        source: 'Predicted',
      },
      devices: [
        {
          device_id: `DEV-MIST-0${idx + 1}`,
          zone_id: tpl.zone_id,
          name: `${tpl.zone_id} Mist Array`,
          type: 'Misting System',
          state: 'off',
          mode: 'auto',
          health_status: 'healthy',
          water_lpm: 4.5,
          power_kw: 0.8,
        },
        {
          device_id: `DEV-SHADE-0${idx + 1}`,
          zone_id: tpl.zone_id,
          name: `${tpl.zone_id} Motorized Canopy`,
          type: 'Motorized Shade',
          state: risk.score >= 60 ? 'on' : 'off',
          mode: 'auto',
          health_status: 'healthy',
          water_lpm: 0,
          power_kw: 0.4,
        },
      ],
    };
  });

  // Seed analytics history
  for (let i = 11; i >= 0; i--) {
    const label = `${String((14 - i + 24) % 24).padStart(2, '0')}:00`;
    analyticsHistory.push({
      time: label,
      avgTemp: +(31.5 + Math.sin(i / 2) * 3.5).toFixed(1),
      avgRisk: Math.round(48 + Math.sin(i / 2) * 22),
      waterEst: +(8 + Math.max(0, Math.sin(i / 2)) * 12).toFixed(1),
      energyEst: +(1.2 + Math.max(0, Math.sin(i / 2)) * 2.1).toFixed(2),
    });
  }
}

initSimulation();

function stepSimulation() {
  if (!simState.running) return;
  simState.tickCount += 1;
  const now = new Date().toISOString();

  zones.forEach((z) => {
    const prevTemp = z.sensor.temperature;
    let dTemp = (Math.random() - 0.48) * 0.6;
    let dSolar = (Math.random() - 0.5) * 30;
    let dCrowd = (Math.random() - 0.5) * 0.5;

    if (simState.scenario === 'rising_heat') {
      dTemp += 0.65;
      dSolar += 25;
    } else if (simState.scenario === 'crowd_surge') {
      dCrowd += 0.7;
      dTemp += 0.25;
    }

    if (z.sensor.status !== 'offline' && z.sensor.status !== 'faulty') {
      z.sensor.temperature = +Math.min(48, Math.max(24, z.sensor.temperature + dTemp)).toFixed(1);
      z.sensor.humidity = Math.round(Math.min(85, Math.max(25, z.sensor.humidity + (Math.random() - 0.5) * 2)));
      z.sensor.solar = Math.round(Math.min(1100, Math.max(120, z.sensor.solar + dSolar)));
      z.sensor.crowd = +Math.min(9.8, Math.max(0.5, z.sensor.crowd + dCrowd)).toFixed(1);
      z.sensor.last_seen = now;
    }

    // Quarantine faulty/offline sensor readings
    if (z.sensor.status === 'faulty' || z.sensor.status === 'offline') {
      z.risk.fsm_state = 'SENSOR_FAULT';
    } else {
      const risk = computeRisk(
        z.sensor.temperature,
        z.sensor.humidity,
        z.sensor.solar,
        z.sensor.crowd,
        prevTemp
      );
      z.risk = { ...risk, fsm_state: z.risk.fsm_state };

      // Prediction
      const trend = z.sensor.temperature - prevTemp;
      const predScore = Math.round(Math.min(100, Math.max(0, risk.score + trend * 8 + 2)));
      z.prediction = {
        predicted_category: classifyRisk(predScore),
        predicted_score: predScore,
        horizon: '+30 min',
        method_version: 'trend-extrap-v1',
        source: 'Predicted',
      };

      // Autonomous Cooling Decision Engine & Safety Interlocks
      const mist = z.devices.find((d) => d.type === 'Misting System');
      const shade = z.devices.find((d) => d.type === 'Motorized Shade');

      if (simState.emergencyStop) {
        mist.state = 'off';
        shade.state = 'off';
        z.risk.fsm_state = 'COOLDOWN';
      } else {
        if (z.sensor.pressure < 2.0) {
          if (mist.state === 'on') {
            mist.state = 'off';
            addAlert(z.zone_id, 'LOW_PRESSURE', 'critical', 'Low water pressure (<2.0 bar): misting blocked by safety interlock.');
          }
          z.risk.fsm_state = 'PRESSURE_FAULT';
        } else {
          if (shade.mode === 'auto' && shade.health_status === 'healthy') {
            const targetShade = risk.score >= 60 ? 'on' : 'off';
            if (shade.state !== targetShade) {
              shade.state = targetShade;
              coolingEvents.unshift({
                event_id: `CE-${Date.now()}-${Math.floor(Math.random() * 100)}`,
                device_id: shade.device_id,
                zone_id: z.zone_id,
                action: targetShade === 'on' ? 'ACTIVATE_SHADE' : 'RETRACT_SHADE',
                trigger_reason: `Auto: Risk ${risk.category} (${risk.score})`,
                timestamp: now,
                estimated_usage: '0.4 kWh (Estimated)',
              });
            }
          }

          if (mist.mode === 'auto' && mist.health_status === 'healthy') {
            const targetMist = risk.score >= 80 ? 'on' : 'off';
            if (mist.state !== targetMist) {
              mist.state = targetMist;
              coolingEvents.unshift({
                event_id: `CE-${Date.now()}-${Math.floor(Math.random() * 100)}`,
                device_id: mist.device_id,
                zone_id: z.zone_id,
                action: targetMist === 'on' ? 'ACTIVATE_MIST' : 'STOP_MIST',
                trigger_reason: `Auto: Risk ${risk.category} (${risk.score})`,
                timestamp: now,
                estimated_usage: '4.5 L/min (Estimated)',
              });
            }
          }

          if (mist.state === 'on' || shade.state === 'on') {
            z.risk.fsm_state = 'COOLING_ACTIVE';
          } else if (risk.category === 'High') {
            z.risk.fsm_state = 'HIGH_RISK';
          } else if (risk.category === 'Moderate') {
            z.risk.fsm_state = 'WATCH';
          } else {
            z.risk.fsm_state = 'NORMAL';
          }
        }
      }

      if (simState.offlineMode) {
        z.risk.fsm_state = 'OFFLINE_LOCAL_MODE';
      }

      // Resource estimation
      if (mist.state === 'on') simState.totalWaterEstLiters = +(simState.totalWaterEstLiters + 0.15).toFixed(2);
      if (mist.state === 'on' || shade.state === 'on') simState.totalEnergyEstKwh = +(simState.totalEnergyEstKwh + 0.02).toFixed(2);

      if (risk.category === 'Critical') {
        addAlert(z.zone_id, 'CRITICAL_HEAT', 'critical', `Critical heat risk (${risk.score}/100) detected.`);
      }
    }

    readingsHistory[z.zone_id].push({
      timestamp: now,
      temperature: z.sensor.temperature,
      humidity: z.sensor.humidity,
      solar: z.sensor.solar,
      crowd: z.sensor.crowd,
      riskScore: z.risk.score,
      source: 'Simulated',
    });
    if (readingsHistory[z.zone_id].length > 30) readingsHistory[z.zone_id].shift();
  });

  if (coolingEvents.length > 60) coolingEvents.length = 60;

  // Broadcast via WebSocket
  const payload = JSON.stringify({
    type: 'TELEMETRY_UPDATE',
    simState,
    zones,
    alerts: alerts.slice(0, 15),
    coolingEvents: coolingEvents.slice(0, 15),
    bufferedCount: bufferedEvents.length,
  });
  wss.clients.forEach((client) => {
    if (client.readyState === 1) client.send(payload);
  });
}

setInterval(() => {
  stepSimulation();
}, 2500);

// --- 17+ REST API Endpoints ---
app.get('/api/dashboard/summary', (req, res) => {
  const activeSensors = zones.filter((z) => z.sensor.status === 'active').length;
  const highRiskZones = zones.filter((z) => z.risk.score >= 60).length;
  const criticalAlerts = alerts.filter((a) => a.status === 'active' && a.severity === 'critical').length;
  const activeDevices = zones.reduce(
    (acc, z) => acc + z.devices.filter((d) => d.state === 'on').length,
    0
  );
  res.json({
    monitoredZones: zones.length,
    activeSensors,
    highRiskZones,
    criticalAlerts,
    activeCoolingDevices: activeDevices,
    totalWaterEstLiters: simState.totalWaterEstLiters,
    totalEnergyEstKwh: simState.totalEnergyEstKwh,
    offlineMode: simState.offlineMode,
    bufferedCount: bufferedEvents.length,
    emergencyStop: simState.emergencyStop,
  });
});

app.get('/api/zones', (req, res) => res.json(zones));

app.post('/api/zones/relocate', (req, res) => {
  const { lat, lng, locationName } = req.body;
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return res.status(400).json({ error: 'Invalid coordinates' });
  }
  simState.centerLat = lat;
  simState.centerLng = lng;
  simState.locationName = locationName || `Live Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  alerts = [];
  zones.forEach((z) => {
    z.latitude = +(lat + z.offsetLat).toFixed(6);
    z.longitude = +(lng + z.offsetLng).toFixed(6);
  });
  addEvent('LOCATION_UPDATED', `Plaza relocated to ${simState.locationName}`);
  res.json({ simState, zones });
});

app.get('/api/heatmap', (req, res) => {
  res.json(
    zones.map((z) => ({
      zone_id: z.zone_id,
      name: z.name,
      latitude: z.latitude,
      longitude: z.longitude,
      score: z.risk.score,
      category: z.risk.category,
      temperature: z.sensor.temperature,
      source: 'Simulated',
    }))
  );
});

app.get('/api/zones/:zone_id/readings', (req, res) => {
  res.json(readingsHistory[req.params.zone_id] || []);
});

app.get('/api/sensors', (req, res) => {
  res.json(zones.map((z) => ({ zone_id: z.zone_id, zone_name: z.name, ...z.sensor })));
});

app.post('/api/simulation/start', (req, res) => {
  simState.running = true;
  res.json({ running: true });
});

app.post('/api/simulation/stop', (req, res) => {
  simState.running = false;
  res.json({ running: false });
});

app.post('/api/simulation/reset', (req, res) => {
  initSimulation();
  res.json({ reset: true, zones });
});

app.post('/api/simulation/speed', (req, res) => {
  simState.speed = req.body.speed || 1;
  res.json({ speed: simState.speed });
});

app.post('/api/simulation/scenario', (req, res) => {
  const { scenario } = req.body;
  simState.scenario = scenario || 'normal';
  if (scenario === 'faulty_sensor') {
    zones[0].sensor.status = 'faulty';
    addAlert(zones[0].zone_id, 'SENSOR_FAULT', 'warning', 'Sensor SNS-01 reporting out-of-range values; quarantined.');
  } else if (scenario === 'network_outage') {
    simState.offlineMode = true;
    addEvent('OFFLINE_MODE', 'Entered Autonomous Island Mode due to cloud/network outage.');
  } else {
    simState.offlineMode = false;
    zones.forEach((z) => (z.sensor.status = 'active'));
  }
  res.json({ scenario: simState.scenario, offlineMode: simState.offlineMode });
});

app.post('/api/simulation/failure', (req, res) => {
  const { type, zone_id } = req.body;
  const target = zones.find((z) => z.zone_id === zone_id) || zones[0];
  if (type === 'low_pressure') {
    target.sensor.pressure = 1.1;
    addAlert(target.zone_id, 'LOW_PRESSURE', 'critical', 'Injected low water pressure (1.1 bar). Misting blocked.');
  } else if (type === 'restore_pressure') {
    target.sensor.pressure = 3.4;
    addEvent('PRESSURE_RESTORED', `${target.zone_id} water pressure restored to 3.4 bar.`);
  } else if (type === 'network_loss') {
    simState.offlineMode = true;
    addEvent('OFFLINE_MODE', 'Injected internet loss: Autonomous Island Mode active.');
  } else if (type === 'restore_network') {
    simState.offlineMode = false;
    const syncedCount = bufferedEvents.length;
    bufferedEvents.forEach((e) => (e.sync_status = 'synced'));
    bufferedEvents = [];
    addEvent('RECONNECTED', `Connectivity restored. Synchronized ${syncedCount} buffered events.`);
  } else if (type === 'sensor_fault') {
    target.sensor.status = target.sensor.status === 'faulty' ? 'active' : 'faulty';
    addAlert(target.zone_id, 'SENSOR_FAULT', 'warning', `Sensor ${target.sensor.sensor_id} toggled to ${target.sensor.status}.`);
  }
  res.json({ status: 'ok', simState });
});

app.get('/api/heat-risk/:zone_id', (req, res) => {
  const z = zones.find((x) => x.zone_id === req.params.zone_id);
  if (!z) return res.status(404).json({ error: 'Zone not found' });
  res.json(z.risk);
});

app.get('/api/predictions/:zone_id', (req, res) => {
  const z = zones.find((x) => x.zone_id === req.params.zone_id);
  if (!z) return res.status(404).json({ error: 'Zone not found' });
  res.json(z.prediction);
});

app.get('/api/cooling/devices', (req, res) => {
  res.json(zones.flatMap((z) => z.devices));
});

app.post('/api/cooling/:device_id/command', (req, res) => {
  const { state, mode, role } = req.body;
  if (role === 'Citizen') {
    return res.status(403).json({ error: 'Role Citizen cannot override cooling devices.' });
  }
  if (simState.emergencyStop && state === 'on') {
    return res.status(400).json({ error: 'Emergency stop is active. Clear E-Stop first.' });
  }
  let targetDevice = null;
  let targetZone = null;
  for (const z of zones) {
    const d = z.devices.find((dev) => dev.device_id === req.params.device_id);
    if (d) {
      targetDevice = d;
      targetZone = z;
      break;
    }
  }
  if (!targetDevice) return res.status(404).json({ error: 'Device not found' });
  if (targetDevice.type === 'Misting System' && state === 'on' && targetZone.sensor.pressure < 2.0) {
    return res.status(400).json({ error: 'Safety interlock: Low water pressure blocks misting.' });
  }
  if (mode) targetDevice.mode = mode;
  if (state) targetDevice.state = state;
  coolingEvents.unshift({
    event_id: `CE-${Date.now()}`,
    device_id: targetDevice.device_id,
    zone_id: targetZone.zone_id,
    action: `MANUAL_${(state || mode).toUpperCase()}`,
    trigger_reason: `Manual override by ${role || 'Operator'}`,
    timestamp: new Date().toISOString(),
    estimated_usage: targetDevice.type === 'Misting System' ? '4.5 L/min (Estimated)' : '0.4 kWh (Estimated)',
  });
  res.json(targetDevice);
});

app.post('/api/cooling/emergency-stop', (req, res) => {
  simState.emergencyStop = !!req.body.active;
  if (simState.emergencyStop) {
    zones.forEach((z) => z.devices.forEach((d) => (d.state = 'off')));
    addAlert('ALL', 'EMERGENCY_STOP', 'critical', 'Emergency Stop activated: all virtual cooling outputs forced OFF.');
  } else {
    addEvent('ESTOP_CLEARED', 'Emergency Stop cleared by operator.');
  }
  res.json({ emergencyStop: simState.emergencyStop });
});

app.get('/api/cooling/events', (req, res) => res.json(coolingEvents));
app.get('/api/alerts', (req, res) => res.json(alerts));
app.post('/api/alerts/:alert_id/ack', (req, res) => {
  const a = alerts.find((x) => x.alert_id === req.params.alert_id);
  if (a) {
    a.status = 'acknowledged';
    a.resolved_at = new Date().toISOString();
  }
  res.json(a || {});
});

app.get('/api/system/status', (req, res) => {
  res.json({
    ...simState,
    bufferedCount: bufferedEvents.length,
    systemEvents: systemEvents.slice(0, 20),
  });
});

app.get('/api/analytics/trends', (req, res) => res.json(analyticsHistory));

// --- Nominatim Reverse Geocoding (1 req/sec rate limit + cache) ---
const geocodeCache = new Map();
let lastGeocodeTime = 0;

app.get('/api/geocode/reverse', async (req, res) => {
  const lat = parseFloat(req.query.lat);
  const lng = parseFloat(req.query.lng);
  if (isNaN(lat) || isNaN(lng)) return res.status(400).json({ error: 'Invalid lat/lng' });

  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  if (geocodeCache.has(key)) return res.json(geocodeCache.get(key));

  const now = Date.now();
  const wait = Math.max(0, 1050 - (now - lastGeocodeTime));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastGeocodeTime = Date.now();

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`;
    const resp = await fetch(url, { headers: { 'User-Agent': 'ShadeSync-UrbanHeat/1.0' } });
    const data = await resp.json();
    const addr = data.address || {};
    const locality = addr.suburb || addr.neighbourhood || addr.quarter || addr.village || addr.town || '';
    const city = addr.city || addr.town || addr.county || addr.state || addr.country || 'Selected Area';
    const result = {
      locality,
      city,
      displayName: locality ? `${locality}, ${city}` : city,
      attribution: '© OpenStreetMap contributors',
    };
    geocodeCache.set(key, result);
    res.json(result);
  } catch {
    res.json({ locality: '', city: `${lat.toFixed(3)}, ${lng.toFixed(3)}`, displayName: `${lat.toFixed(3)}, ${lng.toFixed(3)}`, attribution: '© OpenStreetMap contributors' });
  }
});

// --- 49-Cell Area-Wide Heat Grid (Open-Meteo + Overpass) ---
app.post('/api/grid/analyze', async (req, res) => {
  const { north, south, east, west, centerLat, centerLng } = req.body;
  const n = typeof north === 'number' ? north : centerLat + 0.015;
  const s = typeof south === 'number' ? south : centerLat - 0.015;
  const e = typeof east === 'number' ? east : centerLng + 0.015;
  const w = typeof west === 'number' ? west : centerLng - 0.015;

  // Limit span if zoomed far out
  const latSpan = Math.min(0.25, Math.max(0.004, n - s));
  const lngSpan = Math.min(0.25, Math.max(0.004, e - w));
  const cLat = (n + s) / 2;
  const cLng = (e + w) / 2;

  const rows = 7;
  const cols = 7;
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lat = +(cLat - latSpan / 2 + ((r + 0.5) / rows) * latSpan).toFixed(5);
      const lng = +(cLng - lngSpan / 2 + ((c + 0.5) / cols) * lngSpan).toFixed(5);
      cells.push({ id: `C-${r}-${c}`, r, c, lat, lng });
    }
  }

  // Fetch Open-Meteo 14-day hourly (past 7 days + next 7 days) for center
  let hourly = null;
  let timezone = 'UTC';
  let utcOffsetSeconds = 0;
  try {
    const omUrl = `https://api.open-meteo.com/v1/forecast?latitude=${cLat.toFixed(4)}&longitude=${cLng.toFixed(4)}&hourly=temperature_2m,relative_humidity_2m,shortwave_radiation,uv_index,wind_speed_10m,surface_pressure,visibility&past_days=7&forecast_days=7&timezone=auto`;
    const omResp = await fetch(omUrl);
    const omData = await omResp.json();
    hourly = omData.hourly || null;
    timezone = omData.timezone || 'UTC';
    utcOffsetSeconds = omData.utc_offset_seconds || 0;
  } catch {
    hourly = null;
  }

  // Fetch Overpass land-use counts for the bounding box
  let builtCount = 0;
  let greenCount = 0;
  try {
    const bbox = `${(cLat - latSpan / 2).toFixed(4)},${(cLng - lngSpan / 2).toFixed(4)},${(cLat + latSpan / 2).toFixed(4)},${(cLng + lngSpan / 2).toFixed(4)}`;
    const query = `[out:json][timeout:6];(way["building"](${bbox});way["highway"](${bbox});way["leisure"="park"](${bbox});node["natural"="tree"](${bbox});way["natural"="water"](${bbox}););out count;`;
    const ovResp = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      body: `data=${encodeURIComponent(query)}`,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    const ovData = await ovResp.json();
    const total = ovData?.elements?.[0]?.tags?.total ? parseInt(ovData.elements[0].tags.total, 10) : 0;
    builtCount = Math.round(total * 0.7);
    greenCount = Math.round(total * 0.3);
  } catch {
    builtCount = 12;
    greenCount = 4;
  }

  // Match nowIdx to current local hour using utc_offset_seconds
  let nowIdx = 168;
  if (hourly && hourly.time) {
    const offsetMs = utcOffsetSeconds * 1000;
    const localIsoHour = new Date(Date.now() + offsetMs).toISOString().slice(0, 13);
    const found = hourly.time.findIndex((t) => t.startsWith(localIsoHour));
    nowIdx = found >= 0 ? found : Math.min(hourly.time.length - 1, 168);
  }
  const heatBoost = simState.scenario === 'rising_heat' ? 8.5 : 0;
  const solarBoost = simState.scenario === 'rising_heat' ? 280 : 0;
  const baseTemp = (hourly?.temperature_2m?.[nowIdx] ?? 32.0) + heatBoost;
  const baseHum = hourly?.relative_humidity_2m?.[nowIdx] ?? 50;
  const baseSolar = (hourly?.shortwave_radiation?.[nowIdx] ?? 650) + solarBoost;
  const baseWind = hourly?.wind_speed_10m?.[nowIdx] ?? 10;

  const gridCells = cells.map((cell) => {
    // Deterministic spatial land-use factor from Overpass + cell position
    const urbanFactor = ((cell.r * 7 + cell.c * 3) % 5) - 2; // -2 to +2
    const osmAdj = Math.min(18, Math.max(-18, Math.round((builtCount - greenCount * 1.5) * 0.05) + urbanFactor * 6));
    const sT = Math.min(100, Math.max(0, ((baseTemp - 20) / 22) * 100));
    const sS = Math.min(100, Math.max(0, (baseSolar / 1000) * 100));
    const sH = Math.min(100, Math.max(0, (baseHum / 100) * 50));
    let score = Math.min(100, Math.max(0, Math.round(0.45 * sT + 0.35 * sS + 0.2 * sH + osmAdj - baseWind * 0.3)));
    if (baseTemp >= 40) score = Math.max(80, score);
    else if (baseTemp >= 36) score = Math.max(60, score);
    else if (baseTemp >= 32) score = Math.max(40, score);
    const category = classifyRisk(score);
    if (category === 'Moderate' || category === 'High' || category === 'Critical') {
      addAlert(
        cell.id,
        category === 'Moderate' ? 'ADVISORY' : category === 'Critical' ? 'CRITICAL_HEAT' : 'HIGH_HEAT',
        category === 'Moderate' ? 'advisory' : category === 'Critical' ? 'critical' : 'warning',
        `${simState.locationName}: ${category} heat risk (${score}/100) in cell ${cell.id}.`
      );
    }
    return {
      ...cell,
      score,
      category,
      osmAdj,
      provenance: simState.scenario === 'rising_heat' ? 'Simulated' : 'Estimated',
    };
  });

  res.json({ cells: gridCells, hourly, nowIdx, timezone, lastUpdated: new Date().toISOString(), osmSummary: { builtCount, greenCount } });
});

// --- AI Climate Intelligence (LLM via .env or Rule-based fallback) ---
app.post('/api/ai/intelligence', async (req, res) => {
  const { areaName, cells, weather } = req.body;
  const hotCells = [...(cells || [])].sort((a, b) => b.score - a.score).slice(0, 3);
  const avgScore = cells?.length ? Math.round(cells.reduce((s, c) => s + c.score, 0) / cells.length) : 45;
  const apiKey = process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY;

  if (apiKey && process.env.GEMINI_API_KEY) {
    try {
      const prompt = `Summarize urban heat intelligence for ${areaName}. Avg risk: ${avgScore}/100. Temp: ${weather?.temperature}°C, Humidity: ${weather?.humidity}%, Solar: ${weather?.solar} W/m². Hottest cells: ${hotCells.map((c) => `${c.id}(${c.score})`).join(', ')}. Give 1) Area summary, 2) Main risk factors, 3) Recommended cooling actions.`;
      const gResp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      });
      const gData = await gResp.json();
      const text = gData?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return res.json({ mode: 'LLM', summary: text, hotCells });
    } catch {
      // fall through to rule-based
    }
  }

  const riskLabel = classifyRisk(avgScore);
  const summary = `${areaName || 'Selected Area'} is currently at ${riskLabel} heat risk (average ${avgScore}/100) with ${weather?.temperature ?? '—'}°C ambient temperature and ${weather?.solar ?? '—'} W/m² solar radiation.`;
  const factors = [
    `Solar load (${weather?.solar ?? 0} W/m²) & ambient temperature (${weather?.temperature ?? 0}°C)`,
    'Impervious built-up surfaces (buildings & roads) retaining heat',
    `Relative humidity (${weather?.humidity ?? 0}%) affecting thermal comfort`,
  ];
  const actions =
    avgScore >= 80
      ? ['Activate virtual misting arrays in Critical cells', 'Deploy all motorized shade canopies', 'Issue pedestrian heat advisory']
      : avgScore >= 60
      ? ['Deploy motorized shade canopies in High-risk cells', 'Pre-cool transit bays before peak hour']
      : ['Maintain passive monitoring', 'Keep misting systems on standby'];

  res.json({ mode: 'Rule-based', summary, factors, hotCells, actions });
});

// --- Area-Specific Overpass Suggestions (Trees, Buildings, Roads, Named Parks) ---
app.post('/api/ai/area-suggestions', async (req, res) => {
  const { lat, lng, score, category } = req.body;
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return res.json({ unavailable: true });
  }

  try {
    const query = `
      [out:json][timeout:8];
      (
        way["building"](around:400,${lat},${lng});
        way["highway"]["name"](around:400,${lat},${lng});
        node["natural"="tree"](around:400,${lat},${lng});
        way["leisure"="park"](around:400,${lat},${lng});
        node["amenity"~"drinking_water|shelter"](around:400,${lat},${lng});
        way["leisure"="park"]["name"](around:3500,${lat},${lng});
        way["natural"="water"]["name"](around:3500,${lat},${lng});
      );
      out center tags 60;
    `;
    const ovResp = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      body: `data=${encodeURIComponent(query)}`,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    if (!ovResp.ok) throw new Error('Overpass error');
    const ovData = await ovResp.json();
    const els = ovData.elements || [];

    let buildings = 0;
    let roads = 0;
    let trees = 0;
    let waterShelters = 0;
    const roadNamesSet = new Set();
    const namedPlaces = [];

    els.forEach((el) => {
      const t = el.tags || {};
      if (t.building) buildings++;
      if (t.highway) {
        roads++;
        if (t.name && roadNamesSet.size < 3) roadNamesSet.add(t.name);
      }
      if (t.natural === 'tree' || t.leisure === 'park') trees++;
      if (t.amenity === 'drinking_water' || t.amenity === 'shelter' || t.natural === 'water') waterShelters++;

      if ((t.leisure === 'park' || t.natural === 'water') && t.name) {
        const pLat = el.center?.lat ?? el.lat;
        const pLng = el.center?.lon ?? el.lon;
        if (pLat && pLng) {
          const R = 6371;
          const dLat = ((pLat - lat) * Math.PI) / 180;
          const dLon = ((pLng - lng) * Math.PI) / 180;
          const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat * Math.PI) / 180) * Math.cos((pLat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
          const distKm = +(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2);
          const angle = (Math.atan2(pLng - lng, pLat - lat) * 180) / Math.PI;
          const dirs = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
          const dir = dirs[Math.round(((angle + 360) % 360) / 45) % 8];
          const placeScore = Math.max(15, (score || 50) - 18);
          namedPlaces.push({ name: t.name, lat: pLat, lng: pLng, distKm, dir, score: placeScore });
        }
      }
    });

    namedPlaces.sort((a, b) => a.distKm - b.distKm);

    res.json({
      unavailable: false,
      counts: { buildings, roads, trees, waterShelters },
      roadNames: Array.from(roadNamesSet),
      bestPlace: namedPlaces[0] || null,
      score,
      category,
    });
  } catch {
    res.json({ unavailable: true });
  }
});

const { registerLocationMonitorRoutes } = require('./locationMonitor');
registerLocationMonitorRoutes(app, (msg) => {
  const str = JSON.stringify(msg);
  wss.clients.forEach((c) => {
    if (c.readyState === 1) c.send(str);
  });
});

// Serve static frontend in production
const distPath = path.join(__dirname, '..', 'dist');
app.use(express.static(distPath));
app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});
app.get('/location-monitor', (req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});
app.get('/location-intelligence', (req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`ShadeSync live server running on http://localhost:${PORT}`);
});
