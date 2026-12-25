import type { HudProps } from '../types/earth';
import { PANEL, cx, flag, fmtLat, fmtLon, fmtUtc } from './hudKit';
const DAY = 86400000;
/** Scrubs the UTC day; the marker is the sub-solar longitude. `bare` drops the frame for use inside a menu. */
export function SunTravelBar({ engine, snap, bare }: HudProps & { bare?: boolean }) {
  const day = Math.floor(snap.timeMs / DAY) * DAY, minutes = Math.round((snap.timeMs - day) / 60000), { sun, moon } = snap.sky;
  return (
    <div data-testid="sun-travel" className={cx('text-[12px]', !bare && `${PANEL} px-3 py-2`)}>
      <div className="flex items-center justify-between gap-3"><span className="font-semibold tabular-nums text-amber-200">{fmtUtc(snap.timeMs)} UTC</span><span className="tabular-nums text-slate-400">{fmtLat(sun.lat)} {fmtLon(sun.lon)}</span></div>
      <input type="range" min={0} max={1439} value={minutes} aria-label="Time of day in UTC" onChange={(e) => engine.setTime(day + Number(e.target.value) * 60000)} className="h-6 w-full accent-amber-400" />
      <div className={cx('gap-3 text-[11px] text-slate-300', bare ? 'space-y-1' : 'flex justify-between')}><div className="truncate">☀ {flag(sun.cc)} near {sun.placeName}</div><div className="truncate">☾ {flag(moon.cc)} near {moon.placeName}, {Math.round(snap.sky.moonIllumination * 100)}%</div></div>
    </div>
  );
}
