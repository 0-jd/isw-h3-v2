import { describe, it, expect } from 'vitest';
import { loadAppConfig } from '../src/config/loaders';
import { buildPrecomputedState } from '../src/services/precompute';

describe('precompute', () => {
  it('builds union geometry and H3 sets', async () => {
    const cfg = await loadAppConfig();
    const pre = buildPrecomputedState(cfg.aois, cfg.system.h3Resolution);

    expect(pre.unionGeom).not.toBeNull();
    expect(pre.preStringifiedUnionGeom).toBeTypeOf('string');
    expect(pre.H3GlobalHexAOI.size).toBeGreaterThan(0);
    expect(pre.H3GlobalHexBBOX.size).toBeGreaterThan(0);
  });
});
