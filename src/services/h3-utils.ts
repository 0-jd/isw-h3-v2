import { polygonToCells } from 'h3-js';
import type { MultiPolygon, Polygon } from 'geojson';
import { toUint32Array } from './feature-utils';

/**
 * Convert a GeoJSON Polygon or MultiPolygon into H3 indices.
 */
export function geometryToH3(geom: Polygon | MultiPolygon, resolution: number): string[] {
  if (geom.type === 'Polygon') {
    return polygonToCells(geom.coordinates, resolution, true);
  }

  const indices: string[] = [];
  for (const polygon of geom.coordinates) {
    indices.push(...polygonToCells(polygon, resolution, true));
  }
  return indices;
}

/**
 * Generate a de-duplicated Uint32Array of H3 indices for a geometry.
 */
export function geometryToUniqueUint32(geom: Polygon | MultiPolygon, resolution: number): Uint32Array {
  const unique = new Set(geometryToH3(geom, resolution));
  return toUint32Array([...unique]);
}
