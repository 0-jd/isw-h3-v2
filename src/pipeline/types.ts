import type { ArcgisLayerMetadata, ArcgisQueryResponse } from '../services/arcgis/schemas';
import type { LayerResolved, PrecomputedState } from '../types/domain';

export interface FeatureProcessorInput {
  layer: LayerResolved;
  metadata: ArcgisLayerMetadata;
  response: ArcgisQueryResponse;
  primaryKey: string;
  editTimestamp: number;
  precomputed: PrecomputedState;
}

export type FeatureProcessor = (input: FeatureProcessorInput) => Promise<void>;
