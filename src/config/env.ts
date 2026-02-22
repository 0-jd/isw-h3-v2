import { z } from 'zod';

export interface EnvConfig {
  logLevel?: string;
  configDir?: string;
  h3Resolution?: number;
  spatialReference?: number;
  mapTilerKey?: string;
  discordBotToken?: string;
  infoChannelId?: string;
  imageChannelId?: string;
  alertChannelId?: string;
  tileUrlTemplate?: string;
}

const envSchema = z.object({
  LOG_LEVEL: z.string().optional(),
  CONFIG_DIR: z.string().optional(),
  H3_RESOLUTION: z.coerce.number().int().positive().optional(),
  SPATIAL_REFERENCE: z.coerce.number().int().positive().optional(),
  MAPTILER_API_KEY: z.string().optional(),
  DISCORD_BOT_TOKEN: z.string().optional(),
  DISCORD_INFO_CHANNEL_ID: z.string().optional(),
  DISCORD_IMAGE_CHANNEL_ID: z.string().optional(),
  DISCORD_ALERT_CHANNEL_ID: z.string().optional(),
  TILE_PROVIDER_URL_TEMPLATE: z.string().optional(),
});

export function loadEnvConfig(env: NodeJS.ProcessEnv = process.env): EnvConfig {
  const parsed = envSchema.parse(env);
  return {
    logLevel: parsed.LOG_LEVEL,
    configDir: parsed.CONFIG_DIR,
    h3Resolution: parsed.H3_RESOLUTION,
    spatialReference: parsed.SPATIAL_REFERENCE,
    mapTilerKey: parsed.MAPTILER_API_KEY,
    discordBotToken: parsed.DISCORD_BOT_TOKEN,
    infoChannelId: parsed.DISCORD_INFO_CHANNEL_ID,
    imageChannelId: parsed.DISCORD_IMAGE_CHANNEL_ID,
    alertChannelId: parsed.DISCORD_ALERT_CHANNEL_ID,
    tileUrlTemplate: parsed.TILE_PROVIDER_URL_TEMPLATE,
  };
}
