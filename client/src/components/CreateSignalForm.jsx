import { useState } from 'react';
import { api } from '../services/api';

const INITIAL = {
  symbol: '',
  direction: 'BUY',
  entry_price: '',
  stop_loss: '',
  target_price: '',
  entry_time: '',
  expiry_time: '',
};

function Field({ label, error, children }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

export default function CreateSignalForm({ onCreated }) {
  const [form, setForm] = useState(INITIAL);
  const [errors, setErrors] = useState({});
  const [serverErrors, setServerErrors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  function set(key, val) {
    setForm(f => ({ ...f, [key]: val }));
    setErrors(e => ({ ...e, [key]: undefined }));
  }

  function clientValidate() {
    const e = {};
    if (!form.symbol.trim()) e.symbol = 'Symbol is required';
    if (!form.entry_price || isNaN(form.entry_price)) e.entry_price = 'Enter a valid price';
    if (!form.stop_loss   || isNaN(form.stop_loss))   e.stop_loss   = 'Enter a valid price';
    if (!form.target_price|| isNaN(form.target_price))e.target_price= 'Enter a valid price';
    if (!form.entry_time)  e.entry_time  = 'Entry time is required';
    if (!form.expiry_time) e.expiry_time = 'Expiry time is required';

    const ep = parseFloat(form.entry_price);
    const sl = parseFloat(form.stop_loss);
    const tp = parseFloat(form.target_price);

    if (!e.entry_price && !e.stop_loss && !e.target_price) {
      if (form.direction === 'BUY') {
        if (sl >= ep) e.stop_loss    = 'BUY: stop loss must be below entry price';
        if (tp <= ep) e.target_price = 'BUY: target must be above entry price';
      } else {
        if (sl <= ep) e.stop_loss    = 'SELL: stop loss must be above entry price';
        if (tp >= ep) e.target_price = 'SELL: target must be below entry price';
      }
    }

    if (form.entry_time && form.expiry_time) {
      if (new Date(form.expiry_time) <= new Date(form.entry_time)) {
        e.expiry_time = 'Expiry must be after entry time';
      }
    }

    return e;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setServerErrors([]);
    setSuccess(false);

    const clientErrs = clientValidate();
    if (Object.keys(clientErrs).length > 0) {
      setErrors(clientErrs);
      return;
    }

    setLoading(true);
    try {
      const signal = await api.create({
        ...form,
        symbol: form.symbol.toUpperCase().trim(),
        entry_price:  parseFloat(form.entry_price),
        stop_loss:    parseFloat(form.stop_loss),
        target_price: parseFloat(form.target_price),
      });
      setForm(INITIAL);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
      onCreated?.(signal);
    } catch (err) {
      if (err.errors?.length) {
        setServerErrors(err.errors);
      } else {
        setServerErrors([err.message]);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="create-form" onSubmit={handleSubmit} noValidate>
      <h2>New Signal</h2>

      {serverErrors.length > 0 && (
        <div className="server-errors">
          {serverErrors.map((e, i) => <p key={i}>⚠ {e}</p>)}
        </div>
      )}
      {success && <div className="success-banner">✓ Signal created!</div>}

      <div className="form-grid">
        <Field label="Trading Pair" error={errors.symbol}>
          <input
            value={form.symbol}
            onChange={e => set('symbol', e.target.value)}
            placeholder="e.g. BTCUSDT"
            style={{ textTransform: 'uppercase' }}
          />
        </Field>

        <Field label="Direction">
          <div className="direction-toggle">
            {['BUY', 'SELL'].map(d => (
              <button
                key={d}
                type="button"
                className={`dir-btn ${form.direction === d ? 'active ' + d.toLowerCase() : ''}`}
                onClick={() => set('direction', d)}
              >
                {d}
              </button>
            ))}
          </div>
        </Field>

        <Field label="Entry Price" error={errors.entry_price}>
          <input
            type="number" step="any" min="0"
            value={form.entry_price}
            onChange={e => set('entry_price', e.target.value)}
            placeholder="0.00"
          />
        </Field>

        <Field label="Stop Loss" error={errors.stop_loss}>
          <input
            type="number" step="any" min="0"
            value={form.stop_loss}
            onChange={e => set('stop_loss', e.target.value)}
            placeholder="0.00"
          />
        </Field>

        <Field label="Target Price" error={errors.target_price}>
          <input
            type="number" step="any" min="0"
            value={form.target_price}
            onChange={e => set('target_price', e.target.value)}
            placeholder="0.00"
          />
        </Field>

        <Field label="Entry Date & Time" error={errors.entry_time}>
          <input
            type="datetime-local"
            value={form.entry_time}
            onChange={e => set('entry_time', e.target.value)}
          />
        </Field>

        <Field label="Expiry Date & Time" error={errors.expiry_time}>
          <input
            type="datetime-local"
            value={form.expiry_time}
            onChange={e => set('expiry_time', e.target.value)}
          />
        </Field>
      </div>

      <button type="submit" className="submit-btn" disabled={loading}>
        {loading ? 'Creating...' : 'Create Signal'}
      </button>
    </form>
  );
}
