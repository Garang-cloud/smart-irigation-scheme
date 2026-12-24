import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { BrowserRouter as Router, Routes, Route, Link, Navigate } from 'react-router-dom';

import './App.css';
import SensorStatusCard from './components/SensorStatusCard';
import PumpControlCard from './components/PumpControlCard';
import WeatherInfoCard from './components/WeatherInfoCard';
import ChartCard from './components/ChartCard';
import AboutUs from './components/AboutUs';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

const BACKEND_URL = 'https://smartbackend-ryil.onrender.com';

const Dashboard = () => {
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [latestData, setLatestData] = useState({
    soilMoisture: null,
    pumpStatus: 'OFF',
    temperature: null,
    humidity: null,
    timestamp: null,
    lastPumpCommandTime: 0,
    pumpCooldownSeconds: 0,
    automationEnabled: false,
  });
  const [historyData, setHistoryData] = useState([]);
  const [weatherData, setWeatherData] = useState({
    temperature: 'N/A',
    description: 'N/A',
    icon: null,
    city: 'N/A',
    humidity: 'N/A',
    wind_speed: 'N/A',
    timestamp: null,
  });
  const [error, setError] = useState(null);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);

  const fetchLatestData = async () => {
    try {
      const response = await axios.get(`${BACKEND_URL}/api/data/latest`);
      setLatestData(response.data);
      setError(null);
    } catch (err) {
      console.error('Error fetching latest sensor data:', err);
      setError('Could not reach the server. Retrying...');
    }
  };

  const fetchHistoryData = async () => {
    try {
      const response = await axios.get(`${BACKEND_URL}/api/data/history`);
      setHistoryData(response.data);
    } catch (err) {
      console.error('Error fetching history data:', err);
    } finally {
      setLoadingDashboard(false);
    }
  };

  const fetchWeatherData = async () => {
    try {
      const response = await axios.get(`${BACKEND_URL}/api/weather/latest`);
      setWeatherData(response.data);
    } catch (err) {
      console.error('Error fetching weather data:', err);
    }
  };

  useEffect(() => {
    const fetchAll = () => {
      fetchLatestData();
      fetchHistoryData();
      fetchWeatherData();
    };
    fetchAll();
    const intervalId = setInterval(fetchAll, 5000);
    return () => clearInterval(intervalId);
  }, []);

  useEffect(() => {
    let timer;
    if (latestData.lastPumpCommandTime && latestData.pumpCooldownSeconds > 0) {
      const startTime = latestData.lastPumpCommandTime;
      const durationMs = latestData.pumpCooldownSeconds * 1000;

      const updateCooldown = () => {
        const remaining = Math.max(0, durationMs - (Date.now() - startTime));
        setCooldownRemaining(Math.ceil(remaining / 1000));
        if (remaining <= 0) clearInterval(timer);
      };

      updateCooldown();
      timer = setInterval(updateCooldown, 1000);
    } else {
      setCooldownRemaining(0);
    }
    return () => clearInterval(timer);
  }, [latestData.lastPumpCommandTime, latestData.pumpCooldownSeconds]);

  const sendPumpCommand = async (action) => {
    try {
      const response = await axios.post(`${BACKEND_URL}/api/command`, { action });
      if (response.data.success) {
        alert(`Command '${action}' sent successfully!`);
        fetchLatestData();
      } else {
        alert(`Failed to send command: ${response.data.message}`);
      }
    } catch (err) {
      console.error('Error sending command:', err);
      alert('Failed to send command due to a network error.');
    }
  };

  const timeLabels = historyData.map((d) =>
    new Date(d.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  const axis = (text) => ({
    title: { display: true, text, color: '#333', font: { size: 16, family: 'Jost, sans-serif', weight: 'bold' } },
    ticks: { color: '#555', font: { family: 'Jost, sans-serif' } },
    grid: { color: 'rgba(0, 0, 0, 0.05)' },
  });

  const chartOptions = (yTitle) => ({
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top', labels: { color: '#333', font: { size: 14, family: 'Jost, sans-serif' } } },
      tooltip: { mode: 'index', intersect: false },
    },
    scales: { x: axis('Time'), y: axis(yTitle) },
  });

  const chartData = (label, key, color) => ({
    labels: timeLabels,
    datasets: [
      {
        label,
        data: historyData.map((d) => d[key]),
        borderColor: color,
        backgroundColor: color,
        tension: 0.3,
        pointRadius: 5,
        pointHoverRadius: 7,
      },
    ],
  });

  if (loadingDashboard) {
    return <div className="loading-state">Loading dashboard (this can take a minute)...</div>;
  }

  return (
    <main>
      <p style={{ textAlign: 'center' }}>Demo mode: sensor readings are simulated.</p>
      {error && <div className="error-state">{error}</div>}

      <div className="top-row-container">
        <SensorStatusCard latestData={latestData} />
        <PumpControlCard
          latestData={latestData}
          sendPumpCommand={sendPumpCommand}
          cooldownRemaining={cooldownRemaining}
        />
        <WeatherInfoCard weatherData={weatherData} />
      </div>

      <div className="history-charts-container">
        <ChartCard
          title="Soil Moisture Readings Over Time"
          chartData={chartData('Soil Moisture', 'soilMoisture', 'rgb(75, 192, 192)')}
          chartOptions={chartOptions('Moisture (Lower = Wetter)')}
        />
        <ChartCard
          title="Temperature Readings Over Time"
          chartData={chartData('Temperature (°C)', 'temperature', 'rgb(255, 99, 132)')}
          chartOptions={chartOptions('Temperature (°C)')}
        />
        <ChartCard
          title="Humidity Readings Over Time"
          chartData={chartData('Humidity (%)', 'humidity', 'rgb(54, 162, 235)')}
          chartOptions={chartOptions('Humidity (%)')}
        />
      </div>
    </main>
  );
};

const App = () => (
  <Router>
    <div className="App">
      <header className="App-header">
        <h1>Smart Irrigation Dashboard</h1>
        <nav className="main-nav">
          <Link to="/">Dashboard</Link>
          <Link to="/about">About Us</Link>
        </nav>
      </header>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/about" element={<AboutUs />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  </Router>
);

export default App;