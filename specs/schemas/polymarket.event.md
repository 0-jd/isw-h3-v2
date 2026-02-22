https://gamma-api.polymarket.com/events/slug/{event-slug}

```json
{
  // Group / event-level wrapper (a "market group" with multiple dated markets)
  "id": string,
  "ticker": string,
  "slug": string,
  "title": string,
  "description": string,
  "resolutionSource": string,

  "startDate": iso_datetime,        // string (RFC3339 / ISO-8601)
  "creationDate": iso_datetime,     // string
  "endDate": iso_datetime,          // string

  "image": url_string,
  "icon": url_string,

  "active": boolean,
  "closed": boolean,
  "archived": boolean,
  "new": boolean,
  "featured": boolean,
  "restricted": boolean,

  "liquidity": float,
  "volume": float,
  "openInterest": float|integer,

  "createdAt": iso_datetime,
  "updatedAt": iso_datetime,

  "competitive": float,

  "volume24hr": float,
  "volume1wk": float,
  "volume1mo": float,
  "volume1yr": float,

  "enableOrderBook": boolean,
  "liquidityClob": float,
  "negRisk": boolean,
  "commentCount": integer,

  "markets": [
    {
      // Per-date market instance
      "id": string,
      "question": string,
      "conditionId": string,          // hex string
      "slug": string,
      "resolutionSource": string,

      "endDate": iso_datetime,
      "startDate": iso_datetime,

      "image": url_string,
      "icon": url_string,
      "description": string,

      // NOTE: these are JSON-encoded strings in your payload, not arrays
      "outcomes": json_string,         // e.g. "[\"Yes\",\"No\"]"
      "outcomePrices": json_string,    // e.g. "[\"0.225\",\"0.775\"]"
      "clobTokenIds": json_string,     // e.g. "[\"...\",\"...\"]"
      "umaResolutionStatuses": json_string, // e.g. "[]" or "[\"proposed\"]"

      // Mixed numeric representations
      "volume": numeric_string,        // string containing a number
      "liquidity": numeric_string|undefined, // sometimes present as string

      "active": boolean,
      "closed": boolean,

      "marketMakerAddress": string,    // may be "" or an address

      "createdAt": iso_datetime,
      "updatedAt": iso_datetime,

      "closedTime": datetime_string|undefined, // "YYYY-MM-DD HH:mm:ss+00"

      "new": boolean,
      "featured": boolean,

      "submitted_by": string,          // address
      "archived": boolean,
      "resolvedBy": string,            // address
      "restricted": boolean,

      "groupItemTitle": string,
      "groupItemThreshold": numeric_string, // string number

      "questionID": string,            // hex string
      "umaEndDate": iso_datetime|undefined,

      "enableOrderBook": boolean,
      "orderPriceMinTickSize": float,
      "orderMinSize": float|integer,

      "umaResolutionStatus": string|undefined, // e.g. "resolved"

      "volumeNum": float,
      "liquidityNum": float|undefined,

      "endDateIso": iso_date|undefined,   // "YYYY-MM-DD"
      "startDateIso": iso_date|undefined, // "YYYY-MM-DD"
      "hasReviewedDates": boolean,

      "volume24hr": float|undefined,
      "volume1wk": float,
      "volume1mo": float,
      "volume1yr": float,

      "umaBond": numeric_string,
      "umaReward": numeric_string,

      "volume24hrClob": float|undefined,
      "volume1wkClob": float,
      "volume1moClob": float,
      "volume1yrClob": float,
      "volumeClob": float,

      "liquidityClob": float|undefined,

      "customLiveness": integer|undefined,

      "acceptingOrders": boolean,
      "acceptingOrdersTimestamp": iso_datetime,

      "negRisk": boolean,
      "negRiskRequestID": string|undefined,

      "ready": boolean,
      "funded": boolean,

      "cyom": boolean,
      "competitive": float|undefined,

      "pagerDutyNotificationEnabled": boolean,
      "approved": boolean,

      // Optional incentives section
      "clobRewards": [
        {
          "id": string,
          "conditionId": string,
          "assetAddress": string,      // address
          "rewardsAmount": float|integer,
          "rewardsDailyRate": float|integer,
          "startDate": iso_date,
          "endDate": iso_date
        }
        // ... more rewards with same structure
      ] | undefined,

      "rewardsMinSize": float|integer,
      "rewardsMaxSpread": float|integer,

      "spread": float,

      "automaticallyResolved": boolean|undefined,

      "oneHourPriceChange": float|undefined,
      "oneDayPriceChange": float|undefined,
      "oneWeekPriceChange": float|undefined,
      "oneMonthPriceChange": float|undefined,

      "lastTradePrice": float,
      "bestBid": float|undefined,
      "bestAsk": float,

      "automaticallyActive": boolean,
      "clearBookOnStart": boolean,

      "seriesColor": string,

      "showGmpSeries": boolean|undefined,
      "showGmpOutcome": boolean|undefined,

      "manualActivation": boolean,
      "negRiskOther": boolean,

      "pendingDeployment": boolean,
      "deploying": boolean,
      "deployingTimestamp": iso_datetime|undefined,

      "rfqEnabled": boolean,
      "holdingRewardsEnabled": boolean,
      "feesEnabled": boolean,
      "requiresTranslation": boolean
    }
    // ... more market objects with same structure
  ],

  "tags": [
    {
      "id": string,
      "label": string,
      "slug": string,

      "forceShow": boolean|undefined,
      "forceHide": boolean|undefined,

      "publishedAt": datetime_string|undefined, // sometimes present
      "updatedBy": integer|undefined,

      "createdAt": iso_datetime,
      "updatedAt": iso_datetime,

      "isCarousel": boolean|undefined,
      "requiresTranslation": boolean
    }
    // ... more tag objects with same structure
  ],

  // UI / behavior flags
  "cyom": boolean,
  "showAllOutcomes": boolean,
  "showMarketImages": boolean,
  "enableNegRisk": boolean,
  "automaticallyActive": boolean,
  "gmpChartMode": string,
  "negRiskAugmented": boolean,
  "cumulativeMarkets": boolean,
  "pendingDeployment": boolean,
  "deploying": boolean,
  "requiresTranslation": boolean
}
```