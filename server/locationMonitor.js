const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'location_intel_db.json');

const DEFAULT_SETTINGS = {
  heatAlerts: true,
  weatherAlerts: true,
  forecastAlerts: true,
  tempThreshold: 35,
  humidityThreshold: 80,
  windThreshold: 35,
  tempDeltaThreshold: 3,
  cooldownMinutes: 15,
  refreshIntervalSec: 60,
  thresholds: { low: 24, moderate: 49, high: 74 },
};

function loadDB() {
  try {
    if (fs.existsSync(DB_PATH)) {
      return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    }
  } catch {
    // ignore
  }
  return {
    locations: [],
    alerts: [],
    subscriptions: [],
    settings: DEFAULT_SETTINGS,
  };
}

function saveDB(db) {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
  } catch {
    // ignore
  }
}

let db = loadDB();

function classifyLocationRisk(score, thresholds = db.settings.thresholds) {
  if (score <= thresholds.low) return 'LOW';
  if (score <= thresholds.moderate) return 'MODERATE';
  if (score <= thresholds.high) return 'HIGH';
  return 'CRITICAL';
}

function computeLocationRisk(obs) {
  const temp = obs.temperature ?? 28;
  const hum = obs.humidity ?? 50;
  const app = obs.apparent_temperature ?? temp;
  const wind = obs.wind_speed ?? 10;
  const solar = obs.solar_radiation ?? 400;
  const uv = obs.uv_index ?? 4;

  const sT = Math.min(100, Math.max(0, ((temp - 18) / 24) * 100));
  const sA = Math.min(100, Math.max(0, ((app - 20) / 26) * 100));
  const sH = Math.min(100, Math.max(0, (hum / 100) * 100));
  const sS = Math.min(100, Math.max(0, (solar / 1000) * 100));
  const sU = Math.min(100, Math.max(0, (uv / 11) * 100));
  const windRelief = Math.min(12, wind * 0.3);

  const score = Math.min(
    100,
    Math.max(0, Math.round(0.35 * sT + 0.25 * sA + 0.15 * sH + 0.15 * sS + 0.1 * sU - windRelief))
  );
  const category = classifyLocationRisk(score);

  const factors = [
    `Temperature: ${temp}°C`,
    `Feels-like: ${app}°C`,
    `Humidity: ${hum}%`,
    `Wind speed: ${wind} km/h`,
  ];
  if (solar !== null && solar !== undefined) factors.push(`Solar: ${solar} W/m²`);
  if (uv !== null && uv !== undefined) factors.push(`UV Index: ${uv}`);

  let explanation = 'Thermal conditions are comfortable.';
  if (category === 'MODERATE') {
    explanation = 'Heat risk is moderate due to warm air temperature and solar exposure.';
  } else if (category === 'HIGH') {
    explanation = 'Heat risk is elevated because of high air temperature and humidity. Conditions may become more uncomfortable during the afternoon.';
  } else if (category === 'CRITICAL') {
    explanation = 'Critical heat stress detected. Extreme temperature and apparent heat pose immediate risk outdoors.';
  }

  return {
    score,
    category,
    factors,
    explanation,
    model: 'ShadeSync Heat-Risk Score (Simplified)',
    timestamp: new Date().toISOString(),
  };
}

function addLocAlert(locId, locName, type, title, message, category, weatherValues = {}) {
  const cooldownMs = (db.settings.cooldownMinutes || 15) * 60000;
  const recent = db.alerts.find(
    (a) =>
      a.locationId === locId &&
      a.title === title &&
      Date.now() - new Date(a.createdAt).getTime() < cooldownMs
  );
  if (recent) return null;

  const alert = {
    id: `LALT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    locationId: locId,
    locationName: locName,
    type, // 'Heat' | 'Weather' | 'Forecast'
    title,
    message,
    category,
    weatherValues,
    recommendedAction:
      category === 'CRITICAL'
        ? 'Move to shade or indoors immediately and hydrate.'
        : category === 'HIGH'
        ? 'Avoid direct sun between 12 and 4 PM; use shaded routes.'
        : 'Monitor conditions and stay hydrated.',
    acknowledged: false,
    createdAt: new Date().toISOString(),
  };
  db.alerts.unshift(alert);
  if (db.alerts.length > 100) db.alerts.pop();
  saveDB(db);
  return alert;
}

async function fetchOpenMeteoForLocation(lat, lng) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,precipitation_probability,precipitation,shortwave_radiation,uv_index&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,precipitation_probability,shortwave_radiation,uv_index&daily=temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max,precipitation_probability_max&forecast_days=7&timezone=auto`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Open-Meteo HTTP ${resp.status}`);
  const data = await resp.json();

  const cur = data.current || {};
  const observation = {
    temperature: cur.temperature_2m ?? null,
    apparent_temperature: cur.apparent_temperature ?? null,
    humidity: cur.relative_humidity_2m ?? null,
    wind_speed: cur.wind_speed_10m ?? null,
    wind_gusts: cur.wind_gusts_10m ?? null,
    precipitation_probability: cur.precipitation_probability ?? null,
    precipitation: cur.precipitation ?? null,
    solar_radiation: cur.shortwave_radiation ?? null,
    uv_index: cur.uv_index ?? null,
    timezone: data.timezone || 'UTC',
    timestamp: new Date().toISOString(),
    source: 'Open-Meteo (Live)',
  };

  // Next 24h hourly
  const hourly = [];
  const h = data.hourly || {};
  const len = Math.min(24, h.time ? h.time.length : 0);
  for (let i = 0; i < len; i++) {
    const hObs = {
      time: h.time[i],
      temperature: h.temperature_2m?.[i] ?? null,
      apparent_temperature: h.apparent_temperature?.[i] ?? null,
      humidity: h.relative_humidity_2m?.[i] ?? null,
      wind_speed: h.wind_speed_10m?.[i] ?? null,
      wind_gusts: h.wind_gusts_10m?.[i] ?? null,
      precipitation_probability: h.precipitation_probability?.[i] ?? null,
      solar_radiation: h.shortwave_radiation?.[i] ?? null,
      uv_index: h.uv_index?.[i] ?? null,
    };
    const hRisk = computeLocationRisk(hObs);
    hourly.push({ ...hObs, riskScore: hRisk.score, riskCategory: hRisk.category });
  }

  // Expected Temperature Peak from actual hourly forecast
  let peak = null;
  if (hourly.length > 0) {
    let maxItem = hourly[0];
    let minItem = hourly[0];
    hourly.forEach((item) => {
      if ((item.temperature ?? -999) > (maxItem.temperature ?? -999)) maxItem = item;
      if ((item.temperature ?? 999) < (minItem.temperature ?? 999)) minItem = item;
    });
    peak = {
      maxTemp: maxItem.temperature,
      peakTime: maxItem.time,
      apparentAtPeak: maxItem.apparent_temperature,
      peakRiskCategory: maxItem.riskCategory,
      peakRiskScore: maxItem.riskScore,
      minTemp: minItem.temperature,
      minTime: minItem.time,
    };
  }

  // 7-day daily
  const daily = [];
  const d = data.daily || {};
  const dLen = d.time ? d.time.length : 0;
  for (let i = 0; i < dLen; i++) {
    daily.push({
      date: d.time[i],
      tempMax: d.temperature_2m_max?.[i] ?? null,
      tempMin: d.temperature_2m_min?.[i] ?? null,
      apparentMax: d.apparent_temperature_max?.[i] ?? null,
      windMax: d.wind_speed_10m_max?.[i] ?? null,
      uvMax: d.uv_index_max?.[i] ?? null,
      precipProbMax: d.precipitation_probability_max?.[i] ?? null,
    });
  }

  return { observation, hourly, daily, peak };
}

function evaluateChangesAndAlerts(loc, newObs, newRisk, peak) {
  const prevObs = loc.observation;
  const prevRisk = loc.risk;

  // Risk level transition
  if (prevRisk && prevRisk.category !== newRisk.category && db.settings.heatAlerts) {
    const order = { LOW: 0, MODERATE: 1, HIGH: 2, CRITICAL: 3 };
    const improved = order[newRisk.category] < order[prevRisk.category];
    addLocAlert(
      loc.id,
      loc.name,
      'Heat',
      improved ? 'RISK IMPROVEMENT' : 'RISK LEVEL CHANGE',
      improved
        ? `Conditions Improving: ${loc.name} moved from ${prevRisk.category} to ${newRisk.category} risk. Current score: ${newRisk.score}/100.`
        : `Heat-Risk Alert: ${loc.name} moved from ${prevRisk.category} to ${newRisk.category} risk. Current risk score: ${newRisk.score}/100.`,
      newRisk.category,
      { score: newRisk.score, temp: newObs.temperature }
    );
  }

  // Weather change detection
  if (prevObs && db.settings.weatherAlerts) {
    if (
      newObs.temperature !== null &&
      prevObs.temperature !== null &&
      newObs.temperature - prevObs.temperature >= db.settings.tempDeltaThreshold
    ) {
      addLocAlert(
        loc.id,
        loc.name,
        'Weather',
        'TEMPERATURE INCREASE',
        `Temperature Alert: Temperature in ${loc.name} increased from ${prevObs.temperature}°C to ${newObs.temperature}°C.`,
        newRisk.category,
        { from: prevObs.temperature, to: newObs.temperature }
      );
    }
    if (newObs.humidity !== null && newObs.humidity >= db.settings.humidityThreshold) {
      addLocAlert(
        loc.id,
        loc.name,
        'Weather',
        'HIGH HUMIDITY',
        `Humidity Alert: Relative humidity in ${loc.name} reached ${newObs.humidity}%.`,
        newRisk.category,
        { humidity: newObs.humidity }
      );
    }
    if (newObs.wind_speed !== null && newObs.wind_speed >= db.settings.windThreshold) {
      addLocAlert(
        loc.id,
        loc.name,
        'Weather',
        'WIND CHANGE',
        `Wind Alert: Strong winds detected in ${loc.name} (${newObs.wind_speed} km/h).`,
        newRisk.category,
        { wind: newObs.wind_speed }
      );
    }
  }

  // Proactive forecast alert
  if (peak && db.settings.forecastAlerts && (peak.peakRiskCategory === 'HIGH' || peak.peakRiskCategory === 'CRITICAL')) {
    const peakHour = new Date(peak.peakTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    addLocAlert(
      loc.id,
      loc.name,
      'Forecast',
      'UPCOMING HEAT WARNING',
      `UPCOMING HEAT WARNING: ${loc.name} is expected to reach ${peak.maxTemp}°C around ${peakHour}. ${peak.peakRiskCategory} heat risk expected.`,
      peak.peakRiskCategory,
      { maxTemp: peak.maxTemp, peakHour }
    );
  }
}

function registerLocationMonitorRoutes(app, broadcastFn) {
  // Get all monitored locations
  app.get('/api/location-monitor/locations', (req, res) => {
    res.json(db.locations);
  });

  // Add & start monitoring a location
  app.post('/api/location-monitor/locations', async (req, res) => {
    const { name, lat, lng } = req.body;
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      return res.status(400).json({ error: 'Valid lat and lng required' });
    }
    const id = `LOC-${Date.now()}`;
    const loc = {
      id,
      name: name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      lat,
      lng,
      status: 'active',
      createdAt: new Date().toISOString(),
      observation: null,
      risk: null,
      previousRisk: null,
      hourly: [],
      daily: [],
      peak: null,
      error: null,
    };

    try {
      const weather = await fetchOpenMeteoForLocation(lat, lng);
      loc.observation = weather.observation;
      loc.hourly = weather.hourly;
      loc.daily = weather.daily;
      loc.peak = weather.peak;
      loc.risk = computeLocationRisk(weather.observation);
      evaluateChangesAndAlerts(loc, weather.observation, loc.risk, weather.peak);
    } catch (err) {
      loc.error = `Weather API error: ${err.message}`;
    }

    db.locations.push(loc);
    saveDB(db);
    res.json(loc);
  });

  // Pause/Resume or Rename
  app.patch('/api/location-monitor/locations/:id', (req, res) => {
    const loc = db.locations.find((l) => l.id === req.params.id);
    if (!loc) return res.status(404).json({ error: 'Location not found' });
    if (req.body.status) loc.status = req.body.status;
    if (req.body.name) loc.name = req.body.name;
    saveDB(db);
    res.json(loc);
  });

  // Delete location
  app.delete('/api/location-monitor/locations/:id', (req, res) => {
    db.locations = db.locations.filter((l) => l.id !== req.params.id);
    saveDB(db);
    res.json({ deleted: true });
  });

  // Refresh live weather OR apply clearly-labelled Demo Simulation
  app.post('/api/location-monitor/locations/:id/refresh', async (req, res) => {
    const loc = db.locations.find((l) => l.id === req.params.id);
    if (!loc) return res.status(404).json({ error: 'Location not found' });

    const { simulate } = req.body || {};
    if (simulate) {
      const simObs = {
        ...(loc.observation || {}),
        temperature: simulate.temperature ?? 39,
        apparent_temperature: simulate.apparent_temperature ?? 43,
        humidity: simulate.humidity ?? 82,
        wind_speed: simulate.wind_speed ?? 12,
        solar_radiation: simulate.solar_radiation ?? 920,
        uv_index: simulate.uv_index ?? 9,
        timestamp: new Date().toISOString(),
        source: 'Demo Simulation (Not Live Weather)',
      };
      loc.previousRisk = loc.risk;
      const newRisk = computeLocationRisk(simObs);
      evaluateChangesAndAlerts(loc, simObs, newRisk, loc.peak);
      loc.observation = simObs;
      loc.risk = newRisk;
      loc.error = null;
      saveDB(db);
      return res.json(loc);
    }

    try {
      const weather = await fetchOpenMeteoForLocation(loc.lat, loc.lng);
      loc.previousRisk = loc.risk;
      const newRisk = computeLocationRisk(weather.observation);
      evaluateChangesAndAlerts(loc, weather.observation, newRisk, weather.peak);
      loc.observation = weather.observation;
      loc.hourly = weather.hourly;
      loc.daily = weather.daily;
      loc.peak = weather.peak;
      loc.risk = newRisk;
      loc.error = null;
      saveDB(db);
      res.json(loc);
    } catch (err) {
      loc.error = `Weather API failed: ${err.message}`;
      res.status(502).json(loc);
    }
  });

  // Alerts
  app.get('/api/location-monitor/alerts', (req, res) => {
    res.json(db.alerts);
  });

  app.post('/api/location-monitor/alerts/:id/ack', (req, res) => {
    const a = db.alerts.find((x) => x.id === req.params.id);
    if (a) {
      a.acknowledged = true;
      saveDB(db);
    }
    res.json(a || {});
  });

  // Settings
  app.get('/api/location-monitor/settings', (req, res) => {
    res.json(db.settings);
  });

  app.post('/api/location-monitor/settings', (req, res) => {
    db.settings = { ...db.settings, ...req.body };
    saveDB(db);
    res.json(db.settings);
  });

  // Push subscription storage
  app.post('/api/location-monitor/push-subscribe', (req, res) => {
    if (req.body && req.body.endpoint) {
      const exists = db.subscriptions.find((s) => s.endpoint === req.body.endpoint);
      if (!exists) {
        db.subscriptions.push({ ...req.body, createdAt: new Date().toISOString() });
        saveDB(db);
      }
    }
    res.json({ subscribed: true });
  });

  // Background scheduler (runs independently of browser)
  setInterval(async () => {
    for (const loc of db.locations) {
      if (loc.status !== 'active') continue;
      try {
        const weather = await fetchOpenMeteoForLocation(loc.lat, loc.lng);
        loc.previousRisk = loc.risk;
        const newRisk = computeLocationRisk(weather.observation);
        evaluateChangesAndAlerts(loc, weather.observation, newRisk, weather.peak);
        loc.observation = weather.observation;
        loc.hourly = weather.hourly;
        loc.daily = weather.daily;
        loc.peak = weather.peak;
        loc.risk = newRisk;
        loc.error = null;
      } catch {
        // keep last known observation
      }
    }
    saveDB(db);
    if (broadcastFn) {
      broadcastFn({ type: 'LOCATION_MONITOR_UPDATE', locations: db.locations, alerts: db.alerts });
    }
  }, 60000);
}

module.exports = { registerLocationMonitorRoutes };
