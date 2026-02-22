import { z } from 'zod';

const fieldSchema = z
  .object({
    name: z.string(),
    type: z.string(),
  })
  .passthrough();

const editingInfoSchema = z
  .object({
    lastEditDate: z.number().int(),
  })
  .passthrough();

export const layerMetadataSchema = z
  .object({
    editingInfo: editingInfoSchema,
    fields: z.array(fieldSchema).nonempty(),
  })
  .passthrough();

const coordinateSchema = z.tuple([z.number(), z.number()]);
const ringsSchema = z.array(z.array(coordinateSchema).nonempty()).nonempty();

const geometrySchema = z
  .object({
    rings: ringsSchema,
  })
  .passthrough();

const centroidSchema = z.object({ x: z.number(), y: z.number() });

const envelopeSchema = z.object({
  xmin: z.number(),
  ymin: z.number(),
  xmax: z.number(),
  ymax: z.number(),
});

const featureSchema = z
  .object({
    attributes: z.record(z.string(), z.unknown()),
    geometry: geometrySchema,
    centroid: centroidSchema,
    envelope: envelopeSchema,
  })
  .passthrough();

const spatialReferenceSchema = z
  .object({
    wkid: z.number().int(),
    latestWkid: z.number().int(),
  })
  .passthrough();

export const queryResponseSchema = z
  .object({
    objectIdFieldName: z.string().optional(),
    uniqueIdField: z
      .object({
        name: z.string(),
        isSystemMaintained: z.boolean(),
      })
      .passthrough()
      .optional(),
    globalIdFieldName: z.string().optional(),
    geometryProperties: z
      .object({
        shapeAreaFieldName: z.string(),
        shapeLengthFieldName: z.string(),
        units: z.string(),
      })
      .passthrough()
      .optional(),
    geometryType: z.string().optional(),
    spatialReference: spatialReferenceSchema,
    fields: z.array(fieldSchema).optional().default([]),
    features: z.array(featureSchema),
    exceededTransferLimit: z.boolean().optional(),
  })
  .passthrough();

export type ArcgisField = z.infer<typeof fieldSchema>;
export type ArcgisLayerMetadata = z.infer<typeof layerMetadataSchema>;
export type ArcgisQueryFeature = z.infer<typeof featureSchema>;
export type ArcgisQueryResponse = z.infer<typeof queryResponseSchema>;

export function validateLayerMetadata(payload: unknown): ArcgisLayerMetadata {
  return layerMetadataSchema.parse(payload);
}

export function validateQueryResponse(payload: unknown): ArcgisQueryResponse {
  return queryResponseSchema.parse(payload);
}
