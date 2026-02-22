import { performance } from 'node:perf_hooks';
import { computeUnionGeometry, bboxToPolygon } from '../config/loaders';
import type { AOIResolved, PrecomputedState } from '../types/domain';
import { getLogger } from '../logger';
import { geometryToH3 } from './h3-utils';

function toFrozenSet<T>(values: Iterable<T>): ReadonlySet<T> {
  const base = new Set(values);
  return {
    has: base.has.bind(base),
    get size() {
      return base.size;
    },
    forEach: base.forEach.bind(base),
    entries: base.entries.bind(base),
    keys: base.keys.bind(base),
    values: base.values.bind(base),
    [Symbol.iterator]: base[Symbol.iterator].bind(base),
  } as ReadonlySet<T>;
}

export function buildPrecomputedState(aois: AOIResolved[], resolution: number): PrecomputedState {
  const start = performance.now();
  const log = getLogger('precompute');

  const unionGeom = computeUnionGeometry(aois);
  const preStringifiedUnionGeom = unionGeom ? JSON.stringify(unionGeom.geometry) : null;

  const H3GlobalHexAOI = new Set<string>();
  const H3GlobalHexBBOX = new Set<string>();

  for (const aoi of aois) {
    const geom = aoi.geometry.geometry;
    const bboxGeom = bboxToPolygon(aoi.bbox);

    geometryToH3(geom, resolution).forEach((h) => H3GlobalHexAOI.add(h));
    geometryToH3(bboxGeom, resolution).forEach((h) => H3GlobalHexBBOX.add(h));
  }

  const duration = performance.now() - start;
  log.info('Precompute complete', 'precompute-done', {
    union: Boolean(unionGeom),
    aoiHexCount: H3GlobalHexAOI.size,
    bboxHexCount: H3GlobalHexBBOX.size,
    durationMs: Math.round(duration),
  } as any);

  return {
    unionGeom,
    preStringifiedUnionGeom,
    H3GlobalHexAOI: toFrozenSet(H3GlobalHexAOI),
    H3GlobalHexBBOX: toFrozenSet(H3GlobalHexBBOX),
  };
}
