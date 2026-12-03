import { useState } from 'react';
import { Field, Spinner } from './ui';
import ImageUpload from './ImageUpload';
import LocationPicker from './LocationPicker';
import { LEVELS, STATUSES } from '../lib/constants';

// mode "create": includes threat level + mandatory reason (backend requires both)
// mode "edit": profile fields only (threat level has its own endpoint)
export default function VillainForm({ initial, mode = 'create', onSubmit, onCancel }) {
  const [f, setF] = useState({
    name: initial?.name || '',
    aliases: (initial?.aliases || []).join(', '),
    abilities: (initial?.abilities || []).join(', '),
    affiliations: (initial?.affiliations || []).join(', '),
    last_known_location: initial?.last_known_location || '',
    status: initial?.status || 'Unknown',
    threat_level: 'Low',
    threat_reason: '',
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [image, setImage] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [progress, setProgress] = useState(0);
  const [coords, setCoords] = useState(
    initial?.latitude != null && initial?.longitude != null
      ? {
          latitude: initial.latitude,
          longitude: initial.longitude,
          location_accuracy: initial.location_accuracy || 'approximate',
          location_source: initial.location_source || 'map_picker',
        }
      : null
  );
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!f.name.trim()) er.name = 'Name is required';
    if (mode === 'create' && !f.threat_reason.trim()) er.threat_reason = 'A reason for the threat level is required';
    setErrors(er);
    if (Object.keys(er).length) return;

    const body = {
      name: f.name.trim(),
      aliases: f.aliases,
      abilities: f.abilities,
      affiliations: f.affiliations,
      last_known_location: f.last_known_location.trim(),
      status: f.status,
    };
    if (coords) {
      body.latitude = coords.latitude;
      body.longitude = coords.longitude;
      body.location_accuracy = coords.location_accuracy;
      body.location_source = coords.location_source;
    } else if (mode === 'edit' && initial?.latitude != null) {
      body.clear_coordinates = true;
    }
    if (mode === 'create') { body.threat_level = f.threat_level; body.threat_reason = f.threat_reason.trim(); }
    setBusy(true);
    setProgress(0);
    try { await onSubmit(body, { image, removeImage, onProgress: setProgress }); } finally { setBusy(false); setProgress(0); }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <ImageUpload file={image} onFile={setImage} current={mode === 'edit' ? initial : null} removed={removeImage} onRemoved={setRemoveImage} disabled={busy} />
      <Field label="Name *" error={errors.name}><input className="input" value={f.name} onChange={set('name')} placeholder="e.g. Doctor Doom" autoFocus /></Field>
      <Field label="Aliases" hint="Comma separated"><input className="input" value={f.aliases} onChange={set('aliases')} placeholder="Victor von Doom" /></Field>
      <Field label="Abilities" hint="Comma separated"><input className="input" value={f.abilities} onChange={set('abilities')} placeholder="sorcery, powered armor" /></Field>
      <Field label="Affiliations" hint="Comma separated"><input className="input" value={f.affiliations} onChange={set('affiliations')} placeholder="Latverian Government" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Last known location"><input className="input" value={f.last_known_location} onChange={set('last_known_location')} placeholder="Manhattan" /></Field>
        <Field label="Status">
          <select className="input" value={f.status} onChange={set('status')}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
      </div>
      <LocationPicker value={coords} onChange={setCoords} disabled={busy} />
      {mode === 'create' && (
        <div className="space-y-4 rounded-lg border border-flame-500/20 bg-ink-800/50 p-3">
          <p className="eyebrow">Initial threat classification</p>
          <Field label="Threat level">
            <div className="grid grid-cols-4 gap-1.5">
              {LEVELS.map((l) => (
                <button type="button" key={l} onClick={() => setF((p) => ({ ...p, threat_level: l }))}
                  className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${f.threat_level === l ? 'border-flame-500 bg-flame-500/20 text-flame-300' : 'border-ink-600 text-stone-400 hover:border-flame-500/50'}`}>
                  {l}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Reason *" error={errors.threat_reason}>
            <textarea className="input min-h-[70px]" value={f.threat_reason} onChange={set('threat_reason')} placeholder="Why this level?" />
          </Field>
        </div>
      )}
      <div className="flex justify-end gap-2 pt-1">
        {onCancel && <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>}
        <button className="btn-primary" disabled={busy}>{busy && <Spinner />}{busy && image && progress > 0 && progress < 100 ? `Uploading ${progress}%` : mode === 'create' ? 'Create profile' : 'Save changes'}</button>
      </div>
    </form>
  );
}
