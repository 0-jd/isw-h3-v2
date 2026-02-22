https://.../FeatureServer/{N}

```json
{
  "currentVersion": float,
  "id": integer,
  "name": string,
  "type": string,
  "serviceItemId": string,
  "cacheMaxAge": integer,
  "isView": boolean,
  "isUpdatableView": boolean,
  "sourceSchemaChangesAllowed": boolean,
  "displayField": string,
  "description": string,
  "copyrightText": string,
  "defaultVisibility": boolean,

  "editingInfo": {
    "lastEditDate": epoch_millis,        // integer (ms)
    "schemaLastEditDate": epoch_millis,  // integer (ms)
    "dataLastEditDate": epoch_millis     // integer (ms)
  },

  "relationships": array,               // e.g., [] or [{...}]
  "isDataVersioned": boolean,
  "hasContingentValuesDefinition": boolean,

  "supportsAppend": boolean,
  "supportsCalculate": boolean,
  "supportsASyncCalculate": boolean,
  "supportsTruncate": boolean,
  "supportsAttachmentsByUploadId": boolean,
  "supportsAttachmentsResizing": boolean,
  "supportsRollbackOnFailureParameter": boolean,
  "supportsStatistics": boolean,
  "supportsExceedsLimitStatistics": boolean,
  "supportsAdvancedQueries": boolean,
  "supportsValidateSql": boolean,
  "supportsCoordinatesQuantization": boolean,
  "supportsLayerOverrides": boolean,
  "supportsTilesAndBasicQueriesMode": boolean,
  "supportsFieldDescriptionProperty": boolean,
  "supportsQuantizationEditMode": boolean,
  "supportsColumnStoreIndex": boolean,
  "supportsApplyEditsWithGlobalIds": boolean,
  "supportsMultiScaleGeometry": boolean,
  "supportsReturningQueryGeometry": boolean,

  "enableNullGeometry": boolean,
  "hasGeometryProperties": boolean,
  "geometryProperties": {
    "shapeAreaFieldName": string,
    "shapeLengthFieldName": string,
    "units": string
  },

  "advancedQueryCapabilities": {
    "supportsPagination": boolean,
    "supportsPaginationOnAggregatedQueries": boolean,
    "supportsQueryRelatedPagination": boolean,
    "supportsQueryWithDistance": boolean,
    "supportsOutDistance": boolean,
    "supportsReturningQueryExtent": boolean,
    "supportsStatistics": boolean,
    "supportsOrderBy": boolean,
    "supportsDistinct": boolean,
    "supportsQueryWithResultType": boolean,
    "supportsSqlExpression": boolean,
    "supportsTimeRelation": boolean,
    "supportsAdvancedQueryRelated": boolean,
    "supportsCountDistinct": boolean,
    "supportsPercentileStatistics": boolean,
    "supportsApproxPercentileStatistics": boolean,
    "supportsSpatialAggregationStatistics": boolean,
    "supportsTrueCurve": boolean,

    "supportedSpatialAggregationStatistics": string[], // ["EnvelopeAggregate", ...]
    "supportsLod": boolean,
    "supportsQueryWithLodSR": boolean,
    "supportedLodTypes": string[],                     // ["geohash", ...]

    "supportsReturningGeometryCentroid": boolean,
    "supportsReturningGeometryEnvelope": boolean,
    "supportsReturningGeometryProperties": boolean,
    "supportsQueryWithDatumTransformation": boolean,
    "supportsCurrentUserQueries": boolean,
    "supportsHavingClause": boolean,
    "supportsOutFieldSQLExpression": boolean,
    "supportsMaxRecordCountFactor": boolean,
    "supportsTopFeaturesQuery": boolean,
    "supportsDisjointSpatialRel": boolean,
    "supportsQueryWithCacheHint": boolean,

    "supportedOperationsWithCacheHint": string[],       // ["query", "queryTopFilter", ...]

    "supportsQueryAnalytic": boolean,
    "supportsQueryPivot": boolean,
    "supportsQueryBins": boolean,
    "supportsDefaultSR": boolean,
    "supportsTranslations": boolean,
    "supportsAggIds": boolean,
    "supportsQueryWithCollation": boolean,
    "supportsISODOW": boolean,
    "supportsISOWeek": boolean,
    "supportsFullTextSearch": boolean,

    "fullTextSearchCapabilities": {
      "supportsAccentSensitivity": boolean,
      "supportsStopWords": boolean,
      "supportsSearchOperator": boolean,
      "supportsOperator": boolean
    }
  },

  "advancedQueryAnalyticCapabilities": {
    "supportsLinearRegression": boolean,
    "supportsTrendlineRegression": boolean,
    "supportsAsync": boolean,
    "supportsPercentileAnalytic": boolean
  },

  "queryBinsCapabilities": {
    "supportsAsync": boolean,
    "supportsAutoIntervalBin": boolean,
    "supportsFixedIntervalBin": boolean,
    "supportsFixedBoundariesBin": boolean,
    "supportsDateBin": boolean,
    "supportsClassificationBin": boolean,
    "supportsStackBy": boolean,
    "supportsSplitBy": boolean,
    "supportsFirstDayOfWeek": boolean,
    "supportsSnapToData": boolean,
    "supportsReturnFullIntervalBin": boolean,
    "supportsReturnStackValueRange": boolean,
    "supportsNormalization": boolean,

    "supportedStatisticTypes": string[],       // ["COUNT", "SUM", ...]
    "supportedNormalizationTypes": string[]    // ["boxCox", "field", ...]
  },

  "supportedOperationsWithCollation": string,

  "advancedEditingCapabilities": {
    "supportedSqlFormatsInCalculate": string[],     // ["standard", ...]
    "supportsAsyncApplyEdits": boolean,
    "supportsReturnEditResults": boolean,
    "supportsApplyEditsbyUploadID": boolean,
    "supportedApplyEditsUploadIDFormats": string,   // "JSON,PBF"
    "supportsTranslation": boolean,
    "supportsMaxTranslations": integer
  },

  "infoInEstimates": string[],          // ["extent", "count"]
  "useStandardizedQueries": boolean,

  "geometryType": string,
  "minScale": integer,
  "maxScale": integer,

  "extent": {
    "xmin": float,
    "ymin": float,
    "xmax": float,
    "ymax": float,
    "spatialReference": {
      "wkid": integer,
      "latestWkid": integer
    }
  },

  "spatialReference": {
    "wkid": integer,
    "latestWkid": integer
  },

  "drawingInfo": {
    "renderer": {
      "type": string,
      "symbol": {
        "type": string,
        "style": string,
        "color": integer[],            // [r,g,b,a]
        "outline": {
          "type": string,
          "style": string,
          "color": integer[],          // [r,g,b,a]
          "width": float
        }
      }
    },
    "scaleSymbols": boolean,
    "transparency": integer,
    "labelingInfo": object|null
  },

  "allowGeometryUpdates": boolean,
  "supportedCurveTypes": string[],      // ["esriGeometryCircularArc", ...]
  "allowTrueCurvesUpdates": boolean,
  "onlyAllowTrueCurveUpdatesByTrueCurveClients": boolean,

  "hasAttachments": boolean,
  "viewSourceHasAttachments": boolean,
  "htmlPopupType": string,
  "hasMetadata": boolean,
  "hasM": boolean,
  "hasZ": boolean,

  "objectIdField": string,
  "uniqueIdField": {
    "name": string,
    "isSystemMaintained": boolean
  },
  "globalIdField": string,
  "typeIdField": string,

  "collation": {
    "locale": string,
    "caseSensitive": boolean,
    "accentSensitive": boolean
  },

  "fields": [
    {
      "name": string,
      "type": string,
      "alias": string,
      "sqlType": string,
      "nullable": boolean,
      "editable": boolean,
      "domain": object|null,
      "defaultValue": any|null,

      "length": integer               // present for string fields
    }
    // ... more field objects with same structure
  ],

  "indexes": [
    {
      "name": string,
      "fields": string,
      "isAscending": boolean,
      "isUnique": boolean,
      "description": string,
      "indexType": string
    }
    // ... more index objects with same structure
  ],

  "dateFieldsTimeReference": {
    "timeZone": string,
    "timeZoneIANA": string,
    "respectsDaylightSaving": boolean
  },

  "preferredTimeReference": object|null,
  "types": array,                       // often []
  "templates": [
    {
      "name": string,
      "description": string,
      "drawingTool": string,
      "prototype": {
        "attributes": {
          "hide": any|null,
          "Shape_Leng": any|null,
          "ADM4_EN": any|null,
          "ADM4_UA": any|null,
          "ADM4_RU": any|null,
          "ADM4_PCODE": any|null,
          "ADM3_EN": any|null,
          "ADM3_UA": any|null,
          "ADM3_RU": any|null,
          "ADM3_PCODE": any|null,
          "ADM2_EN": any|null,
          "ADM2_UA": any|null,
          "ADM2_RU": any|null,
          "ADM2_PCODE": any|null,
          "ADM1_EN": any|null,
          "ADM1_UA": any|null,
          "ADM1_RU": any|null,
          "ADM1_PCODE": any|null,
          "ADM0_EN": any|null,
          "ADM0_UA": any|null,
          "ADM0_RU": any|null,
          "ADM0_PCODE": any|null,
          "date": any|null,
          "validOn": any|null,
          "validTo": any|null,
          "AREA_SQKM": any|null
        }
      }
    }
    // ... more template objects with same structure
  ],

  "supportedQueryFormats": string,
  "supportedAppendFormats": string,
  "supportedAppendSourceFilterFormats": string,
  "supportedExportFormats": string,
  "supportedConvertFileFormats": string,
  "supportedConvertContentFormats": string,

  "supportedSpatialRelationships": string[],  // ["esriSpatialRelIntersects", ...]
  "guidFormat": string,

  "supportsContingentValues": boolean,
  "supportedContingentValuesFormats": string,
  "supportsFieldGroups": boolean,
  "supportedSyncDataOptions": integer,

  "hasStaticData": boolean,
  "maxRecordCount": integer,
  "standardMaxRecordCount": integer,
  "standardMaxRecordCountNoGeometry": integer,
  "tileMaxRecordCount": integer,
  "maxRecordCountFactor": integer,

  "capabilities": string
}

```