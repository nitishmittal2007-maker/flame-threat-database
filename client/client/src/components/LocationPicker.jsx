import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { MapPin, X, Check, Trash2 } from 'lucide-react';
import { OSM_ATTRIBUTION, OSM_TILE_URL } from '../lib/leafletSetup';

const DEFAULT_CENTER = [40.7128, -74.006]; // NYC default view when no coordinates exist yet
const ACCURACY_OPTIONS = [
  { value: 'exact', label: 'Exact' },
  { value: 'approximate', label: 'Approximate' },
  { value: 'area', label: 'Area' },
];

function MapResizeFix() {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 150);
    const container = map.getContainer();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => map.invalidateSize()) : null;
    if (ro && container) ro.observe(container);
    return () => {
      clearTimeout(t);
      ro?.disconnect();
    };
  }, [map]);
  return null;
}

function ClickAndDragMarker({ position, onPick }) {
  const markerRef = useRef(null);

  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });

  const eventHandlers = useMemo(
    () => ({
      dragend() {
        const m = markerRef.current;
        if (m) {
          const ll = m.getLatLng();
          onPick(ll.lat, ll.lng);
        }
      },
    }),
    [onPick]
  );

  if (!position) return null;
  return <Marker draggable eventHandlers={eventHandlers} position={position} ref={markerRef} />;
}

/**
 * Reusable interactive OpenStreetMap coordinate picker.
 * Does NOT overwrite human-readable text location inputs.
 */
export default function LocationPicker({ value, onChange, label = 'Map coordinates (optional)', disabled = false }) {
  const [open, setOpen] = useState(false);
  const hasCoords = value?.latitude !== undefined && value?.latitude !== null && value?.longitude !== undefined && value?.longitude !== null;

  const [draftLat, setDraftLat] = useState(hasCoords ? Number(value.latitude) : null);
  const [draftLng, setDraftLng] = useState(hasCoords ? Number(value.longitude) : null);
  const [accuracy, setAccuracy] = useState(value?.location_accuracy || 'approximate');

  const openModal = () => {
    const valid = value?.latitude != null && value?.longitude != null;
    setDraftLat(valid ? Number(value.latitude) : null);
    setDraftLng(valid ? Number(value.longitude) : null);
    setAccuracy(value?.location_accuracy || 'approximate');
    setOpen(true);
  };

  const handlePick = (lat, lng) => {
    setDraftLat(Number(lat.toFixed(6)));
    setDraftLng(Number(lng.toFixed(6)));
  };

  const handleConfirm = () => {
    if (draftLat !== null && draftLng !== null) {
      onChange({
        latitude: draftLat,
        longitude: draftLng,
        location_accuracy: accuracy,
        location_source: 'map_picker',
      });
    } else {
      onChange(null);
    }
    setOpen(false);
  };

  const handleClearInline = () => {
    onChange(null);
  };

  const mapCenter = draftLat !== null && draftLng !== null ? [draftLat, draftLng] : DEFAULT_CENTER;

  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-600 bg-ink-800/70 px-3 py-2">
        <div className="min-w-0 text-xs">
          {hasCoords ? (
            <span className="font-mono text-stone-200">
              {Number(value.latitude).toFixed(4)}, {Number(value.longitude).toFixed(4)}
              <span className="ml-2 rounded bg-flame-500/15 px-1.5 py-0.5 font-sans capitalize text-flame-300">
                {value.location_accuracy || 'approximate'}
              </span>
            </span>
          ) : (
            <span className="text-stone-400">Auto-detected from location text on save, or pin manually</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {hasCoords && (
            <button
              type="button"
              disabled={disabled}
              onClick={handleClearInline}
              className="rounded-md px-2 py-1 text-xs text-stone-400 hover:bg-ink-700 hover:text-red-400"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={openModal}
            className="inline-flex items-center gap-1.5 rounded-md border border-flame-500/40 bg-flame-500/10 px-2.5 py-1 text-xs font-semibold text-flame-300 transition hover:bg-flame-500/20"
          >
            <MapPin size={13} /> Select on Map
          </button>
        </div>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={() => setOpen(false)}
        >
          <div
            className="card flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden p-5 animate-fadeUp"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-bold text-gold-400">Select Location on Map</h3>
                <p className="text-xs text-stone-400">
                  Click anywhere on the map to place a marker, or drag the marker to adjust. Does not overwrite your text location name.
                </p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="text-stone-400 hover:text-flame-400" aria-label="Close">
                <X size={20} />
              </button>
            </div>

            <div className="relative h-72 w-full overflow-hidden rounded-lg border border-ink-600 sm:h-80">
              <MapContainer center={mapCenter} zoom={draftLat !== null ? 12 : 10} className="h-full w-full">
                <MapResizeFix />
                <TileLayer url={OSM_TILE_URL} attribution={OSM_ATTRIBUTION} />
                <ClickAndDragMarker
                  position={draftLat !== null && draftLng !== null ? [draftLat, draftLng] : null}
                  onPick={handlePick}
                />
              </MapContainer>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <div className="rounded-md border border-ink-600 bg-ink-800 px-2.5 py-1.5 font-mono text-stone-200">
                  {draftLat !== null && draftLng !== null
                    ? `Lat: ${draftLat.toFixed(6)}  ·  Lng: ${draftLng.toFixed(6)}`
                    : 'Click on the map to pick coordinates'}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-stone-400">Accuracy:</span>
                  {ACCURACY_OPTIONS.map((opt) => (
                    <button
                      type="button"
                      key={opt.value}
                      onClick={() => setAccuracy(opt.value)}
                      className={`rounded-md border px-2 py-1 text-xs font-medium transition ${
                        accuracy === opt.value
                          ? 'border-flame-500 bg-flame-500/20 text-flame-300'
                          : 'border-ink-600 text-stone-400 hover:border-flame-500/50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {draftLat !== null && (
                  <button
                    type="button"
                    onClick={() => { setDraftLat(null); setDraftLng(null); }}
                    className="btn-ghost !px-3 !py-1.5 text-xs text-red-300 hover:border-red-500/50"
                  >
                    <Trash2 size={13} /> Clear
                  </button>
                )}
                <button type="button" onClick={() => setOpen(false)} className="btn-ghost !px-3 !py-1.5 text-xs">
                  Cancel
                </button>
                <button type="button" onClick={handleConfirm} className="btn-primary !px-3 !py-1.5 text-xs">
                  <Check size={14} /> Confirm location
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
