https://.../FeatureServer/{N}/query

```json
{
  "objectIdFieldName": string,              // e.g., "OBJECTID"

  "uniqueIdField": {
    "name": string,                         // e.g., "OBJECTID"
    "isSystemMaintained": boolean
  },

  "globalIdFieldName": string,              // e.g., "GlobalID"

  "geometryProperties": {
    "shapeAreaFieldName": string,           // e.g., "Shape__Area"
    "shapeLengthFieldName": string,         // e.g., "Shape__Length"
    "units": string                         // e.g., "esriMeters"
  },

  "geometryType": string,                   // e.g., "esriGeometryPolygon"

  "spatialReference": {
    "wkid": integer,                        // e.g., 102100
    "latestWkid": integer                   // e.g., 3857
  },

  "fields": [
    {
      "name": string,                       // field name
      "type": string,                       // esriFieldTypes - e.g., "esriFieldTypeString"
      "alias": string,
      "sqlType": string,
      "length": integer,                    // only for string fields
      "domain": object|null,
      "defaultValue": any|null
    }
    // ... more field objects with same structure
  ],

  "features": [
    {
      "attributes": {
        // keys are field names; values can vary by field type
        // ... more attributes matching fields
      },

      "geometry": {
        "rings": [
          [
            [float, float]                  // [x, y]
            // ... more coordinate pairs
          ]
          // ... more rings
        ]
      },

      "centroid": {
        "x": float,
        "y": float
      },

      "envelope": {
        "xmin": float,
        "ymin": float,
        "xmax": float,
        "ymax": float
      }
    }
    // ... more feature objects with same structure
  ],

  "exceededTransferLimit": boolean
}
```
