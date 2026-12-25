/** Commercial routes as great-circle arcs with simulated aircraft. Arc height is exaggerated for legibility. */
import { BufferAttribute, BufferGeometry, DoubleSide, InstancedMesh, Matrix4, MeshBasicMaterial, Vector3 } from 'three';
import { FLIGHT_ROUTES, airport } from '../data/flights';
import type { EngineContext, EngineModule, LatLon } from '../types/earth';
import { simulateFlight, type SimFlight } from './flightSchedule';
import { LabelSet, createRibbons, densify, pickNearest, type Ribbons } from './layerKit';
import { RAD, clamp, greatCircleKm } from './projection';
const COLORS: [number, number, number][] = [[0.35, 0.8, 1], [1, 0.75, 0.3], [0.6, 1, 0.6], [1, 0.5, 0.7], [0.7, 0.6, 1]];
export function createFlightRoutes(): EngineModule {
  let rib: Ribbons | null = null, planes: InstancedMesh | null = null, labels: LabelSet | null = null, on = false;
  const paths: LatLon[][] = [], arcs: number[] = [], pos = FLIGHT_ROUTES.map((r) => ({ id: r.id, label: `${r.from} → ${r.to}`, lat: 0, lon: 0, alt: 0 }));
  const sim: SimFlight = { progress: 0, outbound: true, onGround: false, remainingH: 0 }, a = new Vector3(), b = new Vector3(), up = new Vector3(), f = new Vector3(), side = new Vector3(), m = new Matrix4(), at: LatLon = { lat: 0, lon: 0 };
  /** Slerp between two dense points is close enough to linear, but must respect the date line and the poles. */
  const sample = (i: number, t: number): number => {
    const p = paths[i]!, x = clamp(t, 0, 1) * (p.length - 1), k = Math.min(p.length - 2, Math.floor(x)), u = x - k, q = p[k]!, r = p[k + 1]!;
    let d = r.lon - q.lon; if (d > 180) d -= 360; else if (d < -180) d += 360; at.lat = q.lat + (r.lat - q.lat) * u; at.lon = q.lon + d * u; return 0.15 + arcs[i]! * 4 * t * (1 - t);
  };
  const build = (ctx: EngineContext): void => {
    FLIGHT_ROUTES.forEach((r) => { const s = airport(r.from), e = airport(r.to), km = greatCircleKm(s, e); paths.push(densify([s, e], 160)); arcs.push(0.3 + km / 9000); });
    rib = createRibbons(FLIGHT_ROUTES.map((_, i) => ({ points: paths[i]!, alt: 0.15, arc: arcs[i]!, color: COLORS[i % COLORS.length]!, phase: i * 0.21 })), ctx.uniforms, { widthPx: 2.2, opacity: 0.6 }); ctx.world.add(rib.mesh);
    const g = new BufferGeometry(); // simple aircraft silhouette, nose at +Z
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 1, -0.12, 0, -0.9, 0.12, 0, -0.9, 0, 0, 0.35, -0.95, 0, -0.3, 0.95, 0, -0.3, 0, 0, -0.55, -0.38, 0, -0.95, 0.38, 0, -0.95]), 3)); 
    planes = new InstancedMesh(g, new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide }), FLIGHT_ROUTES.length); planes.frustumCulled = false; planes.renderOrder = 6; ctx.world.add(planes);
    labels = new LabelSet(ctx, 'flight', pos.map((p) => ({ id: p.id, lat: 0, lon: 0, alt: 0, text: `✈ ${p.label}`, priority: 1 })), (l) => { const p = pos.find((x) => x.id === l.id)!; ctx.select({ kind: 'flight', id: p.id, label: p.label, lat: p.lat, lon: p.lon }); });
  };
  return {
    id: 'flightRoutes', init() {},
    onSettings(s, ctx) { if (s.showFlights === on) return; on = s.showFlights; if (on && !rib) build(ctx); if (rib) rib.mesh.visible = on; if (planes) planes.visible = on; if (!on) labels?.hideAll(); },
    update(dt, ctx) {
      if (!on || !planes || !labels) return; const t = ctx.timeMs(); ctx.world.updateMatrixWorld(); 
      for (let i = 0; i < pos.length; i++) {
        simulateFlight(i, t, sim); const p = pos[i]!, e = 0.004 * (sim.outbound ? 1 : -1), t0 = clamp(sim.progress, 0.005, 0.995);
        const h2 = sample(i, t0 + e); ctx.project(at.lat, at.lon, h2, b); const h = sample(i, t0); ctx.project(at.lat, at.lon, h, a); p.lat = at.lat; p.lon = at.lon; p.alt = h;
        ctx.project(at.lat, at.lon, h + 1, up).sub(a).normalize(); f.copy(b).sub(a).normalize(); side.crossVectors(up, f).normalize(); up.crossVectors(f, side);
        b.copy(a); ctx.world.localToWorld(b); const s = clamp(b.distanceTo(ctx.camera.position) * Math.tan(ctx.camera.fov * RAD * 0.5) * 0.03, 0.05, 6);
        m.makeBasis(side, up, f).scale(b.set(s, s, s)).setPosition(a); planes.setMatrixAt(i, m); labels.move(p.id, p.lat, p.lon, p.alt);
      }
      planes.instanceMatrix.needsUpdate = true; labels.update(dt, ctx);
    },
    pick: (ray, ctx) => (on ? pickNearest(ray, ctx, 'flight', pos, 0.025) : null),
    dispose() { rib?.dispose(); labels?.dispose(); planes?.geometry.dispose(); planes?.dispose(); },
  };
}
