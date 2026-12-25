import { FLIGHT_ROUTES, airport } from '../data/flights';
import { CRUISE_KMH, blockHours, routeKm, simulateFlight } from '../engine/flightSchedule';
import { flatChordKm } from '../engine/projection';
import type { CardProps } from '../types/earth';
import { Facts, LayerCard, Stats, fmtKm } from './LayerCard';
const hm = (h: number): string => `${Math.floor(h)} h ${String(Math.floor((h % 1) * 60)).padStart(2, '0')} min`;
export function FlightCockpitCard({ engine, snap, selection, onClose }: CardProps) {
  const i = FLIGHT_ROUTES.findIndex((r) => r.id === selection.id), r = FLIGHT_ROUTES[i]; if (!r) return null;
  const a = airport(r.from), b = airport(r.to), s = simulateFlight(i, snap.timeMs, { progress: 0, outbound: true, onGround: false, remainingH: 0 }), [from, to] = s.outbound ? [a, b] : [b, a];
  const pct = Math.round((s.outbound ? s.progress : 1 - s.progress) * 100), km = routeKm(r), chord = flatChordKm(a, b);
  return (
    <LayerCard kind="flight" icon="✈️" title={`${from.city} → ${to.city}`} subtitle={`${from.iata} ${from.name} → ${to.iata} ${to.name}`} badge={{ text: 'Real route · simulated aircraft', tone: 'sim' }} onClose={onClose}>
      <div className="flex items-center gap-2"><span>{from.iata}</span><div className="h-1.5 flex-1 overflow-hidden rounded bg-white/10"><div className="h-full bg-sky-400" style={{ width: `${pct}%` }} /></div><span>{to.iata}</span></div>
      <Stats rows={[['Status', s.onGround ? 'At the gate' : `En route, ${pct} %`], ['Remaining', s.onGround ? '—' : hm(s.remainingH)], ['Great circle', fmtKm(km)], ['Typical time', `≈ ${hm(blockHours(r))}`], ['Flat-disk chord', fmtKm(chord)], ['Speed the chord would need', `${Math.round(chord / (blockHours(r) - 0.5)).toLocaleString('en')} km/h`]]} />
      <p className="text-[11px] text-slate-400">Time assumes {CRUISE_KMH} km/h on the great circle plus 30 minutes. Arc heights are exaggerated.</p>
      <Facts items={[r.note]} />
      <button type="button" className="min-h-9 w-full rounded-lg bg-sky-500/20 text-sky-100 hover:bg-sky-500/35" onClick={() => engine.setRoute([{ lat: a.lat, lon: a.lon, name: a.city }, { lat: b.lat, lon: b.lon, name: b.city }])}>Compare distances on the map</button>
    </LayerCard>
  );
}
