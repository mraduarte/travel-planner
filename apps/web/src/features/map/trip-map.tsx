import 'maplibre-gl/dist/maplibre-gl.css';
import {
  type GeoJSONSource,
  LngLatBounds,
  Map as MapLibre,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useRef, useState } from 'react';
import type { StyleSpecification } from 'maplibre-gl';

export const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

// O maplibre procura o worker ao lado do próprio arquivo, o que não vale depois do bundle.
// Apontamos para a cópia que o Vite publica junto dos assets.
setWorkerUrl(workerUrl);

/** Fundo liso para quando os tiles não carregam: marcadores e linhas continuam funcionando. */
const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#e4ebe5' } }],
};

export interface MapPoint {
  id: string;
  kind: 'city' | 'place' | 'activity';
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  color: string;
  /** Número exibido no marcador (ordem da cidade ou da atividade no dia). */
  label?: string;
}

export interface MapLine {
  id: string;
  coordinates: [number, number][];
  color: string;
  dashed?: boolean;
}

function markerElement(point: MapPoint, selected: boolean): HTMLElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.setAttribute('aria-label', point.title);
  const size = point.kind === 'city' ? 30 : point.kind === 'activity' ? 26 : 14;
  Object.assign(el.style, {
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: '999px',
    background: point.color,
    border: `${point.kind === 'place' ? 2 : 3}px solid #fff`,
    boxShadow: selected ? '0 0 0 4px rgba(242,179,61,.7)' : '0 1px 4px rgba(15,36,38,.35)',
    color: point.kind === 'activity' ? '#0f2426' : '#f7f8f4',
    font: '700 12px Figtree Variable, sans-serif',
    display: 'grid',
    placeItems: 'center',
    cursor: 'pointer',
    padding: '0',
  });
  if (point.label) el.textContent = point.label;
  return el;
}

function popupContent(point: MapPoint): HTMLElement {
  const root = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = point.title;
  title.style.display = 'block';
  root.append(title);
  if (point.subtitle) {
    const sub = document.createElement('span');
    sub.textContent = point.subtitle;
    sub.style.color = '#4a5e5f';
    sub.style.fontSize = '12px';
    root.append(sub);
  }
  return root;
}

/** Mapa MapLibre com tiles gratuitos do OpenFreeMap. Marcadores e linhas vêm prontos de fora. */
export function TripMap({
  points,
  lines,
  selectedId,
  onSelect,
  className,
}: {
  points: MapPoint[];
  lines: MapLine[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const markers = useRef<Marker[]>([]);
  const loaded = useRef(false);
  const lastFit = useRef('');
  const pendingLines = useRef(lines);
  const [baseFailed, setBaseFailed] = useState(false);
  pendingLines.current = lines;

  useEffect(() => {
    if (!container.current) return;
    const instance = new MapLibre({
      container: container.current,
      style: MAP_STYLE,
      center: [10, 30],
      zoom: 1.5,
      attributionControl: { compact: true },
    });
    instance.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    // 'style.load' roda a cada estilo carregado, inclusive o fundo reserva.
    instance.on('style.load', () => {
      loaded.current = true;
      if (instance.getSource('lines')) return;
      instance.addSource('lines', { type: 'geojson', data: toGeoJson(pendingLines.current) });
      instance.addLayer({
        id: 'lines-solid',
        type: 'line',
        source: 'lines',
        filter: ['!=', ['get', 'dashed'], true],
        paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': 0.85 },
        layout: { 'line-cap': 'round', 'line-join': 'round' },
      });
      instance.addLayer({
        id: 'lines-dashed',
        type: 'line',
        source: 'lines',
        filter: ['==', ['get', 'dashed'], true],
        paint: { 'line-color': ['get', 'color'], 'line-width': 2.5, 'line-dasharray': [2, 2] },
      });
    });
    let usingFallback = false;
    instance.on('error', () => {
      if (usingFallback || instance.isStyleLoaded()) return;
      usingFallback = true;
      setBaseFailed(true);
      instance.setStyle(FALLBACK_STYLE);
    });
    map.current = instance;
    return () => {
      instance.remove();
      map.current = null;
      loaded.current = false;
    };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const source = loaded.current
      ? (instance.getSource('lines') as GeoJSONSource | undefined)
      : undefined;
    source?.setData(toGeoJson(lines));
  }, [lines]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    for (const m of markers.current) m.remove();
    markers.current = points.map((point) => {
      const el = markerElement(point, point.id === selectedId);
      el.addEventListener('click', () => onSelect?.(point.id));
      return new Marker({ element: el })
        .setLngLat([point.lng, point.lat])
        .setPopup(new Popup({ offset: 16, closeButton: false }).setDOMContent(popupContent(point)))
        .addTo(instance);
    });

    // Reenquadra só quando o conjunto de pontos muda, não a cada seleção.
    const key = points.map((p) => p.id).join();
    if (key !== lastFit.current && points.length > 0) {
      lastFit.current = key;
      const bounds = new LngLatBounds();
      for (const p of points) bounds.extend([p.lng, p.lat]);
      instance.fitBounds(bounds, { padding: 60, maxZoom: 14, duration: 600 });
    }
  }, [points, selectedId, onSelect]);

  useEffect(() => {
    const point = points.find((p) => p.id === selectedId);
    if (point && map.current) map.current.easeTo({ center: [point.lng, point.lat], duration: 400 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return (
    <div className={`relative ${className ?? ''}`}>
      <div ref={container} className="h-full w-full" />
      {baseFailed ? (
        <p className="absolute left-3 top-3 rounded-md bg-white/90 px-2.5 py-1 text-[12px] text-ink-soft shadow-sm">
          O mapa de fundo não carregou agora. Os pontos e rotas continuam aqui.
        </p>
      ) : null}
    </div>
  );
}

function toGeoJson(lines: MapLine[]): Parameters<GeoJSONSource['setData']>[0] {
  return {
    type: 'FeatureCollection' as const,
    features: lines
      .filter((l) => l.coordinates.length >= 2)
      .map((l) => ({
        type: 'Feature' as const,
        properties: { id: l.id, color: l.color, dashed: Boolean(l.dashed) },
        geometry: { type: 'LineString' as const, coordinates: l.coordinates },
      })),
  };
}
