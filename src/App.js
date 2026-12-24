import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { BrowserRouter as Router, Routes, Route, NavLink, Navigate } from 'react-router-dom';

import './App.css';
import './Dashboard.css';
import AboutUs from './components/AboutUs';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

const BACKEND_URL = 'https://smartbackend-ryil.onrender.com';
const DRY = 700; // same thresholds as server.js
const WET = 400;

const show = (value, unit = '') => (value === null || value === undefined ? '--' : `${value}${unit}`);
const time = (value) =>
  value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '--';

const soilState = (value) => {
  if (value === null || value === undefined) {
    return { tone: 'idle', label: 'No data', advice: 'Waiting for the first sensor reading.' };
  }
  if (value > DRY) return { tone: 'bad', label: 'Dry', advice: 'Soil is dry. Irrigation is recommended now.' };
  if (value < WET) return { tone: 'info', label: 'Wet', advice: 'Soil is wet. Keep the pump off.' };
  return { tone: 'good', label: 'Optimal', advice: 'Moisture is in the healthy range. No action needed.' };
};

const Stat = ({ title, value, note, tone }) => (
  <div className="sd-card sd-stat">
    <span className="sd-label">{title}</span>
    <strong className="sd-value">{value}</strong>
    <span className={`sd-pill sd-${tone}`}>{note}</span>
  </div>
);

const Trend = ({ title, history, field, color, fill, lines = [] }) => {
  const recent = history.slice(-30);
  const data = {
    labels: recent.map((d) => time(d.timestamp)),
    datasets: [
      {
        label: title,
        data: recent.map((d) => d[field]),
        borderColor: color,
        backgroundColor: fill,
        fill: true,
        tension: 0.35,
        pointRadius: 2,
      },
      ...lines.map((line) => ({
        label: line.label,
        data: recent.map(() => line.value),
        borderColor: line.color,
        borderDash: [6, 6],
        borderWidth: 1.5,
        pointRadius: 0,
      })),
    ],
  };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: { legend: { display: lines.length > 0, position: 'bottom' } },
    scales: {
      x: { grid: { display: false }, ticks: { maxTicksLimit: 6, maxRotation: 0 } },
      y: { grid: { color: '#eef2ef' } },
    },
  };

  return (
    <div className="sd-card">
      <h2>{title}</h2>
      <div className="sd-chart">
        <Line data={data} options={options} />
      </div>
    </div>
  );
};

const Dashboard = () => {
  const [latest, setLatest] = useState({});
  const [history, setHistory] = useState([]);
  const [weather, setWeather] = useState({});
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [message, setMessage] = useState('');

  const fetchAll = async () => {
    try {
      const [a, b, c] = await Promise.all([
        axios.get(`${BACKEND_URL}/api/data/latest`),
        axios.get(`${BACKEND_URL}/api/data/history`),
        axios.get(`${BACKEND_URL}/api/weather/latest`),
      ]);
      setLatest(a.data);
      setHistory(b.data);
      setWeather(c.data);
      setOffline(false);
    } catch (err) {
      console.error('Error fetching data:', err);
      setOffline(true);
    }
  };

  useEffect(() => {
    fetchAll();
    const poll = setInterval(fetchAll, 5000);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
    };
  }, []);

  const sendPumpCommand = async (action) => {
    try {
      await axios.post(`${BACKEND_URL}/api/command`, { action });
      setMessage('Command sent.');
      fetchAll();
    } catch (err) {
      console.error('Error sending command:', err);
      setMessage('Could not send the command.');
    }
  };

  const soil = soilState(latest.soilMoisture);
  const pumpOn = latest.pumpStatus === 'ON';
  const wait = latest.lastPumpCommandTime
    ? Math.max(0, Math.ceil(latest.pumpCooldownSeconds - (now - latest.lastPumpCommandTime) / 1000))
    : 0;
  const fresh = latest.timestamp && now - new Date(latest.timestamp).getTime() < 30000;
  const status = offline ? 'Connecting to server...' : fresh ? 'Live' : 'Waiting for sensor data';

  return (
    <div className="sd-page">
      <div className="sd-top">
        <div>
          <h1>Farm overview</h1>
          <p>Last reading: {time(latest.timestamp)}</p>
        </div>
        <div className="sd-badges">
          <span className={`sd-pill ${fresh && !offline ? 'sd-good' : 'sd-idle'}`}>{status}</span>
          <span className="sd-pill sd-warn">Demo mode: simulated readings</span>
        </div>
      </div>

      <div className="sd-stats">
        <Stat title="Soil moisture" value={show(latest.soilMoisture)} note={soil.label} tone={soil.tone} />
        <Stat title="Temperature" value={show(latest.temperature, '°C')} note="Sensor" tone="idle" />
        <Stat title="Humidity" value={show(latest.humidity, '%')} note="Sensor" tone="idle" />
        <Stat
          title="Water pump"
          value={latest.pumpStatus || '--'}
          note={latest.automationEnabled ? 'Automation on' : 'Automation off'}
          tone={latest.automationEnabled ? 'good' : 'idle'}
        />
      </div>

      <div className="sd-main">
        <Trend
          title="Soil moisture (lower = wetter)"
          history={history}
          field="soilMoisture"
          color="#15803d"
          fill="rgba(21, 128, 61, 0.10)"
          lines={[
            { label: 'Dry limit', value: DRY, color: '#dc2626' },
            { label: 'Wet limit', value: WET, color: '#2563eb' },
          ]}
        />
        <div className="sd-side">
          <div className={`sd-card sd-advice sd-${soil.tone}`}>
            <h2>Recommendation</h2>
            <p>{soil.advice}</p>
          </div>
          <div className="sd-card">
            <h2>Pump control</h2>
            <div className="sd-buttons">
              <button className="sd-on" disabled={pumpOn || wait > 0} onClick={() => sendPumpCommand('TURN_PUMP_ON')}>
                Turn on
              </button>
              <button className="sd-off" disabled={!pumpOn || wait > 0} onClick={() => sendPumpCommand('TURN_PUMP_OFF')}>
                Turn off
              </button>
            </div>
            <p className="sd-label">{wait > 0 ? `Please wait ${wait}s` : message}</p>
          </div>
        </div>
      </div>

      <div className="sd-bottom">
        <div className="sd-card sd-weather">
          <h2>Weather in {weather.city || 'Nairobi'}</h2>
          <div className="sd-weather-now">
            {weather.icon && (
              <img src={`https://openweathermap.org/img/wn/${weather.icon}@2x.png`} alt="" />
            )}
            <strong className="sd-value">{show(weather.temperature && Math.round(weather.temperature), '°C')}</strong>
          </div>
          <p>{weather.description || 'Loading weather...'}</p>
          <p className="sd-label">
            Humidity {show(weather.humidity, '%')} · Wind {show(weather.wind_speed, ' m/s')}
          </p>
        </div>
        <Trend title="Temperature (°C)" history={history} field="temperature" color="#ea580c" fill="rgba(234, 88, 12, 0.10)" />
        <Trend title="Humidity (%)" history={history} field="humidity" color="#2563eb" fill="rgba(37, 99, 235, 0.10)" />
      </div>
    </div>
  );
};

const App = () => (
  <Router>
    <div className="sd-layout">
      <aside className="sd-sidebar">
        <div className="sd-brand">🌱 Smart Irrigation</div>
        <nav>
          <NavLink to="/" end>Dashboard</NavLink>
          <NavLink to="/about">About Us</NavLink>
        </nav>
      </aside>
      <div className="sd-content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/about" element={<AboutUs />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
  </Router>
);

export default App;