import type { Feature, Geometry, MultiPolygon, Polygon } from 'geojson';

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface DrawingInfo {
  fill?: {
    color?: string;
    style?: string;
  };
  outline?: {
    color?: string;
    width?: number;
    style?: string;
  };
  transparency?: number;
}

export interface AOIAreaConfig {
  id: string;
  name: string;
  markets: string[];
  geoFile: string;
  triggerLayers?: string[];
  triggerLayerGroups?: string[];
  captureThreshold?: number;
  drawingInfo?: DrawingInfo;
}

export interface AOIConfigFile {
  defaults?: {
    captureThreshold?: number;
    drawingInfo?: DrawingInfo;
  };
  areas: AOIAreaConfig[];
}

export interface AOIResolved extends AOIAreaConfig {
  geometry: Feature<Polygon | MultiPolygon>;
  bbox: BBox;
  area: number;
  drawingInfo: DrawingInfo;
  captureThreshold: number;
  H3IndicesAOI: Uint32Array;
}

export interface QueryDefaults {
  generalize: boolean;
  maxAllowableOffset: number;
  geometryPrecision: number;
  returnZ: boolean;
  returnM: boolean;
}

export interface LayerConfigFile {
  url: string;
  id: string;
  payloads?: Record<string, unknown>;
  drawingInfo?: DrawingInfo;
}

export type LayerGroupMap = Record<string, string[]>;

export interface LayersConfigFile {
  reqDefaults: QueryDefaults;
  layers: LayerConfigFile[];
  layersGrp?: LayerGroupMap;
}

export interface LayerResolved extends LayerConfigFile {
  queryUrl: string;
  aoiList: string[];
  isBusy: boolean;
  lastEditDate: number | null;
}

export interface Centroid {
  x: number;
  y: number;
}

export interface FeatureCache {
  layerId: string;
  H3IndicesAOI: Uint32Array;
  H3IndicesBBOX: Uint32Array;
  computeTime: number;
  updatedAt: number;
  status: 'active' | 'removed';
  epoch: number;
  feature?: {
    geometry: Geometry;
    centroid: Centroid;
    bbox: BBox;
    rings: number;
    vertices: number;
    attributes?: Record<string, any>;
  };
}

export interface MarketsConfig {
  defaults: {
    highestStake?: number;
    maxBuyPricePerShare?: number;
  };
  markets: Array<{
    slug: string;
    id: string;
    active: boolean;
    outcomes?: Record<
      string,
      { side: string | null; share: string | null; assetId?: string; highestStake?: number; maxBuyPricePerShare?: number }
    >;
  }>;
}

export interface SystemConfig {
  h3Resolution: number;
  spatialReference: number;
  logLevel: string;
  configDir: string;
  rendering?: RenderingConfig;
}

export interface AppConfig {
  system: SystemConfig;
  layers: LayersConfigFile;
  layerState: LayerResolved[];
  aois: AOIResolved[];
  layerGroups: LayerGroupMap;
  markets: MarketsConfig;
}

export interface PrecomputedState {
  unionGeom: Feature<Polygon | MultiPolygon> | null;
  preStringifiedUnionGeom: string | null;
  H3GlobalHexAOI: ReadonlySet<string>;
  H3GlobalHexBBOX: ReadonlySet<string>;
}

export interface TileProviderConfig {
  type: 'maptiler' | 'generic';
  apiKey?: string;
  urlTemplate?: string;
  style?: string;
  tileSize?: number;
  userAgent?: string;
}

export interface ImageRenderStyle extends DrawingInfo {
  backgroundColor?: string;
}

export interface ImageRenderConfig {
  width?: number;
  height?: number;
  paddingRatio?: number;
  candidateStyle?: DrawingInfo;
  nonCandidateStyle?: DrawingInfo;
  aoiStyle?: DrawingInfo;
  backgroundColor?: string;
}

export interface DiscordChannelConfig {
  botToken?: string;
  infoChannelId?: string;
  imageChannelId?: string;
  alertChannelId?: string;
  dryRun?: boolean;
}

export interface RenderingConfig {
  tileProvider?: TileProviderConfig;
  image?: ImageRenderConfig;
  discord?: DiscordChannelConfig;
}
