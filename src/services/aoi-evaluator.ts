import { performance } from 'node:perf_hooks';
import { createSessionID, getLogger } from '../logger';
import { getAppConfig } from './state';
import { getLayerCache } from './feature-cache';
import { buildFeatureIndex, searchFeatureIndex } from './spatial-index';
import { getDiscordInfoService, type DiscordEmbedPayload } from './discord-info';
import { getBetExecutionService } from './bet-service';
import type { AOIResolved, FeatureCache, LayerGroupMap } from '../types/domain';

export interface EvaluateAOIInput {
  aoiID: string;
  layerID: string;
}

const CONFIRMATION_TIMEOUT_MS = 30_000;

interface CoverageMetrics {
  coverageRatio: number;
  intersectingHexCount: number;
  totalAOIHexCount: number;
  coverageAreaSqm: number;
  remainingAreaSqm: number;
  triggerAreaSqm: number;
}

interface TimingMetrics {
  startTimestamp: number;
  reportTimestamp: number;
  webhookTimestamp: number;
  totalMs: number;
  coverageMs: number;
  changeDelayMs: number;
}

function resolveLayerScope(
  aoi: AOIResolved,
  providedLayerId: string,
  layerGroups: LayerGroupMap,
): { layerIds: string[] | null; mode: 'group' | 'direct'; reason?: string } {
  const directSet = new Set(aoi.triggerLayers ?? []);
  const groupIds = aoi.triggerLayerGroups ?? [];
  const groupMembers = new Set<string>();
  groupIds.forEach((grp) => {
    (layerGroups[grp] ?? []).forEach((id) => groupMembers.add(id));
  });

  const directMatch = directSet.has(providedLayerId);
  const groupMatch = groupMembers.has(providedLayerId);

  // If AOI is group-based and provided layer is not a member, exit early.
  if (groupIds.length > 0 && !groupMatch && !directMatch) {
    return { layerIds: null, mode: 'group', reason: 'layer-not-in-group' };
  }

  // If AOI explicitly lists trigger layers and provided layer is absent (and no group use), exit.
  if (groupIds.length === 0 && directSet.size > 0 && !directMatch) {
    return { layerIds: null, mode: 'direct', reason: 'layer-not-in-trigger-list' };
  }

  const ids = new Set<string>();

  if (groupMatch) {
    groupMembers.forEach((id) => ids.add(id));
  }

  if (directMatch || (groupIds.length === 0 && directSet.size === 0)) {
    ids.add(providedLayerId);
  }

  if (ids.size === 0) {
    ids.add(providedLayerId);
  }

  return { layerIds: Array.from(ids), mode: groupMatch ? 'group' : 'direct' };
}

function collectActiveEntries(layerIds: string[]): FeatureCache[] {
  const entries: FeatureCache[] = [];
  for (const id of layerIds) {
    const cache = getLayerCache(id);
    for (const entry of cache.values()) {
      if (entry.status === 'active') {
        entries.push(entry);
      }
    }
  }
  return entries;
}

function computeCoverageMetrics(aoi: AOIResolved, candidates: FeatureCache[]): CoverageMetrics {
  const aoiSet = new Set<number>(aoi.H3IndicesAOI ?? []);
  const intersection = new Set<number>();

  for (const candidate of candidates) {
    for (const idx of candidate.H3IndicesAOI) {
      if (aoiSet.has(idx)) {
        intersection.add(idx);
      }
    }
  }

  const totalAOIHexCount = aoiSet.size;
  const intersectingHexCount = intersection.size;
  const coverageRatio = totalAOIHexCount === 0 ? 0 : intersectingHexCount / totalAOIHexCount;
  const coverageAreaSqm = coverageRatio * aoi.area;
  const triggerAreaSqm = coverageAreaSqm;
  const remainingAreaSqm = Math.max(0, aoi.captureThreshold * aoi.area - coverageAreaSqm);

  return {
    coverageRatio,
    intersectingHexCount,
    totalAOIHexCount,
    coverageAreaSqm,
    remainingAreaSqm,
    triggerAreaSqm,
  };
}

function buildEmbedPayload(options: {
  aoi: AOIResolved;
  layerID: string;
  sessionID: string;
  coverage: CoverageMetrics;
  timing: TimingMetrics;
  triggerMet: boolean;
  editTimestamp: number;
}): DiscordEmbedPayload {
  const { aoi, layerID, sessionID, coverage, timing, triggerMet, editTimestamp } = options;
  const coveragePercent = (coverage.coverageRatio * 100).toFixed(2);
  const thresholdPercent = (aoi.captureThreshold * 100).toFixed(1);

  const fields = [
    { name: 'Trigger Condition Met', value: triggerMet ? 'YES' : 'NO', inline: true },
    {
      name: 'Coverage',
      value: `${coveragePercent}% (${coverage.intersectingHexCount}/${coverage.totalAOIHexCount} hexes)`,
      inline: true,
    },
    {
      name: 'Area Metrics',
      value: [
        `Covered: ${coverage.coverageAreaSqm.toFixed(0)} m²`,
        `Remaining to threshold: ${coverage.remainingAreaSqm.toFixed(0)} m²`,
        `Triggering features: ${coverage.triggerAreaSqm.toFixed(0)} m²`,
      ].join('\n'),
    },
    {
      name: 'Timing',
      value: [
        `Execution: ${Math.round(timing.totalMs)} ms`,
        `Coverage compute: ${Math.round(timing.coverageMs)} ms`,
        `Change detection delay: ${Math.round(timing.changeDelayMs)} ms`,
      ].join('\n'),
    },
    {
      name: 'Timestamps',
      value: [
        `Edit: ${new Date(editTimestamp).toISOString()}`,
        `Start: ${new Date(timing.startTimestamp).toISOString()}`,
        `Report: ${new Date(timing.reportTimestamp).toISOString()}`,
        `Webhook: ${new Date(timing.webhookTimestamp).toISOString()}`,
      ].join('\n'),
    },
    {
      name: 'Threshold',
      value: `${thresholdPercent}%`,
      inline: true,
    },
  ];

  if (triggerMet) {
    fields.push({
      name: 'Action',
      value: '**Place Bet?** (YES/NO within 30s)',
    });
  }

  return {
    title: `AOI Evaluation • ${aoi.name}`,
    description: `Layer: ${layerID} • Session: ${sessionID}`,
    fields,
    footer: `AOI ${aoi.id} • Markets: ${aoi.markets.join(', ')}`,
    timestamp: new Date(timing.reportTimestamp).toISOString(),
  };
}

export async function evaluateAOI(input: EvaluateAOIInput): Promise<void> {
  const sessionID = createSessionID();
  const log = getLogger('aoi-evaluator', { aoiID: input.aoiID, layerID: input.layerID, sessionID });

  const started = performance.now();
  const startTimestamp = Date.now();

  const appConfig = getAppConfig();
  const aoi = appConfig.aois.find((a) => a.id === input.aoiID);
  const layer = appConfig.layerState.find((l) => l.id === input.layerID);

  if (!aoi || !layer) {
    log.warn('AOI or layer missing; aborting evaluation', 'aoi-eval-missing', { hasAOI: Boolean(aoi), hasLayer: Boolean(layer) } as any);
    return;
  }

  const scope = resolveLayerScope(aoi, input.layerID, appConfig.layerGroups);
  if (!scope.layerIds) {
    log.info('Layer not applicable for AOI group; skipping evaluation', 'aoi-eval-skip', {
      reason: scope.reason,
      aoiID: aoi.id,
      layerID: input.layerID,
    } as any);
    return;
  }

  const activeEntries = collectActiveEntries(scope.layerIds);
  const index = buildFeatureIndex(activeEntries);
  const candidates = searchFeatureIndex(index, aoi.bbox);

  if (candidates.length === 0) {
    log.info('No candidates intersect AOI; stopping', 'aoi-no-candidates', {
      layerScope: scope.mode,
      candidatePool: activeEntries.length,
    } as any);
    return;
  }

  const coverageStart = performance.now();
  const coverage = computeCoverageMetrics(aoi, candidates);
  const coverageMs = performance.now() - coverageStart;

  const triggerMet = coverage.coverageRatio >= aoi.captureThreshold;
  const editTimestamp = Math.max(...candidates.map((c) => c.updatedAt));

  const reportTimestamp = Date.now();
  const timing: TimingMetrics = {
    startTimestamp,
    reportTimestamp,
    webhookTimestamp: reportTimestamp,
    totalMs: performance.now() - started,
    coverageMs,
    changeDelayMs: Math.max(0, startTimestamp - editTimestamp),
  };

  const embed = buildEmbedPayload({
    aoi,
    layerID: input.layerID,
    sessionID,
    coverage,
    timing,
    triggerMet,
    editTimestamp,
  });

  const infoService = getDiscordInfoService();
  const handle = await infoService.sendInfoEmbed(embed, {
    includeConfirmationButtons: triggerMet,
  });

  // Update webhook timestamp to the send time for logging purposes.
  timing.webhookTimestamp = handle.sentAt;

  log.info('AOI evaluation reported', 'aoi-eval-reported', {
    triggerMet,
    candidates: candidates.length,
    coverageRatio: coverage.coverageRatio,
    intersectingHexCount: coverage.intersectingHexCount,
    totalHexCount: coverage.totalAOIHexCount,
    sessionID,
  } as any);

  if (!triggerMet) return;

  let confirmation;
  try {
    confirmation = await infoService.awaitConfirmation(handle, CONFIRMATION_TIMEOUT_MS);
  } catch (err) {
    log.error('Confirmation wait failed', 'aoi-confirmation-error', { error: err } as any);
    return;
  }

  const betService = getBetExecutionService();

  if (confirmation.status === 'yes') {
    await betService.execute({
      aoiID: aoi.id,
      layerID: input.layerID,
      markets: aoi.markets,
      sessionID,
      context: {
        coverageRatio: coverage.coverageRatio,
        coverageAreaSqm: coverage.coverageAreaSqm,
        confirmation,
      },
    });
    await infoService.sendFollowup(handle, 'Bet placement confirmed via YES.');
    log.info('Bet execution dispatched after YES', 'aoi-bet-yes', { sessionID } as any);
    return;
  }

  if (confirmation.status === 'no') {
    await infoService.sendFollowup(handle, 'Bet was not placed (user selected NO).');
    log.info('Bet cancelled by user', 'aoi-bet-no', { sessionID } as any);
    return;
  }

  await infoService.sendFollowup(
    handle,
    'Bet was not placed. Confirmation was not received within the required time window.',
  );
  log.info('Bet cancelled due to timeout', 'aoi-bet-timeout', { sessionID } as any);
}
