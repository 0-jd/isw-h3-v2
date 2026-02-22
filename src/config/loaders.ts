import { readFile } from 'fs/promises';
import path from 'path';
import { z, type ZodSchema } from 'zod';
import bbox from '@turf/bbox';
import area from '@turf/area';
import { polygon as turfPolygon } from '@turf/helpers';
import union from '@turf/union';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import {
  type AOIConfigFile,
  type AOIResolved,
  type AppConfig,
  type BBox,
  type LayerGroupMap,
  type LayerResolved,
  type LayersConfigFile,
  type MarketsConfig,
  type SystemConfig,
} from '../types/domain';
import { loadEnvConfig, type EnvConfig } from './env';
import { getLogger } from '../logger';
import { geometryToUniqueUint32 } from '../services/h3-utils';

const drawingInfoSchema = z
  .object({
    fill: z
      .object({
        color: z.string().optional(),
        style: z.string().optional(),
      })
      .optional(),
    outline: z
      .object({
        color: z.string().optional(),
        width: z.number().optional(),
        style: z.string().optional(),
      })
      .optional(),
    transparency: z.number().optional(),
  })
  .partial();

const tileProviderSchema = z
  .object({
    type: z.enum(['maptiler', 'generic']).default('generic'),
    apiKey: z.string().optional(),
    urlTemplate: z.string().optional(),
    style: z.string().optional(),
    tileSize: z.number().int().positive().optional(),
    userAgent: z.string().optional(),
  })
  .partial();

const imageRenderSchema = z
  .object({
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    paddingRatio: z.number().min(0).max(0.5).optional(),
    candidateStyle: drawingInfoSchema.optional(),
    nonCandidateStyle: drawingInfoSchema.optional(),
    aoiStyle: drawingInfoSchema.optional(),
    backgroundColor: z.string().optional(),
  })
  .partial();

const renderingSchema = z
  .object({
    tileProvider: tileProviderSchema.optional(),
    image: imageRenderSchema.optional(),
    discord: z
      .object({
        botToken: z.string().optional(),
        infoChannelId: z.string().optional(),
        imageChannelId: z.string().optional(),
        alertChannelId: z.string().optional(),
        dryRun: z.boolean().optional(),
      })
      .optional(),
  })
  .optional();

const systemSchema = z.object({
  h3Resolution: z.number().int().positive(),
  spatialReference: z.number().int().positive(),
  logLevel: z.string(),
  configDir: z.string(),
  rendering: renderingSchema.optional(),
});

const layersSchema = z.object({
  reqDefaults: z.object({
    generalize: z.boolean(),
    maxAllowableOffset: z.number(),
    geometryPrecision: z.number(),
    returnZ: z.boolean(),
    returnM: z.boolean(),
  }),
  layers: z
    .array(
      z.object({
        url: z.string().regex(/\/FeatureServer\/\d+$/),
        id: z.string().min(1),
        payloads: z.record(z.string(), z.unknown()).optional(),
        drawingInfo: drawingInfoSchema.optional(),
      }),
    )
    .nonempty(),
  layersGrp: z.record(z.string(), z.array(z.string().min(1))).optional(),
});

const aoiConfigSchema = z.object({
  defaults: z
    .object({
      captureThreshold: z.number().min(0).max(1).optional(),
      drawingInfo: drawingInfoSchema.optional(),
    })
    .optional(),
  areas: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        markets: z.array(z.string().min(1)).nonempty(),
        geoFile: z.string().min(1),
        triggerLayers: z.array(z.string().min(1)).optional(),
        triggerLayerGroups: z.array(z.string().min(1)).optional(),
        captureThreshold: z.number().min(0).max(1).optional(),
        drawingInfo: drawingInfoSchema.optional(),
      }),
    )
    .nonempty(),
});

const marketsSchema = z.object({
  defaults: z.object({
    highestStake: z.number().optional(),
    maxBuyPricePerShare: z.number().optional(),
  }),
  markets: z.array(
    z.object({
      slug: z.string(),
      id: z.string(),
      active: z.boolean(),
      outcomes: z
        .record(
          z.string(),
          z.object({
            side: z.string().nullable(),
            share: z.string().nullable(),
            assetId: z.string().optional(),
            highestStake: z.number().optional(),
            maxBuyPricePerShare: z.number().optional(),
          }),
        )
        .optional(),
    }),
  ),
});

async function readJsonFile<T>(filePath: string, schema: ZodSchema<T>): Promise<T> {
  const log = getLogger('config-loader');
  try {
    const raw = await readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return schema.parse(parsed);
  } catch (err) {
    log.error('Failed to load config file', 'cfg-parse-error', { filePath, error: err } as any);
    throw err;
  }
}

function buildQueryUrl(url: string): string {
  return `${url}/query`;
}

function ensureUniqueIds<T extends { id: string }>(items: T[], label: string) {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) {
      throw new Error(`Duplicate ${label} id detected: ${item.id}`);
    }
    seen.add(item.id);
  }
}

function ensureUniqueNames<T extends { name: string }>(items: T[], label: string) {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.name)) {
      throw new Error(`Duplicate ${label} name detected: ${item.name}`);
    }
    seen.add(item.name);
  }
}

function validateAOIReferences(aoiFile: AOIConfigFile, layers: LayersConfigFile) {
  const layerIds = new Set(layers.layers.map((l) => l.id));
  const groupIds = new Set(Object.keys(layers.layersGrp ?? {}));

  for (const aoi of aoiFile.areas) {
    aoi.triggerLayers?.forEach((id) => {
      if (!layerIds.has(id)) {
        throw new Error(`AOI "${aoi.id}" references unknown layer id "${id}"`);
      }
    });
    aoi.triggerLayerGroups?.forEach((grp) => {
      if (!groupIds.has(grp)) {
        throw new Error(`AOI "${aoi.id}" references unknown layer group "${grp}"`);
      }
    });
  }
}

async function loadSystemConfig(configDir: string): Promise<SystemConfig> {
  const systemPath = path.join(process.cwd(), configDir, 'system.json');
  const systemConfig = await readJsonFile(systemPath, systemSchema);
  return systemConfig as SystemConfig;
}

function validateLayerGroups(layersConfig: LayersConfigFile) {
  const { layersGrp } = layersConfig;
  if (!layersGrp) return;
  const knownLayers = new Set(layersConfig.layers.map((l) => l.id));
  Object.entries(layersGrp as LayerGroupMap).forEach(([grp, members]) => {
    if (members.length === 0) {
      throw new Error(`Layer group "${grp}" must contain at least one layer id`);
    }
    members.forEach((id) => {
      if (!knownLayers.has(id)) {
        throw new Error(`Layer group "${grp}" references unknown layer id "${id}"`);
      }
    });
  });
}

async function loadLayers(configDir: string): Promise<LayersConfigFile> {
  const layersPath = path.join(process.cwd(), configDir, 'layers.json');
  const layersConfig = (await readJsonFile(layersPath, layersSchema)) as LayersConfigFile;
  ensureUniqueIds(layersConfig.layers, 'layer');
  validateLayerGroups(layersConfig);
  return layersConfig;
}

async function loadMarkets(configDir: string): Promise<MarketsConfig> {
  const marketsPath = path.join(process.cwd(), configDir, 'markets.json');
  return (await readJsonFile(marketsPath, marketsSchema)) as MarketsConfig;
}

async function loadAOIs(configDir: string): Promise<AOIConfigFile> {
  const aoiPath = path.join(process.cwd(), configDir, 'aoi.json');
  return (await readJsonFile(aoiPath, aoiConfigSchema)) as AOIConfigFile;
}

async function loadAOIGeometry(geoFile: string): Promise<Feature<Polygon | MultiPolygon>> {
  const geoPath = path.join(process.cwd(), 'geoJSON', geoFile);
  const raw = await readFile(geoPath, 'utf-8');
  const data = JSON.parse(raw) as Feature;
  if (data.type !== 'Feature') {
    throw new Error(`GeoJSON ${geoFile} must be a Feature`);
  }
  if (!data.geometry || (data.geometry.type !== 'Polygon' && data.geometry.type !== 'MultiPolygon')) {
    throw new Error(`GeoJSON ${geoFile} must be Polygon or MultiPolygon`);
  }
  return data as Feature<Polygon | MultiPolygon>;
}

function resolveAOIs(aoiFile: AOIConfigFile): AOIResolved[] {
  const defaults = aoiFile.defaults ?? {};
  const resolved: AOIResolved[] = [];
  for (const area of aoiFile.areas) {
    const drawingInfo = { ...(defaults.drawingInfo ?? {}), ...(area.drawingInfo ?? {}) };
    const captureThreshold = area.captureThreshold ?? defaults.captureThreshold ?? 0.8;
    const geometry = (area as any).geometry as Feature<Polygon | MultiPolygon>;
    if (!geometry) {
      throw new Error(`Geometry not loaded for AOI ${area.id}`);
    }
    const [minX, minY, maxX, maxY] = bbox(geometry);
    resolved.push({
      ...area,
      geometry,
      bbox: { minX, minY, maxX, maxY },
      area: areaArea(geometry),
      drawingInfo,
      captureThreshold,
      H3IndicesAOI: new Uint32Array(),
    });
  }
  ensureUniqueIds(resolved, 'AOI');
  ensureUniqueNames(resolved, 'AOI');
  return resolved;
}

function attachAoiH3Indices(aois: AOIResolved[], resolution: number): AOIResolved[] {
  return aois.map((aoi) => ({
    ...aoi,
    H3IndicesAOI: geometryToUniqueUint32(aoi.geometry.geometry, resolution),
  }));
}

function areaArea(geom: Feature<Polygon | MultiPolygon>): number {
  return area(geom);
}

function mapLayersToAOIs(layers: LayersConfigFile, aois: AOIResolved[]): LayerResolved[] {
  return layers.layers.map((layer) => {
    const aoiList = aois
      .filter((aoi) => {
        const inLayer = aoi.triggerLayers?.includes(layer.id);
        const inGroup = aoi.triggerLayerGroups?.some((grp) => layers.layersGrp?.[grp]?.includes(layer.id));
        return Boolean(inLayer || inGroup);
      })
      .map((aoi) => aoi.id);

    return {
      ...layer,
      queryUrl: buildQueryUrl(layer.url),
      aoiList,
      isBusy: false,
      lastEditDate: null,
    };
  });
}

export async function loadAppConfig(): Promise<AppConfig> {
  const env: EnvConfig = loadEnvConfig();
  const system = await loadSystemConfig(env.configDir ?? 'config');

  const renderingOverrides: SystemConfig['rendering'] = { ...(system.rendering ?? {}) };

  if (env.mapTilerKey) {
    renderingOverrides.tileProvider = {
      ...(renderingOverrides.tileProvider ?? { type: 'maptiler' }),
      type: 'maptiler',
      apiKey: env.mapTilerKey,
    };
  }

  if (env.tileUrlTemplate) {
    renderingOverrides.tileProvider = {
      ...(renderingOverrides.tileProvider ?? { type: 'generic' }),
      urlTemplate: env.tileUrlTemplate,
    };
    renderingOverrides.tileProvider.type = renderingOverrides.tileProvider.type ?? 'generic';
  }

  if (
    env.discordBotToken ||
    env.infoChannelId ||
    env.imageChannelId ||
    env.alertChannelId
  ) {
    renderingOverrides.discord = {
      ...(renderingOverrides.discord ?? {}),
      botToken: env.discordBotToken ?? renderingOverrides.discord?.botToken,
      infoChannelId: env.infoChannelId ?? renderingOverrides.discord?.infoChannelId,
      imageChannelId: env.imageChannelId ?? renderingOverrides.discord?.imageChannelId,
      alertChannelId: env.alertChannelId ?? renderingOverrides.discord?.alertChannelId,
      dryRun: renderingOverrides.discord?.dryRun,
    };
  }

  // env overrides file where provided
  const mergedSystem: SystemConfig = {
    ...system,
    logLevel: env.logLevel ?? system.logLevel,
    configDir: env.configDir ?? system.configDir,
    h3Resolution: env.h3Resolution ?? system.h3Resolution,
    spatialReference: env.spatialReference ?? system.spatialReference,
    rendering: Object.keys(renderingOverrides ?? {}).length ? renderingOverrides : system.rendering,
  };

  const log = getLogger('config-loader');
  log.info('Loading configuration files', 'cfg-start', { configDir: mergedSystem.configDir } as any);

  const [layers, markets, aoiFile] = await Promise.all([
    loadLayers(mergedSystem.configDir),
    loadMarkets(mergedSystem.configDir),
    loadAOIs(mergedSystem.configDir),
  ]);

  validateAOIReferences(aoiFile, layers);

  // load geometry separately to keep I/O parallelism manageable
  const aoiGeoms = await Promise.all(
    aoiFile.areas.map(async (area) => ({
      ...area,
      geometry: await loadAOIGeometry(area.geoFile),
    })),
  );
  const aoiResolved = attachAoiH3Indices(
    resolveAOIs({ ...aoiFile, areas: aoiGeoms as any }),
    mergedSystem.h3Resolution,
  );

  const layerState = mapLayersToAOIs(layers, aoiResolved);
  log.info('Configuration loaded', 'cfg-ready', {
    layers: layerState.length,
    aois: aoiResolved.length,
    markets: markets.markets.length,
  } as any);

  return {
    system: mergedSystem,
    layers,
    layerState,
    aois: aoiResolved,
    layerGroups: layers.layersGrp ?? {},
    markets,
  };
}

export function computeUnionGeometry(aois: AOIResolved[]): Feature<Polygon | MultiPolygon> | null {
  if (aois.length === 0) return null;
  let current: Feature<Polygon | MultiPolygon> | null = aois[0].geometry as Feature<Polygon | MultiPolygon>;
  for (let i = 1; i < aois.length; i += 1) {
    const next = aois[i].geometry as Feature<Polygon | MultiPolygon>;
    current = union(current as any, next as any) as Feature<Polygon | MultiPolygon>;
  }
  return current;
}

export function bboxToPolygon(b: BBox): Polygon {
  return turfPolygon([
    [
      [b.minX, b.minY],
      [b.maxX, b.minY],
      [b.maxX, b.maxY],
      [b.minX, b.maxY],
      [b.minX, b.minY],
    ],
  ]).geometry as Polygon;
}
