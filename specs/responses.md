## How to Use This File

This file defines the response structures used by the system. It includes two parts:

* **Schema**: Describes the expected structure of a response.
* **Example Response**: Shows a real-world example of that structure.

Start by reviewing the schema. If anything is unclear, refer to the example response for clarification. Always consult these files before implementing or generating a response to ensure consistency with the expected structure.

---

## Schema vs. Example Response

Each API response is documented using **two complementary references**: a **schema** and an **example response**. They serve different purposes and should be used together.

### Schema

A **schema** describes the **shape and expected types** of a response. It defines which fields exist, their data types, and how nested objects are structured. Schemas are intentionally abstract and may omit values or truncate sections for clarity.

**Schema example:**

`https://.../FeatureServer/{N}`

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
    "lastEditDate": epoch_millis,
    "schemaLastEditDate": epoch_millis,
    "dataLastEditDate": epoch_millis
  }
  // additional fields omitted
}
```

Use the schema to understand **what fields to expect** and **how to parse them**, not to infer real values.

---

### Example Response

An **example response** is a **real API payload** returned by the server. It shows actual values, real data types, and how the response looks in practice.

**Example response:**

`https://services5.arcgis.com/SaBe5HMtmnbqSWlu/ArcGIS/rest/services/Ukrainian_Settlements_Updated_view/FeatureServer/0?f=pjson`

```json
{
  "currentVersion": 11.5,
  "id": 0,
  "name": "UkrainianSettlements",
  "type": "Feature Layer",
  "serviceItemId": "195d51a926a242c4973a75405f0113bb",
  "cacheMaxAge": 30,
  "isView": true,
  "isUpdatableView": true,
  "sourceSchemaChangesAllowed": true,
  "displayField": "ADM4_EN",
  "description": "Administrative level 4 contains 29,707 feature(s).",
  "copyrightText": "",
  "defaultVisibility": true,
  "editingInfo": {
    "lastEditDate": 1769109386790,
    "schemaLastEditDate": 1769109386790,
    "dataLastEditDate": 1769109386790
  }
  // truncated for brevity
}
```
They reflect **real-world server behavior**.

---

### How to Use Them Together

* Use the **schema** to understand structure and expected types.
* Use the **example response** to understand real values and edge cases.
* If the schema is unclear or incomplete, always defer to the example response.
* Never guess response formats—schemas and examples exist to remove ambiguity.

---

## Response: Feature Server

* **About**: Represents a single Feature Server used to query geometry from an ArcGIS server. This layer must be provided by the user in `layer.json`.
* **Schema**: `./schemas/featureServer.md`
* **Example Response**: `./exampleResponse/featureServer.md`
* **URL**: `https://.../FeatureServer/{N}?f=json`

---

## Response: Feature Server Query (JSON)

* **About**: Query response returned in JSON format.
* **Schema**: `./schemas/featureServer.query.md`
* **Example Response**: `./exampleResponse/featureServer.query.md`
* **URL**: `https://.../FeatureServer/{N}/query`

---

## Response: Polymarket Event Query

* **About**: Used when the market type is an event.
* **Schema**: `./schemas/polymarket.event.md`
* **Example Response**: `./exampleResponse/polymarket.event.md`
* **URL**: `https://.../slug/{event-slug}`

---

## Response: Polymarket Market Query

* **About**: Used when the market type is a market.
* **Schema**: `./schemas/polymarket.market.md`
* **Example Response**: `./exampleResponse/polymarket.market.md`
* **URL**: `https://.../markets?slug={market-slug}`