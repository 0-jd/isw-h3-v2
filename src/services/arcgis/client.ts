import { performance } from 'node:perf_hooks';
import { getLogger } from '../../logger';
import type { LayerResolved } from '../../types/domain';
import {
  validateLayerMetadata,
  validateQueryResponse,
  type ArcgisField,
  type ArcgisLayerMetadata,
  type ArcgisQueryResponse,
} from './schemas';

function buildMetadataUrl(layerUrl: string): string {
  const url = new URL(layerUrl);
  url.searchParams.set('f', 'json');
  return url.toString();
}

function buildQueryBody(primaryKey: string, preStringifiedUnionGeom: string, spatialReference: number): string {
  const params = new URLSearchParams();
  params.set('where', '1=1');
  params.set('outFields', primaryKey);
  params.set('inSR', String(spatialReference));
  params.set('outSR', String(spatialReference));
  params.set('returnGeometry', 'true');
  params.set('returnCentroid', 'true');
  params.set('f', 'json');
  params.set('spatialRel', 'esriSpatialRelIntersects');
  params.set('geometryType', 'esriGeometryPolygon');
  params.set('geometry', preStringifiedUnionGeom);
  return params.toString();
}

export function resolvePrimaryKey(fields: ArcgisField[]): string {
  const global = fields.find((f) => f.type === 'esriFieldTypeGlobalID');
  if (global) return global.name;
  const oid = fields.find((f) => f.type === 'esriFieldTypeOID');
  if (oid) return oid.name;
  return '*';
}

export async function fetchLayerMetadata(layer: LayerResolved): Promise<ArcgisLayerMetadata> {
  const log = getLogger('arcgis-client', { layerId: layer.id, url: layer.url });
  const url = buildMetadataUrl(layer.url);
  const started = performance.now();

  try {
    const res = await fetch(url);
    const durationMs = Math.round(performance.now() - started);
    if (!res.ok) {
      log.error('Layer metadata request failed', 'arcgis-metadata-http', {
        status: res.status,
        durationMs,
      } as any);
      throw new Error(`Layer metadata request failed (${res.status})`);
    }

    const json = await res.json();
    const parsed = validateLayerMetadata(json);

    log.info('Layer metadata fetched', 'arcgis-metadata-success', {
      durationMs,
      editTimestamp: parsed.editingInfo.lastEditDate,
      fieldCount: parsed.fields.length,
    } as any);

    return parsed;
  } catch (error) {
    const durationMs = Math.round(performance.now() - started);
    log.error('Failed to fetch layer metadata', 'arcgis-metadata-error', {
      durationMs,
      error,
    } as any);
    throw error;
  }
}

export async function queryLayerFeatures(
  layer: LayerResolved,
  primaryKey: string,
  preStringifiedUnionGeom: string | null,
  spatialReference: number,
): Promise<ArcgisQueryResponse> {
  if (!preStringifiedUnionGeom) {
    throw new Error('preStringifiedUnionGeom is required for queryLayerFeatures');
  }

  const log = getLogger('arcgis-client', { layerId: layer.id, url: layer.queryUrl });
  const body = buildQueryBody(primaryKey, preStringifiedUnionGeom, spatialReference);
  const started = performance.now();

  try {
    const res = await fetch(layer.queryUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    const durationMs = Math.round(performance.now() - started);
    if (!res.ok) {
      log.error('Layer query failed', 'arcgis-query-http', { status: res.status, durationMs } as any);
      throw new Error(`Layer query failed (${res.status})`);
    }

    const json = await res.json();
    if (!json || typeof json !== 'object' || !(json as any).spatialReference) {
      log.error('Invalid query response: missing spatialReference', 'arcgis-query-invalid', {
        durationMs,
      } as any);
      throw new Error('Invalid query response: missing spatialReference');
    }

    const parsed = validateQueryResponse(json);

    log.info('Layer query succeeded', 'arcgis-query-success', {
      durationMs,
      featureCount: parsed.features.length,
    } as any);

    return parsed;
  } catch (error) {
    const durationMs = Math.round(performance.now() - started);
    log.error('Query request failed', 'arcgis-query-error', { durationMs, error } as any);
    throw error;
  }
}
