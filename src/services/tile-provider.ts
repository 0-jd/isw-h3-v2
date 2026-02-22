import { PassThrough } from 'stream';
import PImage from 'pureimage';
import { getLogger } from '../logger';
import type { BBox, TileProviderConfig } from '../types/domain';

export interface TileProvider {
  name: string;
  renderBase(
    ctx: any,
    frame: BBox,
    size: { width: number; height: number },
  ): Promise<void>;
}

const DEFAULT_GRID_COLOR = '#f3f6fb';
const DEFAULT_GRID_LINE = '#d6deeb';
const DEFAULT_GENERIC_ZOOM = 12;

async function fetchPng(url: string, userAgent?: string): Promise<any | null> {
  const res = await fetch(url, {
    headers: userAgent ? { 'User-Agent': userAgent } : undefined,
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const arrayBuf = await res.arrayBuffer();
  const stream = new PassThrough();
  stream.end(Buffer.from(arrayBuf));
  return PImage.decodePNGFromStream(stream as any);
}

function drawGridBackground(
  ctx: any,
  size: { width: number; height: number },
  backgroundColor: string = DEFAULT_GRID_COLOR,
  strokeColor: string = DEFAULT_GRID_LINE,
) {
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, size.width, size.height);

  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1;
  const spacing = Math.max(24, Math.floor(Math.min(size.width, size.height) / 16));

  for (let x = 0; x < size.width; x += spacing) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size.height);
    ctx.stroke();
  }

  for (let y = 0; y < size.height; y += spacing) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size.width, y);
    ctx.stroke();
  }
}

class GenericTileProvider implements TileProvider {
  public readonly name = 'generic';
  private readonly background: string | undefined;
  private readonly urlTemplate?: string;
  private readonly userAgent?: string;
  constructor(private readonly config?: TileProviderConfig) {
    this.background = config?.style;
    this.urlTemplate = config?.urlTemplate;
    this.userAgent = config?.userAgent;
  }

  private lonLatToTile(lon: number, lat: number, zoom: number): { x: number; y: number } {
    const latRad = (lat * Math.PI) / 180;
    const n = 2 ** zoom;
    const x = Math.floor(((lon + 180) / 360) * n);
    const y = Math.floor(
      ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
    );
    return { x, y };
  }

  private buildUrl(frame: BBox, zoom: number): string | null {
    if (!this.urlTemplate) return null;
    const centerLon = (frame.minX + frame.maxX) / 2;
    const centerLat = (frame.minY + frame.maxY) / 2;
    const { x, y } = this.lonLatToTile(centerLon, centerLat, zoom);
    return this.urlTemplate
      .replace('{z}', String(zoom))
      .replace('{x}', String(x))
      .replace('{y}', String(y));
  }

  async renderBase(ctx: any, _frame: BBox, size: { width: number; height: number }): Promise<void> {
    const log = getLogger('tile-provider', { provider: this.name });
    const url = this.buildUrl(_frame, DEFAULT_GENERIC_ZOOM);

    if (url) {
      try {
        const img = await fetchPng(url, this.userAgent);
        if (img) {
          ctx.drawImage(img, 0, 0, size.width, size.height);
          return;
        }
      } catch (err) {
        log.warn('Generic tile fetch failed; using grid background', 'generic-tile-fallback', {
          error: err,
        } as any);
      }
    }

    drawGridBackground(ctx, size, this.background ?? DEFAULT_GRID_COLOR);
  }
}

class MapTilerProvider implements TileProvider {
  public readonly name = 'maptiler';
  private readonly apiKey?: string;
  private readonly style: string;
  private readonly userAgent?: string;

  constructor(config?: TileProviderConfig) {
    this.apiKey = config?.apiKey;
    this.style = config?.style ?? 'basic';
    this.userAgent = config?.userAgent;
  }

  private buildUrl(frame: BBox, size: { width: number; height: number }): string | null {
    if (!this.apiKey) return null;
    const { minX, minY, maxX, maxY } = frame;
    const width = Math.round(size.width);
    const height = Math.round(size.height);
    return `https://api.maptiler.com/maps/${this.style}/static/extent=${minX},${minY},${maxX},${maxY}/${width}x${height}.png?key=${this.apiKey}`;
  }

  async renderBase(ctx: any, frame: BBox, size: { width: number; height: number }): Promise<void> {
    const log = getLogger('tile-provider', { provider: this.name });
    const url = this.buildUrl(frame, size);
    if (!url) {
      drawGridBackground(ctx, size);
      return;
    }

    try {
      const img = await fetchPng(url, this.userAgent);
      ctx.drawImage(img, 0, 0, size.width, size.height);
    } catch (err) {
      log.warn('MapTiler fetch failed; falling back to grid background', 'maptiler-fallback', {
        error: err,
      } as any);
      drawGridBackground(ctx, size);
    }
  }
}

export function getTileProvider(config?: TileProviderConfig): TileProvider {
  if (config?.type === 'maptiler') {
    return new MapTilerProvider(config);
  }
  return new GenericTileProvider(config);
}
