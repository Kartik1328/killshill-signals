import { useState } from 'react';
import CreateSignalForm from './components/CreateSignalForm';
import SignalDashboard from './components/SignalDashboard';
import StatsCard from './components/StatsCard';
import './App.css';

export default function App() {
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [showForm, setShowForm] = useState(true);

  function handleCreated() {
    setRefreshTrigger(t => t + 1);
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-inner">
          <div className="logo">
            <span className="logo-kill">Kill</span><span className="logo-shill">Shill</span>
            <span className="logo-tag">Signal Tracker</span>
          </div>
          <button
            className="toggle-form-btn"
            onClick={() => setShowForm(f => !f)}
          >
            {showForm ? '▲ Hide Form' : '▼ New Signal'}
          </button>
        </div>
      </header>

      <main className="app-main">
        {showForm && (
          <section className="form-section">
            <CreateSignalForm onCreated={handleCreated} />
          </section>
        )}
        <StatsCard />
        <section className="dashboard-section">
          <SignalDashboard refreshTrigger={refreshTrigger} />
        </section>
      </main>
    </div>
  );
}
