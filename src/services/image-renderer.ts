import { PassThrough } from 'stream';
import { performance } from 'node:perf_hooks';
import PImage from 'pureimage';
import area from '@turf/area';
import bbox from '@turf/bbox';
import type { Feature, Geometry, MultiPolygon, Polygon } from 'geojson';
import { createSessionID, getLogger } from '../logger';
import { getAppConfig } from './state';
import { getTileProvider, type TileProvider } from './tile-provider';
import { getDiscordImageService } from './discord-image';
import type {
  AOIResolved,
  BBox,
  DrawingInfo,
  FeatureCache,
  ImageRenderConfig,
  LayerResolved,
} from '../types/domain';

export interface RenderImageInput {
  candidates: FeatureCache[];
  aoiID: string;
  layerID: string;
}

interface ImageConfigResolved {
  width: number;
  height: number;
  paddingRatio: number;
  candidateStyle: DrawingInfo;
  nonCandidateStyle: DrawingInfo;
  aoiStyle: DrawingInfo;
  backgroundColor: string;
}

interface PixelPoint {
  x: number;
  y: number;
}

const DEFAULT_WIDTH = 1024;
const DEFAULT_HEIGHT = 768;
const DEFAULT_PADDING_RATIO = 0.08;
const DEFAULT_BACKGROUND = '#f8fafc';
const DEFAULT_CANDIDATE_STYLE: DrawingInfo = {
  fill: { color: 'rgba(46, 144, 255, 0.35)' },
  outline: { color: '#000000', width: 2 },
};
const DEFAULT_OTHER_STYLE: DrawingInfo = {
  fill: { color: 'rgba(160, 174, 192, 0.18)' },
  outline: { color: '#4a5568', width: 1 },
};
const DEFAULT_AOI_STYLE: DrawingInfo = {
  fill: { color: 'rgba(0,0,0,0)' },
  outline: { color: 'rgba(255,125,35,0.9)', width: 2 },
};

function resolveImageConfig(cfg?: ImageRenderConfig): ImageConfigResolved {
  return {
    width: cfg?.width ?? DEFAULT_WIDTH,
    height: cfg?.height ?? DEFAULT_HEIGHT,
    paddingRatio: cfg?.paddingRatio ?? DEFAULT_PADDING_RATIO,
    candidateStyle: { ...DEFAULT_CANDIDATE_STYLE, ...(cfg?.candidateStyle ?? {}) },
    nonCandidateStyle: { ...DEFAULT_OTHER_STYLE, ...(cfg?.nonCandidateStyle ?? {}) },
    aoiStyle: { ...DEFAULT_AOI_STYLE, ...(cfg?.aoiStyle ?? {}) },
    backgroundColor: cfg?.backgroundColor ?? DEFAULT_BACKGROUND,
  };
}

function padBBox(box: BBox, ratio: number): BBox {
  const width = box.maxX - box.minX;
  const height = box.maxY - box.minY;
  const padX = width * ratio;
  const padY = height * ratio;
  return {
    minX: box.minX - padX,
    minY: box.minY - padY,
    maxX: box.maxX + padX,
    maxY: box.maxY + padY,
  };
}

function geometryToRings(geometry: Geometry | Feature | null | undefined): number[][][] {
  if (!geometry) return [];
  const geom = (geometry as Feature).geometry ? (geometry as Feature).geometry : (geometry as Geometry);
  if (!geom) return [];

  if (geom.type === 'Polygon') {
    return (geom as Polygon).coordinates as number[][][];
  }
  if (geom.type === 'MultiPolygon') {
    const rings: number[][][] = [];
    (geom as MultiPolygon).coordinates.forEach((poly) => {
      poly.forEach((ring) => rings.push(ring as number[][]));
    });
    return rings;
  }
  return [];
}

function bboxToRing(box: BBox): number[][] {
  return [
    [box.minX, box.minY],
    [box.maxX, box.minY],
    [box.maxX, box.maxY],
    [box.minX, box.maxY],
    [box.minX, box.minY],
  ];
}

function project(point: [number, number], frame: BBox, size: { width: number; height: number }): PixelPoint {
  const [lon, lat] = point;
  const xNorm = (lon - frame.minX) / (frame.maxX - frame.minX || 1);
  const yNorm = (lat - frame.minY) / (frame.maxY - frame.minY || 1);
  return {
    x: xNorm * size.width,
    y: size.height - yNorm * size.height,
  };
}

function resolveAlpha(style?: DrawingInfo): number {
  if (!style || style.transparency === undefined) return 1;
  const t = style.transparency;
  if (t > 1) {
    return Math.max(0, Math.min(1, 1 - t / 100));
  }
  return Math.max(0, Math.min(1, 1 - t));
}

function drawRings(
  ctx: any,
  rings: number[][][],
  frame: BBox,
  size: { width: number; height: number },
  style: DrawingInfo,
) {
  if (!rings.length) return;
  const alpha = resolveAlpha(style);

  for (const ring of rings) {
    ctx.beginPath();
    ring.forEach((coord, idx) => {
      const { x, y } = project(coord as [number, number], frame, size);
      if (idx === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.closePath();

    if (style.fill?.color) {
      ctx.fillStyle = style.fill.color;
      ctx.globalAlpha = alpha;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (style.outline?.color) {
      ctx.strokeStyle = style.outline.color;
      ctx.lineWidth = style.outline.width ?? 1;
      ctx.stroke();
    }
  }
}

function formatDMS(value: number, isLat: boolean): string {
  const dir = isLat ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  const abs = Math.abs(value);
  const degrees = Math.floor(abs);
  const minutesFloat = (abs - degrees) * 60;
  const minutes = Math.floor(minutesFloat);
  const seconds = (minutesFloat - minutes) * 60;
  return `${degrees}°${minutes}'${seconds.toFixed(2)}" ${dir}`;
}

function formatCoordinates(centroid: { x: number; y: number } | undefined, fallback: BBox): string {
  const lon = centroid?.x ?? (fallback.minX + fallback.maxX) / 2;
  const lat = centroid?.y ?? (fallback.minY + fallback.maxY) / 2;
  return `${formatDMS(lat, true)}, ${formatDMS(lon, false)}`;
}

async function encodeImageToBuffer(img: any): Promise<Buffer> {
  const stream = new PassThrough();
  const chunks: Buffer[] = [];
  stream.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
  const encodePromise = PImage.encodePNGToStream(img, stream);
  await encodePromise;
  return Buffer.concat(chunks);
}

function calculateArea(geom: Geometry | Feature | null | undefined): number {
  try {
    if (!geom) return 0;
    const g = (geom as Feature).geometry ? (geom as Feature).geometry : (geom as Geometry);
    if (g && (g.type === 'Polygon' || g.type === 'MultiPolygon')) {
      return area({ type: 'Feature', properties: {}, geometry: g } as Feature<Polygon | MultiPolygon>);
    }
  } catch (err) {
    // ignore area failures, fallback to zero
  }
  return 0;
}

function computeFrame(
  candidate: FeatureCache,
  aoi: AOIResolved,
  paddingRatio: number,
): { frame: BBox; candidateArea: number } {
  const candidateGeom = candidate.feature?.geometry ?? null;
  const candidateBBox = candidate.feature?.bbox;
  const areaCandidate = calculateArea(candidateGeom);
  const ratio = aoi.area > 0 ? areaCandidate / aoi.area : 1;
  const useCandidateFrame = ratio < 0.3;

  let baseBox: BBox | null = null;
  if (useCandidateFrame && candidateBBox) {
    baseBox = candidateBBox;
  } else if (useCandidateFrame && candidateGeom) {
    const [minX, minY, maxX, maxY] = bbox({ type: 'Feature', properties: {}, geometry: candidateGeom } as any);
    baseBox = { minX, minY, maxX, maxY };
  } else {
    baseBox = aoi.bbox;
  }

  return { frame: padBBox(baseBox, paddingRatio), candidateArea: areaCandidate };
}

function formatAttributes(attrs?: Record<string, unknown>): string {
  if (!attrs || Object.keys(attrs).length === 0) {
    return '`n/a`';
  }
  const lines = Object.entries(attrs)
    .slice(0, 8)
    .map(([key, value]) => `\`${key}: ${String(value)}\``);
  return lines.join('\n');
}

function buildStatsBlock(totalMs: number, drawMs: number, retryCount = 0): string {
  const stats = [
    `Total Processing: ${Math.round(totalMs)}ms`,
    `Draw Time: ${Math.round(drawMs)}ms`,
    `Retry Count: ${retryCount}`,
  ].join('  ');
  return `> ${stats}`;
}

function buildFeatureStats(candidate: FeatureCache): string {
  const rings = candidate.feature?.rings ?? 0;
  const vertices = candidate.feature?.vertices ?? 0;
  const compute = candidate.computeTime ?? 0;
  return `> Rings: ${rings}  Vertices: ${vertices}  H3 Compute Time: ${Math.round(compute)}ms`;
}

function collectCandidateRings(candidate: FeatureCache): number[][][] {
  const rings: number[][][] = [];
  rings.push(...geometryToRings(candidate.feature?.geometry));

  if (candidate.H3IndicesBBOX?.length && candidate.feature?.bbox) {
    rings.push(bboxToRing(candidate.feature.bbox));
  }

  return rings;
}

function resolveLayerStyle(layer: LayerResolved | undefined, fallback: DrawingInfo): DrawingInfo {
  if (!layer?.drawingInfo) return fallback;
  return { ...fallback, ...layer.drawingInfo };
}

async function renderCandidateImage(options: {
  candidate: FeatureCache;
  otherCandidates: FeatureCache[];
  aoi: AOIResolved;
  layer: LayerResolved | undefined;
  provider: TileProvider;
  cfg: ImageConfigResolved;
  layerID: string;
  position: number;
  total: number;
}) {
  const { candidate, otherCandidates, aoi, layer, provider, cfg, layerID, position, total } = options;
  const log = getLogger('image-renderer', { aoiID: aoi.id, layerID, candidate: position });
  const sessionID = createSessionID();

  const started = performance.now();
  const { frame } = computeFrame(candidate, aoi, cfg.paddingRatio);

  const img = PImage.make(cfg.width, cfg.height);
  const ctx = img.getContext('2d');
  ctx.fillStyle = cfg.backgroundColor;
  ctx.fillRect(0, 0, cfg.width, cfg.height);

  await provider.renderBase(ctx, frame, { width: cfg.width, height: cfg.height });

  const drawStart = performance.now();
  const aoiRings = geometryToRings(aoi.geometry);
  drawRings(ctx, aoiRings, frame, { width: cfg.width, height: cfg.height }, cfg.aoiStyle);

  const layerStyle = resolveLayerStyle(layer, cfg.nonCandidateStyle);
  for (const other of otherCandidates) {
    const rings = collectCandidateRings(other);
    drawRings(ctx, rings, frame, { width: cfg.width, height: cfg.height }, layerStyle);
  }

  const candidateRings = collectCandidateRings(candidate);
  drawRings(ctx, candidateRings, frame, { width: cfg.width, height: cfg.height }, cfg.candidateStyle);
  const drawDuration = performance.now() - drawStart;

  const buffer = await encodeImageToBuffer(img);
  const totalMs = performance.now() - started;

  const coords = formatCoordinates(candidate.feature?.centroid, frame);

  const embedFields = [
    { name: 'Session ID', value: `\`${sessionID}\``, inline: true },
    { name: 'Coordinates', value: `\`${coords}\``, inline: true },
    { name: 'Affected AOI', value: `\`${aoi.name}\``, inline: true },
    { name: 'Feature Attributes', value: formatAttributes(candidate.feature?.attributes) },
    { name: 'Statistics', value: buildStatsBlock(totalMs, drawDuration) },
    { name: 'Feature Stats', value: buildFeatureStats(candidate) },
  ];

  const filename = `candidate-${position}.png`;
  await getDiscordImageService().sendImageEmbed({
    title: `${aoi.name} — Feature Added`,
    description: `Layer ${layerID} • Candidate ${position}/${total}`,
    fields: embedFields,
    image: { filename, data: buffer, contentType: 'image/png' },
  });

  log.info('Rendered candidate image sent', 'render-image-complete', {
    candidate: position,
    of: total,
    totalMs: Math.round(totalMs),
    drawMs: Math.round(drawDuration),
    sessionID,
  } as any);
}

export async function renderImage(input: RenderImageInput): Promise<void> {
  const log = getLogger('image-renderer', { aoiID: input.aoiID, layerID: input.layerID });
  const appConfig = getAppConfig();
  const aoi = appConfig.aois.find((a) => a.id === input.aoiID);
  const layer = appConfig.layerState.find((l) => l.id === input.layerID);

  if (!aoi) {
    log.warn('AOI not found for render request', 'render-aoi-missing', { aoiID: input.aoiID } as any);
    return;
  }

  if (!input.candidates || input.candidates.length === 0) {
    log.info('No candidates provided for rendering', 'render-no-candidates');
    return;
  }

  const cfg = resolveImageConfig(appConfig.system.rendering?.image);
  const provider = getTileProvider(appConfig.system.rendering?.tileProvider);

  const tasks = input.candidates.map((candidate, idx) =>
    renderCandidateImage({
      candidate,
      otherCandidates: input.candidates.filter((_, i) => i !== idx),
      aoi,
      layer,
      provider,
      cfg,
      layerID: input.layerID,
      position: idx + 1,
      total: input.candidates.length,
    }),
  );

  const results = await Promise.allSettled(tasks);
  results.forEach((res, idx) => {
    if (res.status === 'rejected') {
      log.error('Render task failed', 'render-image-error', { index: idx, error: res.reason } as any);
    }
  });
}
