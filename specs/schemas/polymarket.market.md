https://gamma-api.polymarket.com/markets?slug={market-slug}

```json
[
  {
    // Market object — NOTE: this one embeds an "events" array (parent group objects)
    "id": string,
    "question": string,
    "conditionId": string,          // hex string
    "slug": string,
    "resolutionSource": string,

    "endDate": iso_datetime,        // string
    "startDate": iso_datetime,      // string

    "image": url_string,
    "icon": url_string,
    "description": string,

    // These are JSON-encoded strings in your payload
    "outcomes": json_string,        // e.g. "[\"Yes\",\"No\"]"
    "outcomePrices": json_string,   // e.g. "[\"0\",\"1\"]"
    "clobTokenIds": json_string,    // e.g. "[\"...\",\"...\"]"
    "umaResolutionStatuses": json_string, // e.g. "[\"proposed\"]"

    "volume": numeric_string,       // e.g. "820505.02216"

    "active": boolean,
    "closed": boolean,

    "marketMakerAddress": string,   // "" or address

    "createdAt": iso_datetime,
    "updatedAt": iso_datetime,
    "closedTime": datetime_string,  // "YYYY-MM-DD HH:mm:ss+00"

    "new": boolean,
    "featured": boolean,
    "submitted_by": string,         // address
    "archived": boolean,
    "resolvedBy": string,           // address
    "restricted": boolean,

    "groupItemTitle": string,
    "groupItemThreshold": numeric_string,

    "questionID": string,           // hex string
    "umaEndDate": iso_datetime,

    "enableOrderBook": boolean,
    "orderPriceMinTickSize": float,
    "orderMinSize": float|integer,

    "umaResolutionStatus": string,  // e.g. "resolved"

    // Numeric duplicates (string vs number)
    "volumeNum": float,

    "endDateIso": iso_date,         // "YYYY-MM-DD"
    "startDateIso": iso_date,       // "YYYY-MM-DD"
    "hasReviewedDates": boolean,

    "volume1wk": float,
    "volume1mo": float,
    "volume1yr": float,

    "umaBond": numeric_string,
    "umaReward": numeric_string,

    "volume1wkClob": float,
    "volume1moClob": float,
    "volume1yrClob": float,
    "volumeClob": float,

    "acceptingOrders": boolean,
    "negRisk": boolean,
    "negRiskRequestID": string,

    // This response variant includes a parent "events" array
    "events": [
      {
        // Event (group / parent) object — same shape you had earlier
        "id": string,
        "ticker": string,
        "slug": string,
        "title": string,
        "description": string,
        "resolutionSource": string,

        "startDate": iso_datetime,
        "creationDate": iso_datetime,
        "endDate": iso_datetime,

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

        // UI flags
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
      // ... more events with same structure (if present)
    ],

    "ready": boolean,
    "funded": boolean,
    "acceptingOrdersTimestamp": iso_datetime,

    "cyom": boolean,
    "pagerDutyNotificationEnabled": boolean,
    "approved": boolean,

    "rewardsMinSize": float|integer,
    "rewardsMaxSpread": float|integer,

    "spread": float,
    "automaticallyResolved": boolean,

    "oneDayPriceChange": float,
    "oneWeekPriceChange": float,
    "oneMonthPriceChange": float,

    "lastTradePrice": float,
    "bestAsk": float,

    "automaticallyActive": boolean,
    "clearBookOnStart": boolean,

    "seriesColor": string,

    "showGmpSeries": boolean,
    "showGmpOutcome": boolean,
    "manualActivation": boolean,

    "negRiskOther": boolean,

    "pendingDeployment": boolean,
    "deploying": boolean,
    "deployingTimestamp": iso_datetime,

    "rfqEnabled": boolean,
    "holdingRewardsEnabled": boolean,
    "feesEnabled": boolean,
    "requiresTranslation": boolean

    // ... if more fields appear later, they typically follow the same boolean/number/string patterns above
  }
  // ... more market objects with same structure
]
```