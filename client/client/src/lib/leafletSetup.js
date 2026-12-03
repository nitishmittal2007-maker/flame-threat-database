import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { LEVEL_COLOR } from './constants';

// Fix Leaflet's default marker asset paths in Vite builds
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const iconCache = new Map();

export function getVillainIcon(threatLevel = 'Low', selected = false) {
  const key = `v-${threatLevel}-${selected ? 1 : 0}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const color = LEVEL_COLOR[threatLevel] || '#4ade80';
  const ring = selected ? '0 0 0 4px rgba(255,255,255,0.85),' : '';
  const pulseClass = threatLevel === 'Critical' ? 'animate-pulse' : '';
  const html = `
    <div style="width:30px;height:30px;display:flex;align-items:center;justify-content:center;position:relative;">
      <span class="${pulseClass}" style="width:26px;height:26px;border-radius:9999px;background:#120f0c;border:3px solid ${color};box-shadow:${ring}0 2px 8px rgba(0,0,0,0.65);display:flex;align-items:center;justify-content:center;">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/>
          <path d="M8 20v2h8v-2"/><path d="m12.5 17-.5-1-.5 1h1z"/>
          <path d="M16 20a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20"/>
        </svg>
      </span>
    </div>`;
  const icon = L.divIcon({ className: '', html, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] });
  iconCache.set(key, icon);
  return icon;
}

export function getIncidentIcon(highlighted = false, selected = false) {
  const key = `i-${highlighted ? 1 : 0}-${selected ? 1 : 0}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const border = highlighted ? '#ff7a0d' : '#ffc233';
  const ring = selected ? '0 0 0 4px rgba(255,255,255,0.85),' : '';
  const html = `
    <div style="width:30px;height:30px;display:flex;align-items:center;justify-content:center;">
      <span style="width:24px;height:24px;border-radius:6px;transform:rotate(45deg);background:#1a1511;border:2.5px solid ${border};box-shadow:${ring}0 2px 8px rgba(0,0,0,0.65);display:flex;align-items:center;justify-content:center;">
        <svg style="transform:rotate(-45deg);" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="${border}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
          <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>
        </svg>
      </span>
    </div>`;
  const icon = L.divIcon({ className: '', html, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] });
  iconCache.set(key, icon);
  return icon;
}

export function getReportIcon(reportType = 'Sighting', selected = false) {
  const key = `r-${reportType}-${selected ? 1 : 0}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const color = reportType === 'Eyewitness' ? '#a78bfa' : '#38bdf8';
  const ring = selected ? '0 0 0 4px rgba(255,255,255,0.85),' : '';
  const html = `
    <div style="width:26px;height:26px;display:flex;align-items:center;justify-content:center;">
      <span style="width:22px;height:22px;border-radius:9999px;background:#120f0c;border:2px solid ${color};box-shadow:${ring}0 2px 6px rgba(0,0,0,0.65);display:flex;align-items:center;justify-content:center;">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
          <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
          <circle cx="12" cy="12" r="3"/>
        </svg>
      </span>
    </div>`;
  const icon = L.divIcon({ className: '', html, iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -12] });
  iconCache.set(key, icon);
  return icon;
}
