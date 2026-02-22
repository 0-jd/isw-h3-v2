 # poly-isw-v3

ArcGIS layer monitor that watches feature edits, evaluates Areas of Interest (AOIs) in H3 space, renders evidence images, and reports to Discord (with an optional bet-execution stub). A real Polymarket trading adapter can be enabled via env vars to place orders after Discord YES confirmations.

## Quick start
- `npm install`
- `npm run build` then `npm start` (or `npm run dev` for watch mode)
- Config lives in `config/`; AOI geometries live in `geoJSON/`. Copy and edit the sample JSON already in those folders.
- Tests: `npm test` (Vitest, includes rendering and Discord dry-run paths)

## Configuration sources
The service merges environment variables over `config/system.json`, then loads the other JSON files from the same directory (default `config/`).

### Environment variables (all optional)
- `LOG_LEVEL` – overrides `system.logLevel`.
- `CONFIG_DIR` – alternate config folder (default `config`).
- `H3_RESOLUTION` – integer > 0; overrides `system.h3Resolution`.
- `SPATIAL_REFERENCE` – WKID for ArcGIS queries; overrides `system.spatialReference`.
- `MAPTILER_API_KEY` – injects `rendering.tileProvider.type=maptiler` + `apiKey`.
- `TILE_PROVIDER_URL_TEMPLATE` – forces a generic tile provider URL template (e.g. `https://tile.openstreetmap.org/{z}/{x}/{y}.png`).
- `DISCORD_BOT_TOKEN` – bot token for embeds.
- `DISCORD_INFO_CHANNEL_ID`, `DISCORD_IMAGE_CHANNEL_ID`, `DISCORD_ALERT_CHANNEL_ID` – channel IDs for each embed type.

If no Discord token or channel IDs are present, the bot runs in dry-run mode and only logs. Map tiles fall back to a local grid if no key/template is available. If Polymarket trading env vars are missing, bet execution falls back to mock fills (no live orders).

## system.json (required)
File: `config/system.json`
- `h3Resolution` (number, required) – H3 resolution for AOI/candidate indexing.
- `spatialReference` (number, required) – WKID used in ArcGIS queries (`inSR`/`outSR`).
- `logLevel` (string, required) – logger level; overridden by `LOG_LEVEL`.
- `configDir` (string, required) – relative path to the config folder; overridden by `CONFIG_DIR`.
- `rendering` (optional):
  - `tileProvider`:
    - `type`: `maptiler` or `generic` (default `generic`).
    - `apiKey`: MapTiler API key (set automatically from `MAPTILER_API_KEY`).
    - `urlTemplate`: `{z}/{x}/{y}` template for generic tiles (settable via `TILE_PROVIDER_URL_TEMPLATE`).
    - `style`: MapTiler style name (for MapTiler) or background color (for generic grid fallback).
    - `tileSize`, `userAgent`: optional.
  - `image`:
    - `width`, `height` (defaults 1024x768).
    - `paddingRatio` (0–0.5, default 0.08) – expands the render frame.
    - `candidateStyle`, `nonCandidateStyle`, `aoiStyle`, `backgroundColor` – drawing overrides; merged with renderer defaults.
  - `discord`:
    - `botToken`, `infoChannelId`, `imageChannelId`, `alertChannelId`: required for real Discord sends; otherwise dry-run logging.
    - `dryRun`: boolean to force log-only sends even when IDs/token are set.

## layers.json (required)
File: `config/layers.json`
- `reqDefaults`: ArcGIS query defaults (validated but currently not injected into requests).
  - `generalize`, `maxAllowableOffset`, `geometryPrecision`, `returnZ`, `returnM`.
- `layers` (non-empty array):
  - `url` (must end with `/FeatureServer/{layerId}`).
  - `id` (unique string).
  - `payloads` (object, optional; reserved for future request overrides, currently unused).
  - `drawingInfo` (optional) – styling used when drawing non-triggering candidates from this layer.
- `layersGrp` (optional): map of group name → array of layer ids; enables AOIs to reference groups instead of individual layers. Validation ensures every member id exists and groups are non-empty.

## aoi.json (required)
File: `config/aoi.json`
- `defaults` (optional):
  - `captureThreshold` (0–1, default 0.8 if unspecified).
  - `drawingInfo` (fallback style for AOIs).
- `areas` (non-empty array):
  - `id` (unique), `name`.
  - `markets` (array of market ids or slugs; must match `markets.json` entries).
  - `geoFile` (filename under `geoJSON/`; must be Feature Polygon or MultiPolygon).
  - `triggerLayers` (optional array of layer ids) – AOI watches only these layers.
  - `triggerLayerGroups` (optional array of group names from `layersGrp`).
  - `captureThreshold` (optional per-AOI override).
  - `drawingInfo` (optional per-AOI override).

At load time each AOI geometry is read, a bbox is derived, and H3 index sets are precomputed. IDs and names must be unique; references to layers/groups are validated.

## markets.json (required)
File: `config/markets.json`
- `defaults` (optional):
  - `highestStake` – fallback USD budget for orders.
  - `maxBuyPricePerShare` – fallback price cap.
- `markets` (array):
  - `slug` (Polymarket slug), `id` (referenced by AOIs), `active` (boolean).
  - `outcomes` (optional record):
    - Keys are outcome labels (e.g., `default`); values may include `side` (`BUY`/`SELL` semantics), `share` (`YES`/`NO`), `assetId`, and per-outcome `highestStake` / `maxBuyPricePerShare`.

### Polymarket trading (optional)
- Set these env vars to enable real orders instead of mock fills:
  - `POLY_PRIVATE_KEY` – EOA private key (Polygon) that owns the Polymarket profile/funds.
  - `POLY_API_KEY`, `POLY_API_SECRET`, `POLY_API_PASSPHRASE` – Polymarket CLOB API credentials (Level 2).
  - `POLY_BUILDER_API_KEY` – optional builder key if required by your account.
- Each `markets.markets[*].outcomes[<label>].assetId` should contain the CLOB token id for that outcome (YES at index 0, NO at index 1). If absent, the first `clobTokenIds` returned by the markets API is used.
- When enabled and a Discord confirmation message starts with “yes”, the service subscribes to the CLOB websocket, builds sweep orders up to `maxBuyPricePerShare` and `highestStake`, signs orders in batches of 15 (FAK), and posts them to `https://clob.polymarket.com`.

## GeoJSON inputs
- Place AOI geometries in `geoJSON/`. Files must be GeoJSON `Feature` objects whose geometry is `Polygon` or `MultiPolygon`. Filenames must match `aoi.json` entries.

## Runtime notes
- Poll interval: 30s (`pipeline/poller.ts` constant).
- Discord: if `rendering.discord.dryRun` is true or tokens/IDs are missing, messages are logged only.
- Map tiles: MapTiler static API is used when `type=maptiler` and an API key is present; otherwise a single generic tile is fetched from `urlTemplate`, falling back to a local grid background on failure.
- Validation: duplicate layer/AOI ids or names are rejected; AOI references to unknown layers/groups throw on startup.

## Scripts
- `npm run build` – compile to `dist/`
- `npm start` – run compiled output
- `npm run dev` – TSX watch
- `npm test` / `npm test:watch` – Vitest suite (includes rendering + Discord dry-run)
