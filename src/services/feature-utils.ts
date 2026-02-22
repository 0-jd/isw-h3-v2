import { performance } from 'node:perf_hooks';
import type { Geometry } from 'geojson';
import type { ArcgisQueryFeature } from './arcgis/schemas';
import type { BBox } from '../types/domain';

export function computeBBoxFromGeometry(geometry: ArcgisQueryFeature['geometry']): BBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const ring of geometry.rings) {
    for (const [x, y] of ring) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  }

  return { minX, minY, maxX, maxY };
}

function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function stableAttributesString(attrs: Record<string, unknown>): string {
  return Object.keys(attrs)
    .sort()
    .map((key) => `${key}:${String(attrs[key])}`)
    .join('|');
}

function serializeRings(rings: number[][][]): string {
  const parts: string[] = [];
  for (const ring of rings) {
    for (const [x, y] of ring) {
      parts.push(`${x};${y}`);
    }
    parts.push('#');
  }
  return parts.join('|');
}

export function makeSignature(feature: ArcgisQueryFeature, primaryKey: string): string | null {
  if (!feature?.attributes || !feature.geometry?.rings?.length) return null;

  const attrSource = primaryKey === '*' ? stableAttributesString(feature.attributes) : feature.attributes[primaryKey];
  if (attrSource === undefined || attrSource === null || attrSource === '') return null;

  const bbox = feature.envelope
    ? { minX: feature.envelope.xmin, minY: feature.envelope.ymin, maxX: feature.envelope.xmax, maxY: feature.envelope.ymax }
    : computeBBoxFromGeometry(feature.geometry);

  const raw = `${attrSource}|${bbox.minX},${bbox.minY},${bbox.maxX},${bbox.maxY}|${serializeRings(feature.geometry.rings)}`;
  const hash = fnv1a32(raw).toString(16);
  return `${primaryKey}:${String(attrSource)}:${hash}`;
}

export function timeExecutionMs<T>(fn: () => T): { value: T; durationMs: number } {
  const start = performance.now();
  const value = fn();
  const durationMs = performance.now() - start;
  return { value, durationMs };
}

export function arcgisGeometryToGeoJSON(geometry: ArcgisQueryFeature['geometry']): Geometry {
  return {
    type: 'Polygon',
    coordinates: geometry.rings,
  } as Geometry;
}

export function h3ToUint32(index: string): number {
  try {
    const num = BigInt(`0x${index}`) & BigInt(0xffffffff);
    return Number(num);
  } catch (err) {
    return fnv1a32(index);
  }
}

export function toUint32Array(indices: string[]): Uint32Array {
  return new Uint32Array(indices.map((i) => h3ToUint32(i)));
}
