import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  SAT_MAP_FILTER_META,
  SAT_MAP_ZONE_ORDER,
  ZONE_MAP_BOUNDS,
  buildOverviewMarkersForZone,
  getSatelliteMapCanvas,
  mapUVToWorld,
  worldToMapUV,
  type MapWaypoint,
  type SatMapFilterGroup,
  type SatMapGeometryRegistry,
  type SatMapLivePodracer,
  type SatMapMarker,
  type SatMapTrailPoint,
  type SatMapZoneId,
} from '../game/satMap';

export interface SatMapModalProps {
  open: boolean;
  onClose: () => void;
  currentZone: SatMapZoneId;
  playerX: number;
  playerZ: number;
  playerY: number;
  camYaw: number;
  activeMarkers: SatMapMarker[];
  waypoint: MapWaypoint | null;
  onSetWaypoint: (wp: MapWaypoint | null) => void;
  onQuickTravel: (dest: 'spaceport' | 'jundland' | 'mos_espa') => void;
  discoveredDistricts: string[];
  discoveredJundlandLandmarks: string[];
  discoveredMosEspa: boolean;
  getSpaceportHeight: (x: number, z: number) => number;
  geometryRegistry?: SatMapGeometryRegistry;
  playerTrail?: SatMapTrailPoint[];
  livePodracers?: SatMapLivePodracer[];
  phaseLabel?: 'DAWN' | 'DAY' | 'DUSK' | 'NIGHT';
  timeLabel?: string;
}

const ALL_FILTERS: SatMapFilterGroup[] = ['landmarks', 'transit', 'npcs', 'threats', 'loot'];

function getPhaseTint(phase?: 'DAWN' | 'DAY' | 'DUSK' | 'NIGHT'): string | null {
  if (phase === 'NIGHT') return 'rgba(14, 24, 58, 0.44)';
  if (phase === 'DUSK') return 'rgba(110, 38, 18, 0.22)';
  if (phase === 'DAWN') return 'rgba(218, 128, 64, 0.14)';
  return null;
}

export function SatMapModal({
  open,
  onClose,
  currentZone,
  playerX,
  playerZ,
  playerY,
  camYaw,
  activeMarkers,
  waypoint,
  onSetWaypoint,
  onQuickTravel,
  discoveredDistricts,
  discoveredJundlandLandmarks,
  discoveredMosEspa,
  getSpaceportHeight,
  geometryRegistry,
  playerTrail = [],
  livePodracers = [],
  phaseLabel = 'DAY',
  timeLabel = '12:00',
}: SatMapModalProps) {
  const [viewZone, setViewZone] = useState<SatMapZoneId>(currentZone);
  const [palaceFloor, setPalaceFloor] = useState<'upper' | 'pit'>(playerY < -3.5 ? 'pit' : 'upper');
  const [zoom, setZoom] = useState(1.25);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showSweep, setShowSweep] = useState(true);
  const [showTrail, setShowTrail] = useState(true);
  const [showNightFx, setShowNightFx] = useState(true);
  const [showPoiList, setShowPoiList] = useState(false);
  const [hoverWorld, setHoverWorld] = useState<{ x: number; z: number } | null>(null);
  const [activeFilters, setActiveFilters] = useState<Record<SatMapFilterGroup, boolean>>({
    landmarks: true,
    transit: true,
    npcs: true,
    threats: true,
    loot: true,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  } | null>(null);
  const prevOpenRef = useRef(false);

  // Refs for smooth 60fps animation loop without React effect churn
  const animStateRef = useRef({
    satCanvas: null as HTMLCanvasElement | null,
    viewZone,
    currentZone,
    playerX,
    playerZ,
    camYaw,
    zoom,
    panX,
    panY,
    waypoint,
    markersForView: [] as SatMapMarker[],
    playerTrail,
    livePodracers,
    phaseLabel,
    showSweep,
    showTrail,
    showNightFx,
  });

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setViewZone(currentZone);
      if (currentZone === 'jabbas_palace') {
        setPalaceFloor(playerY < -3.5 ? 'pit' : 'upper');
      }
      setZoom(currentZone === 'mos_espa' ? 1.15 : 1.35);
      setPanX(0);
      setPanY(0);
      setSelectedId(null);
    }
    prevOpenRef.current = open;
  }, [open, currentZone, playerY]);

  const bounds = ZONE_MAP_BOUNDS[viewZone];

  const markersForView = useMemo(() => {
    const raw =
      viewZone === currentZone
        ? activeMarkers
        : buildOverviewMarkersForZone(
            viewZone,
            discoveredDistricts,
            discoveredJundlandLandmarks,
            discoveredMosEspa
          );
    return raw.filter((m) => m.kind === 'quest' || m.kind === 'waypoint' || activeFilters[m.group]);
  }, [
    viewZone,
    currentZone,
    activeMarkers,
    discoveredDistricts,
    discoveredJundlandLandmarks,
    discoveredMosEspa,
    activeFilters,
  ]);

  const selectedMarker = useMemo(
    () => markersForView.find((m) => m.id === selectedId) ?? null,
    [markersForView, selectedId]
  );

  const threatCount = useMemo(
    () => markersForView.filter((m) => m.kind === 'enemy').length,
    [markersForView]
  );

  const sortedPoiMarkers = useMemo(() => {
    const list = [...markersForView];
    if (viewZone === currentZone) {
      list.sort(
        (a, b) =>
          Math.hypot(a.x - playerX, a.z - playerZ) -
          Math.hypot(b.x - playerX, b.z - playerZ)
      );
    } else {
      list.sort((a, b) => a.label.localeCompare(b.label));
    }
    return list;
  }, [markersForView, viewZone, currentZone, playerX, playerZ]);

  const satCanvas = useMemo(
    () =>
      open
        ? getSatelliteMapCanvas(viewZone, getSpaceportHeight, palaceFloor, geometryRegistry)
        : null,
    [open, viewZone, getSpaceportHeight, palaceFloor, geometryRegistry]
  );

  // Sync latest live data into animation ref
  animStateRef.current = {
    satCanvas,
    viewZone,
    currentZone,
    playerX,
    playerZ,
    camYaw,
    zoom,
    panX,
    panY,
    waypoint,
    markersForView,
    playerTrail,
    livePodracers,
    phaseLabel,
    showSweep,
    showTrail,
    showNightFx,
  };

  // Continuous live orbital telemetry canvas animation (sweep, pulses, trail, podracers, day/night tint)
  useEffect(() => {
    if (!open) return;
    let rafId = 0;

    const draw = (nowMs: number) => {
      const s = animStateRef.current;
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (canvas && container && s.satCanvas) {
        const rect = container.getBoundingClientRect();
        const w = Math.max(240, Math.floor(rect.width));
        const h = Math.max(200, Math.floor(rect.height));
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = '#090604';
          ctx.fillRect(0, 0, w, h);

          const zBounds = ZONE_MAP_BOUNDS[s.viewZone];
          const baseSize = Math.min(w, h) * 0.94;
          const drawSize = baseSize * s.zoom;
          const left = w / 2 - drawSize / 2 + s.panX;
          const top = h / 2 - drawSize / 2 + s.panY;

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(s.satCanvas, left, top, drawSize, drawSize);

          // Live Tatooine day/night atmospheric grading
          if (s.showNightFx) {
            const tint = getPhaseTint(s.phaseLabel);
            if (tint) {
              ctx.fillStyle = tint;
              ctx.fillRect(left, top, drawSize, drawSize);
            }
          }

          // Map frame border
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.58)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(left, top, drawSize, drawSize);

          // Live rotating orbital scan sweep beam
          if (s.showSweep) {
            const angle = (nowMs * 0.00055) % (Math.PI * 2);
            const cx = left + drawSize / 2;
            const cy = top + drawSize / 2;
            const rad = drawSize * 0.72;
            ctx.save();
            ctx.beginPath();
            ctx.rect(left, top, drawSize, drawSize);
            ctx.clip();
            const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
            grad.addColorStop(0, 'rgba(34, 211, 238, 0.14)');
            grad.addColorStop(1, 'rgba(34, 211, 238, 0.02)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, rad, angle - 0.5, angle);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = 'rgba(34, 211, 238, 0.32)';
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(angle) * rad, cy + Math.sin(angle) * rad);
            ctx.stroke();
            ctx.restore();
          }

          const tPulse = (nowMs * 0.0014) % 1;

          // Live pulsing sonar rings around Quest, Waypoint, Bosses & Raid Loot
          for (const m of s.markersForView) {
            const isBoss = m.id === 'boss_krayt' || m.id === 'jp_rancor';
            const isPulse =
              m.kind === 'quest' || m.kind === 'waypoint' || m.kind === 'loot' || isBoss;
            if (!isPulse) continue;
            const [mu, mv] = worldToMapUV(m.x, m.z, zBounds);
            const mx = left + mu * drawSize;
            const my = top + mv * drawSize;
            const maxR = isBoss ? 34 : m.kind === 'waypoint' || m.kind === 'quest' ? 24 : 16;
            const r = 6 + tPulse * maxR;
            ctx.save();
            ctx.beginPath();
            ctx.arc(mx, my, r, 0, Math.PI * 2);
            ctx.strokeStyle = isBoss ? '#ef4444' : m.color;
            ctx.globalAlpha = (1 - tPulse) * 0.8;
            ctx.lineWidth = isBoss ? 2.2 : 1.7;
            ctx.stroke();
            if (isBoss) {
              ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
              ctx.globalAlpha = 0.7;
              ctx.beginPath();
              ctx.arc(mx, my, 18, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          // Live Podracers zooming along the Boonta Eve Classic circuit
          if (s.viewZone === 'mos_espa' && s.livePodracers.length > 0) {
            for (const pod of s.livePodracers) {
              const [pu, pv] = worldToMapUV(pod.x, pod.z, zBounds);
              const rx = left + pu * drawSize;
              const ry = top + pv * drawSize;
              ctx.save();
              if (pod.boosting && !pod.dnf) {
                ctx.beginPath();
                ctx.arc(rx, ry, 10 + tPulse * 6, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
                ctx.lineWidth = 1.5;
                ctx.stroke();
              }
              ctx.beginPath();
              ctx.arc(rx, ry, pod.dnf ? 4 : 6.5, 0, Math.PI * 2);
              ctx.fillStyle = pod.dnf ? '#52525b' : pod.color;
              ctx.strokeStyle = '#090604';
              ctx.lineWidth = 1.8;
              ctx.fill();
              ctx.stroke();
              if (!pod.dnf) {
                ctx.font = '800 9px ui-monospace, SFMono-Regular, Menlo, monospace';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = '#090604';
                ctx.fillText(`${pod.rank}`, rx, ry + 0.5);
              }
              ctx.restore();
            }
          }

          // Live player breadcrumb trail & active route line
          if (s.viewZone === s.currentZone) {
            if (s.showTrail && s.playerTrail.length > 1) {
              ctx.save();
              ctx.lineCap = 'round';
              ctx.lineJoin = 'round';
              for (let i = 1; i < s.playerTrail.length; i += 1) {
                const p0 = s.playerTrail[i - 1];
                const p1 = s.playerTrail[i];
                const [u0, v0] = worldToMapUV(p0.x, p0.z, zBounds);
                const [u1, v1] = worldToMapUV(p1.x, p1.z, zBounds);
                const alpha = (i / s.playerTrail.length) * 0.68;
                ctx.strokeStyle = `rgba(251, 191, 36, ${alpha.toFixed(2)})`;
                ctx.lineWidth = 2.1;
                ctx.beginPath();
                ctx.moveTo(left + u0 * drawSize, top + v0 * drawSize);
                ctx.lineTo(left + u1 * drawSize, top + v1 * drawSize);
                ctx.stroke();
              }
              ctx.restore();
            }

            const [pu, pv] = worldToMapUV(s.playerX, s.playerZ, zBounds);
            const px = left + pu * drawSize;
            const py = top + pv * drawSize;

            const targetLineMarker =
              s.waypoint && s.waypoint.zone === s.viewZone
                ? { x: s.waypoint.x, z: s.waypoint.z, color: '#22d3ee' }
                : (() => {
                    const qm = s.markersForView.find((m) => m.kind === 'quest');
                    return qm ? { x: qm.x, z: qm.z, color: '#fde047' } : null;
                  })();

            if (targetLineMarker) {
              const [tu, tv] = worldToMapUV(targetLineMarker.x, targetLineMarker.z, zBounds);
              ctx.save();
              ctx.setLineDash([7, 6]);
              ctx.lineDashOffset = -nowMs * 0.024;
              ctx.strokeStyle = targetLineMarker.color;
              ctx.lineWidth = 2;
              ctx.globalAlpha = 0.85;
              ctx.beginPath();
              ctx.moveTo(px, py);
              ctx.lineTo(left + tu * drawSize, top + tv * drawSize);
              ctx.stroke();
              ctx.restore();
            }

            // Camera view cone + live pulsing halo + player chevron aligned to Three.js forward (-sin, -cos)
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(-s.camYaw);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, 34, -Math.PI / 2 - 0.52, -Math.PI / 2 + 0.52);
            ctx.closePath();
            ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(0, -10);
            ctx.lineTo(7, 7);
            ctx.lineTo(0, 3.5);
            ctx.lineTo(-7, 7);
            ctx.closePath();
            ctx.fillStyle = '#fef3c7';
            ctx.strokeStyle = '#090604';
            ctx.lineWidth = 2;
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }
      }
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [open]);

  if (!open) return null;

  const getMapLayout = () => {
    const rect = containerRef.current?.getBoundingClientRect();
    const w = Math.max(240, rect?.width ?? 600);
    const h = Math.max(200, rect?.height ?? 420);
    const drawSize = Math.min(w, h) * 0.94 * zoom;
    const left = w / 2 - drawSize / 2 + panX;
    const top = h / 2 - drawSize / 2 + panY;
    return { w, h, left, top, drawSize };
  };

  const focusWorldPoint = (wx: number, wz: number, targetZoom?: number) => {
    const { w, h, drawSize: curDrawSize } = getMapLayout();
    const nextZ = targetZoom ?? zoom;
    const nextDraw = Math.min(w, h) * 0.94 * nextZ;
    const [u, v] = worldToMapUV(wx, wz, bounds);
    setZoom(nextZ);
    setPanX(w / 2 - (w / 2 - nextDraw / 2 + u * nextDraw));
    setPanY(h / 2 - (h / 2 - nextDraw / 2 + v * nextDraw));
    return curDrawSize;
  };

  const recenterOnPlayer = () => {
    if (viewZone !== currentZone) {
      setPanX(0);
      setPanY(0);
      setZoom(1.3);
      return;
    }
    focusWorldPoint(playerX, playerZ, Math.max(1.6, zoom));
  };

  const clientToWorld = (clientX: number, clientY: number): { x: number; z: number } | null => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const layout = getMapLayout();
    const u = (clientX - rect.left - layout.left) / layout.drawSize;
    const v = (clientY - rect.top - layout.top) / layout.drawSize;
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    const [wx, wz] = mapUVToWorld(u, v, bounds);
    return { x: wx, z: wz };
  };

  const toggleFilter = (g: SatMapFilterGroup) => {
    setActiveFilters((prev) => ({ ...prev, [g]: !prev[g] }));
  };

  const layout = getMapLayout();
  const worldSpanX = bounds.maxX - bounds.minX;
  const pxPerMeter = layout.drawSize / Math.max(1, worldSpanX);
  const scaleMeters =
    worldSpanX > 300 ? 100 : worldSpanX > 150 ? 50 : worldSpanX > 50 ? 20 : 5;
  const scaleBarPx = Math.max(28, Math.min(110, Math.round(scaleMeters * pxPerMeter)));

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-black/82 safe-modal-inset"
      role="dialog"
      aria-modal="true"
      aria-label="Outer Rim Live Satellite Map"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full h-full max-w-[1080px] max-h-[720px] flex flex-col bg-[#100a06]/97 border-2 border-amber-600/80 text-amber-50 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Live Telemetry Header */}
        <div className="shrink-0 px-3 py-2 bg-[#0c0704] border-b border-amber-800/65 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-400" />
            </span>
            <div className="min-w-0">
              <div className="text-[10px] font-hud-mono uppercase tracking-wider text-cyan-300 flex items-center gap-2 flex-wrap">
                <span>LIVE ORBITAL FEED</span>
                <span className="text-amber-300/85">
                  {phaseLabel} · {timeLabel}
                </span>
                {threatCount > 0 && (
                  <span className="text-red-300">{threatCount} THREAT{threatCount > 1 ? 'S' : ''}</span>
                )}
              </div>
              <h2 className="text-sm font-bold text-amber-100 truncate">
                {bounds.label}
                {viewZone === 'jabbas_palace'
                  ? ` · ${palaceFloor === 'pit' ? 'Rancor Pit' : 'Upper Levels'}`
                  : ''}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {viewZone === 'mos_espa' && (
              <button
                type="button"
                onClick={() => {
                  if (zoom > 3.2) {
                    setZoom(1.15);
                    setPanX(0);
                    setPanY(0);
                  } else {
                    focusWorldPoint(0, 68, 5.2);
                  }
                }}
                className="min-h-[30px] px-2 bg-[#162129] hover:bg-cyan-900/70 border border-cyan-600/65 text-[10px] font-hud-mono text-cyan-200 cursor-pointer"
              >
                {zoom > 3.2 ? 'Full Circuit' : 'Arena Plaza'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowPoiList((v) => !v)}
              className={`min-h-[30px] px-2 border text-[10px] font-hud-mono cursor-pointer ${
                showPoiList
                  ? 'bg-amber-800/80 border-amber-400 text-white'
                  : 'bg-[#241710] border-amber-700/60 text-amber-200 hover:bg-amber-900/60'
              }`}
            >
              Index ({sortedPoiMarkers.length})
            </button>
            {viewZone === currentZone && (
              <button
                type="button"
                onClick={recenterOnPlayer}
                className="min-h-[30px] px-2 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-[10px] font-hud-mono text-amber-200 cursor-pointer"
              >
                Center
              </button>
            )}
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.35).toFixed(2))))}
              aria-label="Zoom out"
              className="min-h-[30px] w-7 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-sm font-bold text-amber-100 cursor-pointer"
            >
              −
            </button>
            <span className="text-[10px] font-hud-mono text-amber-300/85 w-9 text-center">
              {zoom.toFixed(1)}×
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(6.0, Number((z + 0.35).toFixed(2))))}
              aria-label="Zoom in"
              className="min-h-[30px] w-7 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/60 text-sm font-bold text-amber-100 cursor-pointer"
            >
              +
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[30px] px-2.5 bg-amber-700 hover:bg-amber-600 text-xs font-bold text-white cursor-pointer"
            >
              Close (M)
            </button>
          </div>
        </div>

        {/* Zone Tabs + Layer & Filter Chips */}
        <div className="shrink-0 px-3 py-1.5 bg-[#150d08] border-b border-amber-900/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {SAT_MAP_ZONE_ORDER.map((zid) => {
              const active = zid === viewZone;
              const isHere = zid === currentZone;
              return (
                <button
                  key={zid}
                  type="button"
                  onClick={() => {
                    setViewZone(zid);
                    setPanX(0);
                    setPanY(0);
                    setZoom(zid === 'mos_espa' ? 1.15 : 1.35);
                    setSelectedId(null);
                  }}
                  className={`px-2 py-1 text-[10px] font-hud-mono border cursor-pointer transition-colors ${
                    active
                      ? 'bg-amber-700 border-amber-300 text-white font-bold'
                      : 'bg-[#21150e] border-amber-800/60 text-amber-200/85 hover:bg-amber-950/70'
                  }`}
                >
                  {ZONE_MAP_BOUNDS[zid].shortLabel}
                  {isHere ? ' •' : ''}
                </button>
              );
            })}
            {viewZone === 'jabbas_palace' && (
              <button
                type="button"
                onClick={() => setPalaceFloor((f) => (f === 'upper' ? 'pit' : 'upper'))}
                className="px-2 py-1 text-[10px] font-hud-mono border border-red-500/70 bg-red-950/60 text-red-200 cursor-pointer"
              >
                {palaceFloor === 'upper' ? 'View Pit' : 'View Upper'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {ALL_FILTERS.map((g) => {
              const meta = SAT_MAP_FILTER_META[g];
              const on = activeFilters[g];
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => toggleFilter(g)}
                  className={`px-1.5 py-0.5 text-[10px] font-hud-mono border flex items-center gap-1 cursor-pointer ${
                    on
                      ? 'bg-[#241710] border-amber-600/70 text-amber-100'
                      : 'bg-[#120b07] border-amber-900/40 text-amber-400/45'
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: on ? meta.color : '#52525b' }}
                  />
                  {meta.label}
                </button>
              );
            })}
            <span className="w-px h-4 bg-amber-800/60 mx-0.5" />
            <button
              type="button"
              onClick={() => setShowSweep((v) => !v)}
              className={`px-1.5 py-0.5 text-[10px] font-hud-mono border cursor-pointer ${
                showSweep
                  ? 'bg-cyan-950/80 border-cyan-500/70 text-cyan-200'
                  : 'bg-[#120b07] border-amber-900/40 text-amber-400/45'
              }`}
            >
              Sweep
            </button>
            <button
              type="button"
              onClick={() => setShowTrail((v) => !v)}
              className={`px-1.5 py-0.5 text-[10px] font-hud-mono border cursor-pointer ${
                showTrail
                  ? 'bg-amber-950/80 border-amber-500/70 text-amber-200'
                  : 'bg-[#120b07] border-amber-900/40 text-amber-400/45'
              }`}
            >
              Trail
            </button>
            <button
              type="button"
              onClick={() => setShowNightFx((v) => !v)}
              className={`px-1.5 py-0.5 text-[10px] font-hud-mono border cursor-pointer ${
                showNightFx
                  ? 'bg-indigo-950/80 border-indigo-400/70 text-indigo-200'
                  : 'bg-[#120b07] border-amber-900/40 text-amber-400/45'
              }`}
            >
              Light
            </button>
          </div>
        </div>

        {/* Main Body: Optional POI Index Sidebar + Live Animated Map Viewport */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {showPoiList && (
            <div className="w-52 shrink-0 bg-[#120b07] border-r border-amber-900/70 overflow-y-auto p-2 flex flex-col gap-1">
              <div className="text-[10px] font-hud-mono uppercase text-amber-400/80 px-1 pb-1 border-b border-amber-900/50">
                Live Contacts
              </div>
              {sortedPoiMarkers.map((m) => {
                const dist =
                  viewZone === currentZone
                    ? Math.round(Math.hypot(m.x - playerX, m.z - playerZ))
                    : null;
                const active = m.id === selectedId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(m.id);
                      focusWorldPoint(m.x, m.z, Math.max(zoom, viewZone === 'mos_espa' ? 2.5 : 1.7));
                    }}
                    className={`w-full text-left px-2 py-1.5 border text-[11px] flex items-center justify-between gap-2 cursor-pointer ${
                      active
                        ? 'bg-amber-900/55 border-amber-400 text-white'
                        : 'bg-[#1b110b] border-amber-900/40 text-amber-100/90 hover:bg-amber-950/60'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: m.color }}
                      />
                      <span className="truncate">{m.label}</span>
                    </span>
                    {dist !== null && (
                      <span className="text-[9px] font-hud-mono text-amber-300/75 shrink-0">
                        {dist}m
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Interactive Live Map Viewport */}
          <div
            ref={containerRef}
            className="relative flex-1 min-h-0 overflow-hidden bg-[#090604] touch-none select-none cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              dragRef.current = {
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                origPanX: panX,
                origPanY: panY,
                moved: false,
              };
              (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => {
              const world = clientToWorld(e.clientX, e.clientY);
              setHoverWorld(world);
              const d = dragRef.current;
              if (!d || d.pointerId !== e.pointerId) return;
              const dx = e.clientX - d.startX;
              const dy = e.clientY - d.startY;
              if (Math.hypot(dx, dy) > 4) d.moved = true;
              setPanX(d.origPanX + dx);
              setPanY(d.origPanY + dy);
            }}
            onPointerUp={(e) => {
              if (dragRef.current?.pointerId === e.pointerId) {
                dragRef.current = null;
              }
            }}
            onPointerLeave={() => setHoverWorld(null)}
            onDoubleClick={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              const world = clientToWorld(e.clientX, e.clientY);
              if (!world) return;
              onSetWaypoint({
                zone: viewZone,
                x: world.x,
                z: world.z,
                label: `Pin (${Math.round(world.x)}, ${Math.round(world.z)})`,
              });
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              const world = clientToWorld(e.clientX, e.clientY);
              if (!world) return;
              onSetWaypoint({
                zone: viewZone,
                x: world.x,
                z: world.z,
                label: `Pin (${Math.round(world.x)}, ${Math.round(world.z)})`,
              });
            }}
            onWheel={(e) => {
              e.preventDefault();
              const delta = e.deltaY < 0 ? 0.25 : -0.25;
              setZoom((z) => Math.max(0.85, Math.min(6.0, Number((z + delta).toFixed(2)))));
            }}
          >
            <canvas ref={canvasRef} className="w-full h-full block" />

            {/* Crisp Interactive Marker Pins synced 1:1 with HUD Radar */}
            {markersForView.map((m) => {
              const [u, v] = worldToMapUV(m.x, m.z, bounds);
              const sx = layout.left + u * layout.drawSize;
              const sy = layout.top + v * layout.drawSize;
              if (sx < -24 || sx > layout.w + 24 || sy < -24 || sy > layout.h + 24) return null;
              const isSelected = m.id === selectedId;
              const isWp =
                waypoint &&
                waypoint.zone === viewZone &&
                Math.hypot(waypoint.x - m.x, waypoint.z - m.z) < 0.8;
              return (
                <button
                  key={m.id}
                  type="button"
                  title={m.label}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedId(m.id);
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform ${
                    isSelected ? 'scale-125 z-20' : m.kind === 'quest' || isWp ? 'z-10' : 'z-[5]'
                  }`}
                  style={{ left: sx, top: sy }}
                >
                  <span
                    className={`block ${
                      m.kind === 'quest' ||
                      m.kind === 'loot' ||
                      m.kind === 'waypoint' ||
                      m.kind === 'time_trial'
                        ? 'w-3.5 h-3.5 rotate-45 border-2 border-black'
                        : m.kind === 'door' || m.kind === 'taxi'
                        ? 'w-3.5 h-3.5 rounded-sm border-2 border-black'
                        : 'w-3 h-3 rounded-full border border-black'
                    } ${isSelected || isWp ? 'ring-2 ring-white shadow-lg' : 'shadow'}`}
                    style={{ backgroundColor: isWp ? '#22d3ee' : m.color }}
                  />
                </button>
              );
            })}

            {/* Compass Rose (Top-Right) */}
            <div className="pointer-events-none absolute top-2.5 right-2.5 w-9 h-9 rounded-full bg-[#120b07]/85 border border-amber-700/65 flex items-center justify-center shadow">
              <span className="text-[10px] font-hud-mono font-bold text-amber-300">N</span>
              <span className="absolute -top-1 w-0 h-0 border-l-[3px] border-l-transparent border-r-[3px] border-r-transparent border-b-[5px] border-b-amber-400" />
            </div>

            {/* Active Waypoint Clear Pill */}
            {waypoint && (
              <div className="absolute top-2.5 left-2.5 z-20 bg-[#0d1c22]/92 border border-cyan-500/80 px-2.5 py-1 flex items-center gap-2 text-[10px] font-hud-mono text-cyan-100">
                <span>WP: {waypoint.label}</span>
                <button
                  type="button"
                  onClick={() => onSetWaypoint(null)}
                  className="text-cyan-300 hover:text-white font-bold cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}

            {/* Dynamic Scale Bar & Live Cursor Telemetry (Bottom-Right) */}
            <div className="pointer-events-none absolute bottom-2.5 right-2.5 z-20 flex flex-col items-end gap-1">
              {hoverWorld && (
                <div className="bg-[#0d0805]/88 border border-amber-800/70 px-2 py-0.5 text-[10px] font-hud-mono text-amber-200">
                  X {Math.round(hoverWorld.x)} · Z {Math.round(hoverWorld.z)}
                  {viewZone === currentZone
                    ? ` · ${Math.round(Math.hypot(hoverWorld.x - playerX, hoverWorld.z - playerZ))}m`
                    : ''}
                  <span className="text-cyan-300/75 ml-1.5">Dbl-click / R-click: Pin</span>
                </div>
              )}
              <div className="bg-[#0d0805]/82 border border-amber-800/55 px-2 py-1 flex items-center gap-2">
                <div
                  className="h-1.5 border-x border-b border-amber-300/85"
                  style={{ width: scaleBarPx }}
                />
                <span className="text-[9px] font-hud-mono text-amber-200">{scaleMeters}m</span>
              </div>
            </div>

            {/* Selected Marker Inspector Card */}
            {selectedMarker && (
              <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-[300px] z-30 bg-[#140d09]/95 border border-amber-500/85 p-2.5 shadow-2xl">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: selectedMarker.color }}
                      />
                      <span className="text-xs font-bold text-amber-100 truncate">
                        {selectedMarker.label}
                      </span>
                    </div>
                    {selectedMarker.subtitle && (
                      <div className="text-[11px] text-amber-200/75 mt-0.5 leading-snug">
                        {selectedMarker.subtitle}
                      </div>
                    )}
                    <div className="text-[10px] font-hud-mono text-amber-300/80 mt-1">
                      {viewZone === currentZone
                        ? `${Math.round(Math.hypot(selectedMarker.x - playerX, selectedMarker.z - playerZ))}m away · `
                        : ''}
                      X {Math.round(selectedMarker.x)} · Z {Math.round(selectedMarker.z)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="text-xs text-amber-300/80 hover:text-white px-1 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onSetWaypoint({
                        zone: viewZone,
                        x: selectedMarker.x,
                        z: selectedMarker.z,
                        label: selectedMarker.label,
                      })
                    }
                    className="min-h-[30px] px-2.5 bg-cyan-800 hover:bg-cyan-700 border border-cyan-400/70 text-[11px] font-bold text-white cursor-pointer"
                  >
                    Set Waypoint
                  </button>
                  {selectedMarker.quickTravelDest && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onQuickTravel(selectedMarker.quickTravelDest!);
                      }}
                      className="min-h-[30px] px-2.5 bg-amber-700 hover:bg-amber-600 border border-amber-400/70 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Quick Travel
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
