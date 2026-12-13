const PptxGenJS = require('pptxgenjs');
const path = require('path');

const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_16x9';
pptx.title = 'ShadeSync — Hacker Town Round 2';

const DARK = '111827';
const EMERALD = '10B981';
const AMBER = 'F59E0B';
const LIGHT_BG = 'F3F4F6';
const WARM_BG = 'FEF3C7';
const WHITE = 'FFFFFF';
const TEXT = '1F2937';
const MUTED = '6B7280';

function addHeader(slide, num, title) {
  slide.addShape(pptx.ShapeType.ellipse, {
    x: 0.4, y: 0.3, w: 0.5, h: 0.5,
    fill: { color: AMBER },
  });
  slide.addText(String(num), {
    x: 0.4, y: 0.3, w: 0.5, h: 0.5,
    align: 'center', valign: 'middle',
    color: WHITE, bold: true, fontSize: 16,
  });
  slide.addText(title, {
    x: 1.05, y: 0.3, w: 8.5, h: 0.5,
    color: DARK, bold: true, fontSize: 22,
  });
  slide.addText(`Comminent presents Hacker Town  •  IEEE Week 2026  •  Round 2                                                                 0${num} / 09`, {
    x: 0.4, y: 5.25, w: 9.2, h: 0.25,
    color: MUTED, fontSize: 9,
  });
}

// SLIDE 1: Team introduction
{
  const s = pptx.addSlide();
  addHeader(s, 1, 'Team introduction');
  s.addTable([
    [
      { text: 'Team name', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Track', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Problem statement', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'College', options: { fill: { color: DARK }, color: WHITE, bold: true } },
    ],
    ['[Your Team Name]', 'Track 1 / Smart City IoT', 'PS 6 – From Data to Action', '[Your College Name]'],
  ], { x: 0.4, y: 1.0, w: 9.2, fontSize: 11, border: { pt: 1, color: 'D1D5DB' } });

  for (let i = 0; i < 4; i++) {
    s.addShape(pptx.ShapeType.roundRect, {
      x: 0.4 + i * 2.35, y: 1.9, w: 2.15, h: 1.8,
      fill: { color: LIGHT_BG }, rectRadius: 0.08,
    });
    s.addText(`Member ${i + 1}\n[Name]\n[Year & Branch]\n[Modules Owned]`, {
      x: 0.5 + i * 2.35, y: 2.0, w: 1.95, h: 1.6,
      fontSize: 11, color: TEXT,
    });
  }

  s.addShape(pptx.ShapeType.roundRect, {
    x: 0.4, y: 3.9, w: 5.2, h: 1.1, fill: { color: WARM_BG }, rectRadius: 0.08,
  });
  s.addText('Our solution in one line\nWe help municipal operators and citizens detect localized urban heat stress and coordinate autonomous virtual cooling using live geospatial weather intelligence and simulated IoT telemetry.', {
    x: 0.55, y: 3.98, w: 4.9, h: 0.95, fontSize: 10.5, color: TEXT,
  });

  const kpis = [['6', 'modules built'], ['5', 'scenarios tested'], ['49-cell', 'live heat grid']];
  kpis.forEach(([val, lbl], idx) => {
    s.addShape(pptx.ShapeType.roundRect, {
      x: 5.8 + idx * 1.3, y: 3.9, w: 1.15, h: 1.1, fill: { color: LIGHT_BG }, rectRadius: 0.08,
    });
    s.addText(`${val}\n`, { x: 5.8 + idx * 1.3, y: 4.05, w: 1.15, h: 0.5, align: 'center', bold: true, fontSize: 16, color: DARK });
    s.addText(lbl, { x: 5.8 + idx * 1.3, y: 4.55, w: 1.15, h: 0.35, align: 'center', fontSize: 9, color: MUTED });
  });
}

// SLIDE 2: Problem understanding
{
  const s = pptx.addSlide();
  addHeader(s, 2, 'Problem understanding');
  const cards = [
    ['What problem are we solving?', 'City-wide weather apps miss street-level heat-wave hotspots and do not tell people where to find cooler areas or how to escape extreme heat.', LIGHT_BG, 1.0],
    ['Why is it important?', 'Exposed concrete creates localized heat stress (+4–8°C above parks), putting commuters at risk while unscheduled cooling wastes water and energy.', WARM_BG, 2.3],
    ['Our city scenario', 'Any searched city or live GPS location worldwide, with 49 grid cells, 5 simulated sensors, and 10 virtual cooling actuators.', LIGHT_BG, 3.6],
  ];
  cards.forEach(([t, b, bg, y]) => {
    s.addShape(pptx.ShapeType.roundRect, { x: 0.4, y, w: 4.3, h: 1.15, fill: { color: bg }, rectRadius: 0.08 });
    s.addText(`${t}\n`, { x: 0.55, y: y + 0.08, w: 4.0, h: 0.3, bold: true, fontSize: 12, color: DARK });
    s.addText(b, { x: 0.55, y: y + 0.38, w: 4.0, h: 0.7, fontSize: 9.5, color: TEXT });
  });

  s.addTable([
    [
      { text: 'Major challenge', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Our limit', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Design effect', options: { fill: { color: DARK }, color: WHITE, bold: true } },
    ],
    ['API rate limits', '1 req/s Nominatim', 'Cached reverse geocoding'],
    ['Unsafe misting', '< 2.0 bar pressure', 'Safety interlock blocks mist'],
    ['Cloud/internet outage', 'Simulated outage', 'Autonomous Island Mode buffer'],
    ['Sensor faults', 'Out-of-range values', 'Quarantine faulty readings'],
  ], { x: 4.9, y: 1.0, w: 4.7, fontSize: 10, border: { pt: 1, color: 'D1D5DB' } });

  s.addShape(pptx.ShapeType.roundRect, { x: 4.9, y: 3.6, w: 4.7, h: 1.15, fill: { color: WARM_BG }, rectRadius: 0.08 });
  s.addText('Where existing approaches fall short\nWeather apps give city-wide averages; basic IoT dashboards only monitor without automated cooling logic, safety interlocks, or offline resilience.', {
    x: 5.05, y: 3.7, w: 4.4, h: 0.95, fontSize: 10, color: TEXT,
  });
}

// SLIDE 3: Proposed approach
{
  const s = pptx.addSlide();
  addHeader(s, 3, 'Proposed approach');
  s.addShape(pptx.ShapeType.roundRect, { x: 0.4, y: 0.95, w: 9.2, h: 0.9, fill: { color: WARM_BG }, rectRadius: 0.08 });
  s.addText('Our solution: ShadeSync combines live Open-Meteo weather, OpenStreetMap land-use context, and simulated IoT telemetry into a 0–100 Heat-Risk Score, driving a 360° 3D heatmap and an automated cooling state machine with safety interlocks.', {
    x: 0.55, y: 1.02, w: 8.9, h: 0.75, fontSize: 10.5, color: TEXT,
  });

  const steps = [
    ['Step 1', 'Open-Meteo + Virtual IoT sensors'],
    ['Step 2', 'REST + WebSocket (2.5s stream)'],
    ['Step 3', '0–100 Heat-Risk Score engine'],
    ['Step 4', 'Virtual shade & misting control'],
    ['Step 5', 'Interlocks & Island Mode buffer'],
  ];
  steps.forEach(([st, desc], i) => {
    s.addShape(pptx.ShapeType.roundRect, { x: 0.4 + i * 1.88, y: 2.0, w: 1.72, h: 1.15, fill: { color: LIGHT_BG }, rectRadius: 0.08 });
    s.addText(`${st}\n`, { x: 0.48 + i * 1.88, y: 2.08, w: 1.56, h: 0.3, bold: true, fontSize: 11, color: DARK });
    s.addText(desc, { x: 0.48 + i * 1.88, y: 2.4, w: 1.56, h: 0.65, fontSize: 9.5, color: TEXT });
  });

  s.addTable([
    [
      { text: 'Option considered', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Strength', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Why chosen or rejected', options: { fill: { color: DARK }, color: WHITE, bold: true } },
    ],
    ['Our approach (MapLibre + Node)', '360° 3D tilt, live GPS', 'Chosen for real-time geospatial UX'],
    ['Alternative 1 (Leaflet 2D)', 'Simple 2D tiles', 'Rejected: no 3D orbit or GPU heatmap'],
    ['Alternative 2 (ESP32 hardware)', 'Physical readings', 'Deferred to Phase 2 hardware pilot'],
  ], { x: 0.4, y: 3.35, w: 5.8, fontSize: 9.5, border: { pt: 1, color: 'D1D5DB' } });

  s.addShape(pptx.ShapeType.roundRect, { x: 6.4, y: 3.35, w: 3.2, h: 1.55, fill: { color: WARM_BG }, rectRadius: 0.08 });
  s.addText('What is original\nLive worldwide 360° 3D satellite heatmap (Relative vs Risk score modes) paired with AI Climate Intelligence suggesting real nearby cooler areas & walking directions.', {
    x: 6.55, y: 3.45, w: 2.9, h: 1.35, fontSize: 9.5, color: TEXT,
  });
}

// SLIDE 4: System architecture
{
  const s = pptx.addSlide();
  addHeader(s, 3, 'System architecture');
  s.addShape(pptx.ShapeType.roundRect, {
    x: 0.4, y: 1.0, w: 4.8, h: 3.9, fill: { color: LIGHT_BG }, line: { color: AMBER, dashType: 'dash', pt: 1.5 }, rectRadius: 0.08,
  });
  s.addText('Block Diagram\n\n[Open-Meteo + Nominatim + Overpass (HTTPS)]\n          ↓\n[Node.js Express + WebSocket Server (REST/WS)]\n          ↓\n[Risk Engine + Cooling FSM + JSON DB]\n          ↓\n[React + MapLibre GL 3D + Recharts UI]', {
    x: 0.6, y: 1.2, w: 4.4, h: 3.5, fontSize: 11, color: DARK, align: 'center',
  });

  s.addTable([
    [
      { text: 'Layer', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Choice', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Why', options: { fill: { color: DARK }, color: WHITE, bold: true } },
    ],
    ['Devices', 'Virtual IoT + Actuators', 'Zero-hardware safe prototype'],
    ['Network', 'Express REST + WS', '2.5s live telemetry stream'],
    ['Processing', 'Weighted Risk + FSM', 'Explainable 0–100 score'],
    ['Storage', 'Memory + JSON DB', 'Fast MVP persistence'],
    ['Dashboard', 'React + MapLibre + Recharts', '360° 3D map & live charts'],
    ['Simulator', 'Node Scenario Engine', 'Tests faults & outages'],
  ], { x: 5.4, y: 1.0, w: 4.2, fontSize: 9.5, border: { pt: 1, color: 'D1D5DB' } });
}

// SLIDE 5: Solution implementation
{
  const s = pptx.addSlide();
  addHeader(s, 4, 'Solution implementation');
  s.addShape(pptx.ShapeType.roundRect, { x: 0.4, y: 0.95, w: 9.2, h: 0.75, fill: { color: WARM_BG }, rectRadius: 0.08 });
  s.addText('What we have actually developed: Full-stack web app deployed live at https://shadesync.onrender.com with real Open-Meteo weather, Nominatim geocoding, 360° 3D heat mapping, virtual sensor/cooling simulation, and Location Intelligence.', {
    x: 0.55, y: 1.02, w: 8.9, h: 0.6, fontSize: 10, color: TEXT,
  });

  s.addTable([
    [
      { text: 'Key module', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Functionality', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Technical implementation', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Status', options: { fill: { color: DARK }, color: WHITE, bold: true } },
    ],
    ['Overview & 360° Map', '49-cell heatmap, GPS, 14d timeline', 'MapLibre GL + Open-Meteo', 'Done'],
    ['AI Climate Intelligence', 'Cooler area & heat-escape tips', 'Rule-based + Overpass + Maps', 'Done'],
    ['Virtual Sensor Network', 'Live telemetry, 5 scenarios, faults', 'Node.js simulator + WebSocket', 'Done'],
    ['Autonomous Cooling', 'Auto/Manual shades & misting', 'FSM + low-pressure interlock', 'Done'],
    ['Analytics & Location Intel', '24h/7d forecasts, peak, alerts', 'Recharts + /location-intelligence', 'Done'],
  ], { x: 0.4, y: 1.9, w: 9.2, fontSize: 10, border: { pt: 1, color: 'D1D5DB' } });
}

// SLIDE 6: Implementation details
{
  const s = pptx.addSlide();
  addHeader(s, 4, 'Implementation details');
  s.addShape(pptx.ShapeType.roundRect, { x: 0.4, y: 1.0, w: 4.5, h: 2.5, fill: { color: LIGHT_BG }, line: { color: AMBER, dashType: 'dash', pt: 1.5 }, rectRadius: 0.08 });
  s.addText('Core logic or algorithm\n\nRisk = 0.35×Temp + 0.15×Hum + 0.25×Solar + 0.15×Crowd + 0.10×Trend\n\n• Low (0–39): Monitor\n• Moderate (40–59): Advisory\n• High (60–79): Activate Shade\n• Critical (80–100): Shade + Misting\n  (Blocked if pressure < 2.0 bar or E-Stop)', {
    x: 0.55, y: 1.1, w: 4.2, h: 2.3, fontSize: 10, color: DARK,
  });

  s.addShape(pptx.ShapeType.roundRect, { x: 5.1, y: 1.0, w: 4.5, h: 1.15, fill: { color: LIGHT_BG }, rectRadius: 0.08 });
  s.addText('Data and message format\nJSON over WebSocket (TELEMETRY_UPDATE every 2.5s) & REST (/api/grid/analyze, /api/cooling/:id/command).', {
    x: 5.25, y: 1.08, w: 4.2, h: 1.0, fontSize: 10, color: TEXT,
  });

  s.addShape(pptx.ShapeType.roundRect, { x: 5.1, y: 2.35, w: 4.5, h: 1.15, fill: { color: LIGHT_BG }, rectRadius: 0.08 });
  s.addText('Code structure\nserver/index.js, server/locationMonitor.js, src/App.jsx, src/components/*.jsx\nRepo: https://github.com/joyeta21/shadesync', {
    x: 5.25, y: 2.43, w: 4.2, h: 1.0, fontSize: 10, color: TEXT,
  });

  s.addTable([
    [
      { text: '4 PM – 10 PM', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: '10 PM – 4 AM', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: '4 AM – 9 AM', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: '9 AM – 2 PM', options: { fill: { color: DARK }, color: WHITE, bold: true } },
    ],
    ['Backend sim, WS, 5-module dark UI', '360° MapLibre, Open-Meteo, Nominatim', '49-cell grid, timeline, AI panel', 'Location Intel, Render Docker deploy'],
  ], { x: 0.4, y: 3.75, w: 9.2, fontSize: 9.5, border: { pt: 1, color: 'D1D5DB' } });
}

// SLIDE 7: Screenshots and demo video
{
  const s = pptx.addSlide();
  addHeader(s, 5, 'Screenshots and demo video');
  s.addShape(pptx.ShapeType.roundRect, { x: 0.4, y: 1.0, w: 4.45, h: 2.8, fill: { color: LIGHT_BG }, line: { color: AMBER, dashType: 'dash', pt: 1.5 }, rectRadius: 0.08 });
  s.addText('Normal operation\n\n[Paste screenshot of shadesync.onrender.com/dashboard showing 360° heatmap, Open-Meteo gauges & AI panel]', {
    x: 0.55, y: 1.15, w: 4.15, h: 2.5, fontSize: 10.5, color: MUTED, align: 'center',
  });

  s.addShape(pptx.ShapeType.roundRect, { x: 5.15, y: 1.0, w: 4.45, h: 2.8, fill: { color: LIGHT_BG }, line: { color: AMBER, dashType: 'dash', pt: 1.5 }, rectRadius: 0.08 });
  s.addText('Failure and recovery\n\n[Paste screenshot of Low Pressure interlock or Autonomous Island Mode buffering]', {
    x: 5.3, y: 1.15, w: 4.15, h: 2.5, fontSize: 10.5, color: MUTED, align: 'center',
  });

  s.addShape(pptx.ShapeType.roundRect, { x: 0.4, y: 4.0, w: 9.2, h: 0.9, fill: { color: WARM_BG }, rectRadius: 0.08 });
  s.addText('Demo video link (2 minutes)\n[Paste your Google Drive / YouTube unlisted link here — set to "Anyone with the link can view"]', {
    x: 0.55, y: 4.1, w: 8.9, h: 0.7, fontSize: 11, color: DARK,
  });
}

// SLIDE 8: Results and performance
{
  const s = pptx.addSlide();
  addHeader(s, 5, 'Results and performance');
  s.addTable([
    [
      { text: 'Test scenario', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Input / condition', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Expected', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Actual result', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Pass/Fail', options: { fill: { color: DARK }, color: WHITE, bold: true } },
    ],
    ['Rising Heat', 'Raise temp & solar (Sim)', 'Shades & misting ON', 'Activated as expected', 'Pass'],
    ['Low water pressure', 'Inject 1.1 bar on Z-01', 'Block misting + alert', 'Misting OFF; alert logged', 'Pass'],
    ['Internet loss', 'Inject network outage', 'Island Mode + buffer', 'Buffered & synced', 'Pass'],
    ['Global search', 'Search Australia / India', 'Relocate grid & clock', 'Updated local time & 49 cells', 'Pass'],
  ], { x: 0.4, y: 1.0, w: 9.2, fontSize: 9.5, border: { pt: 1, color: 'D1D5DB' } });

  s.addTable([
    [
      { text: 'Performance measure', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Baseline', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'Our result', options: { fill: { color: DARK }, color: WHITE, bold: true } },
    ],
    ['Vite production build', '< 5 s', '~820 ms'],
    ['WebSocket telemetry', '5 s', '2.5 s'],
    ['49-cell grid analysis', '< 3 s', '< 1.5 s'],
  ], { x: 0.4, y: 3.25, w: 5.6, fontSize: 9.5, border: { pt: 1, color: 'D1D5DB' } });

  s.addShape(pptx.ShapeType.roundRect, { x: 6.2, y: 3.25, w: 3.4, h: 1.65, fill: { color: WARM_BG }, rectRadius: 0.08 });
  s.addText('What the numbers show\nAll 49 grid cells, Open-Meteo weather gauges, and safety interlocks respond within 1–2 seconds with zero hardware dependencies.', {
    x: 6.35, y: 3.35, w: 3.1, h: 1.45, fontSize: 10, color: TEXT,
  });
}

// SLIDE 9: Challenges and learnings
{
  const s = pptx.addSlide();
  addHeader(s, 6, 'Challenges and learnings');
  s.addTable([
    [
      { text: 'Major challenge faced', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'How we overcame it', options: { fill: { color: DARK }, color: WHITE, bold: true } },
      { text: 'What we learned', options: { fill: { color: DARK }, color: WHITE, bold: true } },
    ],
    ['UTC vs local hour mismatch', 'Used utc_offset_seconds', 'Always match local hour'],
    ['Overpass timeouts on cloud', 'Added grid fallback in UI', 'Never leave AI panel blank'],
    ['Render Docker deploy', 'Added single-container Dockerfile', 'Unified build + server'],
    ['React TDZ in prod build', 'Moved peakTemp above useEffect', 'Test prod builds early'],
  ], { x: 0.4, y: 1.0, w: 5.8, fontSize: 9.5, border: { pt: 1, color: 'D1D5DB' } });

  s.addShape(pptx.ShapeType.roundRect, { x: 6.4, y: 1.0, w: 3.2, h: 1.7, fill: { color: LIGHT_BG }, rectRadius: 0.08 });
  s.addText('Current limitations\nSensor readings and cooling actuators are Simulated; weather is Modelled (Open-Meteo); closed-tab Web Push requires VAPID keys.', {
    x: 6.55, y: 1.1, w: 2.9, h: 1.5, fontSize: 10, color: TEXT,
  });

  s.addShape(pptx.ShapeType.roundRect, { x: 6.4, y: 2.95, w: 3.2, h: 1.7, fill: { color: WARM_BG }, rectRadius: 0.08 });
  s.addText('Possible improvements\nConnect physical ESP32 + BME280 nodes via MQTT, configure VAPID keys for background push, and add PostgreSQL.', {
    x: 6.55, y: 3.05, w: 2.9, h: 1.5, fontSize: 10, color: TEXT,
  });
}

const outPath = path.join(__dirname, 'ShadeSync_HackerTown_Round2.pptx');
pptx.writeFile({ fileName: outPath }).then(() => {
  console.log('Generated:', outPath);
});
