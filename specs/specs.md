# ArcGIS Layer Change Detection and Feature Processing Specification

## Overview

This script shall periodically monitor a configured set of ArcGIS layer endpoints defined in `layers.json`, detect edits based on the layer’s `editingInfo.lastEditDate`, and process modified features using a signature-based LRU cache and H3 spatial indexing. The system is designed to avoid redundant computation and ensure efficient incremental updates.

---

# 1. Layer Monitoring and Polling

## 1.1 Periodic Execution

The script shall periodically iterate over all configured layer endpoints defined in `layers.json`.

For each layer:

- The system shall set the layer’s `isBusy` flag to `true`.
    
- The system shall issue a request to the layer endpoint to retrieve layer metadata.
    
- The system shall extract the value of:
    

```
response.editingInfo.lastEditDate
```

This value shall be used to determine whether the layer has changed since the last processing cycle.

---

## 1.2 First-Run Initialization

If the stored layer timestamp (`layer.lastEditDate`) is null, undefined, or empty:

- The system shall assign the current timestamp to `layer.lastEditDate`.
    
- This establishes the baseline state.
    
- Processing shall proceed normally.
    

---

## 1.3 No-Change Condition

If the retrieved `lastEditDate` is equal to the stored `layer.lastEditDate`:

- The system shall set `isBusy` to `false`.
    
- The system shall terminate processing for this layer.
    
- No further requests or computations shall be performed.
    

---

## 1.4 Change Detection Condition

If the retrieved `lastEditDate` differs from the stored `layer.lastEditDate`:

- The system shall initiate a feature query request to the ArcGIS layer query endpoint.
    
- Processing shall continue as defined in Section 2.
    

---

# 2. ArcGIS Feature Query

## 2.1 Primary Key Resolution

The system shall determine the primary key field from the layer metadata using the following priority:

```ts
const primaryKey =
  response.fields.find(f => f.type === 'esriFieldTypeGlobalID')?.name ||
  response.fields.find(f => f.type === 'esriFieldTypeOID')?.name ||
  '*';
```

---

## 2.2 Union Geometry Initialization

At system startup:

- The system shall compute a union geometry representing the Area of Interest (AOI).
    
- This geometry shall be serialized once:
    

```
preStringifiedUnionGeom = JSON.stringify(unionGeomOfAOI)
```

- This serialized geometry shall be reused for all query requests.
    
- The system shall not re-serialize the geometry during runtime.
    

---

## 2.3 Query Request Payload

The ArcGIS query request shall use the following payload structure:

```
{
  where: "1=1",
  outFields: primaryKey,
  inSR: config.systemSR,
  outSR: config.systemSR,
  returnGeometry: true,
  returnCentroid: true,
  f: "json",
  spatialRel: "esriSpatialRelIntersects",
  geometryType: "esriGeometryPolygon",
  geometry: preStringifiedUnionGeom
}
```

---

# 3. Query Response Validation

The system shall validate the query response.

A response shall be considered valid only if:

```
response.data.spatialReference exists
```

If the response is invalid:

- Processing shall terminate for this layer.
    
- `isBusy` shall be set to `false`.
    

---

## 3.1 Empty Feature Set

If the query returns zero features:

- The system shall update `layer.lastEditDate` with the retrieved edit timestamp.
    
- The system shall set `isBusy` to `false`.
    
- Processing shall terminate.
    

---

## 3.2 Non-Empty Feature Set

If one or more features are returned:

- The system shall proceed to feature processing.
    

---

# 4. Feature Signature and Cache Validation

Each layer shall maintain an independent LRU cache containing processed features.

For each returned feature:

1. The system shall generate a feature signature using:
    

```
makeSignature(feature)
```

2. If the signature is null:
    

- The feature shall be skipped.
    

3. If the signature exists in the layer cache:
    

- The system shall increment the cached feature’s `epoch` counter.
    
- No further processing shall be performed for this feature.
    

4. If the signature does not exist:
    

- The system shall proceed with spatial indexing and cache insertion.
    

---

# 5. H3 Spatial Index Computation

## 5.1 Polygon to H3 Conversion

The system shall convert the feature geometry to H3 indices using:

```
H3.polygonToCells(...)
```

The system shall measure and record the compute duration.

---

## 5.2 Global Hex Filtering

The system shall compare generated indices against the global reference sets:

- `H3GlobalHexAOI`
    
- `H3GlobalHexBBOX`
    

Filtering rules:

- If a generated index exists in `H3GlobalHexAOI`, it shall be added to `H3IndicesAOI`.
    
- If a generated index exists in `H3GlobalHexBBOX`, it shall be added to `H3IndicesBBOX`.
    
- Indices matching neither set shall be discarded.
    

---

# 6. Feature Cache Entry Creation

The system shall create a cache entry with the following structure:

```ts
export interface FeatureCache {
  layerId: string;
  H3IndicesAOI: Uint32Array;
  H3IndicesBBOX: Uint32Array;
  computeTime: number;
  updatedAt: number;
  status: 'active' | 'removed';
  epoch: number;
  feature?: {
    geometry: GeoJSONGeometry;
    centroid: Centroid;
    bbox: BBox;
    rings: number;
    vertices: number;
    attributes?: Record<string, any>;
  };
}
```

---

## 6.1 Field Assignment Requirements

The system shall populate fields as follows:

- `layerId`: identifier of the current layer
    
- `H3IndicesAOI`: filtered AOI indices
    
- `H3IndicesBBOX`: filtered BBOX indices
    
- `computeTime`: H3 conversion duration
    
- `updatedAt`: layer edit timestamp
    
- `status`: set to `"active"`
    
- `epoch`: initialized and incremented appropriately
    
- `feature.geometry`: original feature geometry
    
- `feature.centroid`: original feature centroid
    
- `feature.attributes`: original feature attributes
    

---

## 6.2 Bounding Box Normalization

The bounding box shall be constructed as follows:

```ts
const bbox = feature.envelope
  ? {
      minX: feature.envelope.xmin,
      minY: feature.envelope.ymin,
      maxX: feature.envelope.xmax,
      maxY: feature.envelope.ymax,
    }
  : computeBBoxFromGeometry(feature.geometry);
```

---

## 6.3 Cache Storage

The constructed cache entry shall be inserted into the layer’s LRU cache using the feature signature as the cache key.

---
### 7. Cache Reconciliation and Trigger Evaluation

#### 7.1 Epoch-Based Removal Detection

After completing the feature processing loop, the system shall perform cache reconciliation to detect removed features.

The system shall iterate over all entries in the layer’s LRU cache.

For each cache entry:

- If the entry’s `epoch` does not match the current processing epoch:
    
    - The system shall set the entry’s `status` to `"removed"`.
        
    - The system shall update the entry’s `updatedAt` timestamp to:
        
    
    ```
    response.editingInfo.lastEditDate
    ```

- If a cache entry transitions from `"active"` to `"removed"`, the system shall set a global trigger flag to `true`.
    

---

#### 7.2 Trigger Flag Initialization and Update Conditions

At the beginning of layer processing, the system shall initialize:

```
let trigger = false;
```

The system shall set `trigger = true` under either of the following conditions:

- A new feature signature is inserted into the cache.
    
- An existing feature’s status changes from `"active"` to `"removed"`.
    

---

#### 7.3 Trigger Execution

If `trigger === true`:

- The system shall invoke:
    

```
await evaluateTrigger(layerId, response.editingInfo.lastEditDate)
```

The system shall fully await completion of this function before proceeding.

---

#### 7.4 Deferred Removal Cleanup

Immediately after `evaluateTrigger` completes, the system shall permanently remove all cache entries where:

```
status === "removed"
```

This removal shall occur strictly after awaiting `evaluateTrigger`, as removed entries may still be required during trigger evaluation.

---

### 8. Trigger Evaluation Pipeline

#### 8.1 AOI Resolution

The `evaluateTrigger` function shall retrieve all AOI identifiers associated with the layer from:

```
layer.aoiList
```

These identifiers represent AOIs that must be evaluated for impact.

---

#### 8.2 Triggered Feature Identification

The system shall identify triggered features by selecting cache entries where:

```
updatedAt === response.editingInfo.lastEditDate
```

These entries represent newly added or recently removed features.

---

#### 8.3 Spatial Index Construction for Triggered Features

The system shall:

- Load all triggered features( newly added or `removed` into an RBush spatial index using their bounding boxes.
    
- This index shall be used to efficiently test spatial intersection against AOIs.
    

---

#### 8.4 AOI Impact Detection

For each AOI in `layer.aoiList`:

1. The system shall query the RBush index using the AOI bounding box.
    
2. If:
    

```
candidates.length === 0
```

- The system shall continue to the next AOI.
    

3. If:
    

```
candidates.length > 0
```

- The system shall execute the following operations in parallel:
    

```
await Promise.all([
  evaluateAOI({ aoiID, layerID }),
  renderImage({ candidates, aoiID, layerID })
])
```

---

### 9. AOI Evaluation Procedure

#### 9.1 Function Contract

The `evaluateAOI` function shall accept the following input:

```
{ aoiID, layerID }
```

The system shall resolve:

- `aoi` using `aoiID`
    
- `layer` using `layerID`
    

---

#### 9.2 Candidate Feature Extraction

The system shall load candidate features into an RBush spatial index based on the AOI configuration.

##### If the AOI references an individual layer:

- The system shall load all `"active"` feature cache entries belonging to the provided `layerID` in this function call into the RBush index.
    

##### If the AOI references a layer group (`layerGrp`):

- The system shall first check if the provided `layerId` to the function call is actually present in this **AOI** `layerGrp`. 
    
- The system shall then identify all layers that belong to the resolved `layerGrp`.
    
- The system shall load all `"active"` feature cache entries from each layer within the `layerGrp` into the RBush index.
    
- The RBush index shall therefore contain the union of feature cache entries from all layers in the group.

After this the system is to find features that intersect our AOI using the rbush spatial filtering logic and store the resulting features as candidates.

The resulting set of features shall be considered the **AOI candidate features**.

If:

```
candidates.length === 0
```

- The system shall terminate evaluation for the AOI.
    

---

#### 9.3 AOI Coverage Computation

If one or more candidates exist, the system shall compute AOI coverage using H3 index intersection.

Inputs:

```
aoi.H3IndicesAOI
featureCache.H3IndicesAOI
```

The system shall compute intersection counts between the AOI H3 indices and each candidate feature’s H3 indices.

Coverage shall be computed using the formula:

```
coverageRatio = intersectingHexCount / totalAOIHexCount
```

Where:

- `intersectingHexCount` is the number of H3 indices shared between AOI and candidate features.
    
- `totalAOIHexCount` is the total number of H3 indices in `aoi.H3IndicesAOI`.
    

This value represents the proportion of the AOI spatially covered by active features.

The system may aggregate multiple features by computing the union of intersecting H3 indices prior to calculating the ratio.

---
#### 9.4 Evaluation Result Handling

Upon completion of the AOI evaluation, the system shall send a report to the designated **info Discord channel**.

The report shall be delivered as a Discord embed and must include the following information:

**AOI Coverage Metrics:**

- Total percentage of the AOI covered, expressed as a value between **0% and 100%**.
    
- Total area of the AOI covered, in **square meters**.
    
- Total remaining area required to satisfy the trigger condition, in **square meters**.
    
- Total area covered by the triggering feature(s) within the AOI, in **square meters**.
    

**Execution Timing Metrics:**

- **Total execution time**, defined as the elapsed time from the moment the system was triggered from the `queryFeature` call until the report is generated.
    
- **Change detection delay**, defined as:
    
    ```
    response.editingField.lastEditDate - functionTriggerTimestamp
    ```
    
    This represents the time between when the feature was edited and when the system detected and processed the change.
    

**Timestamp Information:**

The report shall include the following timestamps:

- The feature edit timestamp:
    
    ```
    response.editingField.lastEditDate
    ```
    
- The function execution timestamp range:
    
    - Function trigger timestamp
        
    - Report generation timestamp
        
- The webhook delivery timestamp (time at which the Discord message is sent)
    

**Trigger Status:**

- The report shall explicitly state whether the AOI trigger condition has been satisfied.
    
- This status shall be displayed as:
    
    ```
    Trigger Condition Met: YES
    ```
    
    or
    
    ```
    Trigger Condition Met: NO
    ```
    

---

**Bet Placement Prompt:**

If the AOI trigger condition has been satisfied, the system shall prepare the AOI market for bet placement.

However, the system shall **not automatically place the bet**.

Instead, the Discord embed shall include:

- A clearly visible line at the end of the embed reading:
    
    ```
    **Place Bet?**
    ```
    
- Two interactive buttons:
    
    - `YES`
        
    - `NO`
        

The system shall wait for explicit user input before proceeding with bet placement.

No bet shall be placed without user confirmation.

#### 9.5 User Confirmation and Bet Execution

If the AOI trigger condition has been satisfied, the system shall prompt the user for confirmation before placing a bet.

The Discord embed shall include two interactive buttons:

```
YES
NO
```

along with the clearly visible prompt:

```
**Place Bet?**
```

---

**User Response Timeout Handling:**

The system shall wait for user input for a maximum duration of **30 seconds** from the time the prompt is sent.

- If the user selects **YES** within the 30-second window:
    
    - The system shall proceed with bet execution as defined in Section 9.5.1.
        
- If the user selects **NO** within the 30-second window:
    
    - The system shall cancel the bet placement.
        
    - The system shall send a follow-up Discord message stating that the bet was not placed.
        
- If no user response is received within 30 seconds:
    
    - The system shall automatically cancel the bet placement.
        
    - The system shall send a follow-up Discord message stating:
        
    
    ```
    Bet was not placed. Confirmation was not received within the required time window.
    ```
    
    - The system shall then terminate the bet workflow.
        

---

#### 9.5.1 Bet Execution and Reporting

If the user confirms bet placement by pressing **YES**, the system shall execute a bet on the corresponding AOI market using the Polymarket orderbook.

Upon successful execution, the system shall send a second Discord report containing detailed bet execution statistics.

The report shall include the following information:

**Bet Summary:**

- Total number of shares purchased
    
- Total amount of money spent (in USD)
    
- Average price per share
    

**Orderbook Fill Details:**

The system shall include a detailed breakdown of all order fills, specifying:

- The number of shares purchased at each price level
    
- The price per share for each fill
    
- The total cost for each fill
    

This shall be presented as a list in the following conceptual format:

```
Order Fills:
- 120 shares @ $0.42
- 85 shares @ $0.43
- 60 shares @ $0.44
- 35 shares @ $0.45
```

Each entry represents shares purchased from a specific orderbook price level.

---

**Execution Timing Metrics:**

The report shall also include:

- Bet execution start timestamp
    
- Bet execution completion timestamp
    
- Total bet execution duration
    

---

Here is a clearer, professional, and implementation-ready rewrite of your **Render Image** section, preserving your exact intent but removing ambiguity and improving structure:

---

### 10. Image Rendering Procedure

#### 10.1 Purpose

The image rendering component shall generate a visual representation of AOI candidate features overlaid on a map base layer.

The output shall consist of one rendered image per candidate feature.

Each image shall display:

- The candidate feature
    
- The AOI boundary
    
- Other relevant features in the same layer group or layer
    
- A base map obtained from a configurable tile provider
    

---

#### 10.2 Base Map Rendering

The system shall render all geometry overlays on top of a vector map tile obtained from a configurable tile provider.

The tile provider shall be implemented as a separate provider service abstraction to allow switching between different providers without modifying core rendering logic.

The system shall support:

- A MapTiler provider implementation (requires authentication)
    
- A generic provider implementation compatible with providers such as OpenStreetMap or other unauthenticated tile services
    

The active provider shall be selected via configuration.

The renderer shall request and download the required vector map tiles covering the framing extent before drawing overlays.

---

#### 10.3 Rendering Scope and Image Generation

The rendering function shall receive the AOI and the list of candidate features as input.

The system shall generate one separate image for each candidate feature.

For each candidate image:

- The candidate feature shall be treated as the primary subject.
    
- All relevant geometries shall be drawn on top of the base map.
    

---

#### 10.4 Geometry Source and Preparation

For rendering purposes, each feature's geometry shall be constructed by combining:

```
feature.H3IndicesAOI
feature.H3IndicesBBOX
```

These two index sets shall be merged into a single geometry representation prior to rendering.

This ensures both precise AOI coverage and bounding geometry are visually represented.

---

#### 10.5 Feature Rendering Rules

The renderer shall draw geometries using the following rules:

**Candidate Feature:**

- Shall be rendered using:
    
    - Fill color: Blue (configurable)
        
    - Outline color: Black (configurable)
        
    - Fill opacity: configurable
        
    - Outline width: configurable
        

This ensures the candidate is visually emphasized.

---

**Other Features in the Same Layer or Layer Group:**

- Shall be rendered using the drawing style defined in their respective layer configuration:
    

```
layer.drawingInfo
```

This preserves each layer’s native visual identity.

---

**AOI Boundary:**

- The AOI shall be rendered using a configurable drawing style defined in the system configuration.
    
- This shall typically include:
    
    - Outline color
        
    - Fill color (optional)
        
    - Opacity
        
    - Line width
        

---

#### 10.6 Image Framing and Zoom Behavior

The image framing shall dynamically adjust based on the relative size of the candidate feature compared to the AOI.

The system shall compute:

```
candidateArea / aoiArea
```

**If the candidate occupies less than 30% of the AOI area:**

- The image framing shall focus on the candidate feature.
    
- The renderer shall center the frame on the candidate geometry.
    
- Padding shall be applied to ensure sufficient visual context.
    

**If the candidate occupies 30% or more of the AOI area:**

- The image framing shall be based on the AOI bounding box.
    
- The same padded bounding box used during AOI evaluation shall be used for framing.
    

This ensures optimal visual clarity regardless of feature size.

---

#### 10.7 Rendering Workflow Summary

For each candidate feature:

1. Merge candidate geometry using:
    
    ```
    H3IndicesAOI ∪ H3IndicesBBOX
    ```
    
2. Determine framing extent:
    
    - Candidate-centered frame if candidate is small
        
    - AOI-centered frame otherwise
        
3. Fetch vector map tiles for the framing extent using the configured tile provider
    
4. Render base map tiles
    
5. Render AOI boundary using AOI render config
    
6. Render all non-candidate features using their respective layer drawingInfo
    
7. Render the candidate feature using candidate highlight styling
    
8. Export the rendered image
    

---

#### 10.8 Output

Upon generating each rendered image, the system shall publish the image to a dedicated **Discord image channel** configured for the bot.

The system shall send the output as a **Discord embed** that includes the rendered image plus the metadata and statistics listed below.

---

### 10.8.1 Discord Destination

- The bot shall post the embed to a configured Discord channel (the “image channel”).
    
- The channel destination shall be configurable via system configuration.
    

---

### 10.8.2 Embed Title and Context

The embed title shall follow this format:

```
{AOI Name} — Feature Added
```

Example:

```
myrnohrad — Feature Added
```

---

### 10.8.3 Required Embed Fields

The embed shall include the following fields (in this order), using inline code formatting for values where shown:

**Session ID**

- Value format:
    
    ```
    `sid-a8cdcb25d19b74e5`
    ```
    

**Coordinates**

- Value format(DMS):
    
    ```
    `46°40'44.11" N, 32°51'34.81" E`
    ```
    

**Affected AOI**

- Value format:
    
    ```
    `myrnohrad`
    ```
    

**Feature Attributes**

- Include the Attributes of the feature, formatted as inline code:
    
    ```
    `GlobalID: a05bf623-713a-4b8f-90b1-9644324a4fb7`
    ```
    
- Additional attributes may be included as available.
    

---

### 10.8.4 Statistics Blocks

The embed shall include the following statistics sections using Discord quote formatting (`>`), formatted as compact single-line blocks:

**Statistics**

Example format:

```
> Total Processing: 5187ms  Draw Time: 5187ms  Retry Count: 0
```

**Feature Stats**

Example format:

```
> Rings: 1  Vertices: 751  H3 Compute Time: 10ms
```

---

### 10.8.5 Image Attachment

- The rendered image shall be attached to the Discord message and displayed inside the embed.
    
- The embed image URL shall reference the attached file (Discord attachment).
    

---

### 10.8.6 Notes

- One embed shall be sent **per candidate feature image**.
    
- If multiple candidate images are produced for a single AOI evaluation, the system shall send one embed per image, each referencing the same session ID and AOI context but the corresponding candidate-specific image and feature stats.
    

---
## 11. Configuration Files

Configuration is split across multiple files for modularity. All paths are relative to the project root.

### 3.1 `config/system.js`

This file defines global system parameters.

```javascript
module.exports = {
// Implement as needed.
}
```

### 3.2 `config/aoi.json`

Defines Areas of Interest (AOIs) with associated markets and triggers.

```json
{
  "defaults": { 
    "captureThreshold": 0.8,
    "drawingInfo": {
      "fill": {
        "color": "rgba(0, 0, 255, 0.1)",
        "style": "solid"
      },
      "outline": {
        "color": "rgba(0, 0, 255, 0.8)",
        "width": 2,
        "style": "solid"
      },
      "transparency": 0
    }
  },
  "areas": [
    {
      "markets": ["market1"],
      "name": "Kharkiv",
      "geoFile": "kharkiv-oblast.geojson",
      "triggerLayers": ["layer_id"],
      "captureThreshold": 0.5,
    },
    {
      "markets": ["market2"],
      "name": "Area A",
      "geoFile": "area-a.geojson",
      "triggerLayerGroups": "grp1"
    }
  ]
}
```


**GeoJSON Files:**
- Stored at `./geoJSON/<filename>.geojson`.
- Example: `"geoFile": "kharkiv-oblast.geojson"` loads `./geoJSON/kharkiv-oblast.geojson`.
- **Requirements:** Each file must contain exactly one Feature (not a FeatureCollection).
- **Supported Geometries:** `Polygon`, `MultiPolygon`.
- **Unsupported:** `FeatureCollection`, `LineString`, `MultiLineString`, `MultiPoint`, `GeometryCollection` etc.
- Coordinates must use `config.spatialReference` (EPSG:4326).
- AOI names must be unique.
- `captureThreshold` (0.0-1.0)

### 3.3 `config/layers.json`

Defines ArcGIS layers and query defaults.

```json
{
  "reqDefaults": {
    "generalize": true,
    "maxAllowableOffset": 10,
    "geometryPrecision": 4,
    "returnZ": false,
    "returnM": false
  },
  "layers": [
    {
      "url": "https://.../FeatureServer/0",
      "id": "layer_id",
      "payloads": { "generalize": false }  // optional overrides
    },
    // ... Other layers configuration
    // ... layer id : layer2, layer5 and so on ...
  ],
  "layersGrp" : {
    "groupName" : ["layer2", "layer5"],
    // .... More groupName : [ /* More grps here */ ]
  }
}
```

**URL Pattern:** Must end in `/FeatureServer/\d+$/`.

### 3.4 `config/markets.json`

Defines Polymarket markets and trading parameters.

```json
{
  "defaults": {
    "highestStake": 200,
    "maxBuyPricePerShare": 0.8
  },
  "markets": [
    {
      "slug": "market-slug",
      "id": "market1",
      "active": true,
      "outcomes": {
        "default": { "side": "BUY", "share": "YES", "highestStake": 30 },
        "Outcome A": { "side": "BUY", "share": "YES", "assetId": "..." }
      }
    }
  ]
}
```

**Multi-Outcome Handling:**
- Unspecified outcomes are ignored using `"default": { "side": null, "share": null }`.
- Defaults apply to all outcomes if specified.

**Market Activation Control:**
- `active: true` enables bet execution.
- `active: false` ignores the market completely.
- **Lifecycle:**
  1. Once a market executes a bet, it must never activate again.
  2. On runtime deactivation: Remove associated AOI from memory, update `active` to `false` in file, send Discord alert with timestamp.
  3. At boot: Log warning for inactive markets and skip loading.