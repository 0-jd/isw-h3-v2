import { getLogger } from '../logger';
import { getDiscordBotClient } from './discord-bot';
import { getAppConfig } from './state';
import type { DiscordEmbedPayload } from './discord-info';

export interface DiscordAlertService {
  sendAlert(embed: DiscordEmbedPayload): Promise<void>;
}

const defaultService: DiscordAlertService = {
  async sendAlert(embed: DiscordEmbedPayload) {
    const app = getAppConfig();
    const channelId = app.system.rendering?.discord?.alertChannelId;
    const bot = getDiscordBotClient();
    const log = getLogger('discord-alert', { channelId });

    try {
      await bot.send({ channelId: channelId ?? '', embed });
      log.info('Alert embed dispatched', 'discord-alert-send', { title: embed.title } as any);
    } catch (err) {
      log.error('Alert send failed', 'discord-alert-error', { error: err } as any);
    }
  },
};

let alertService: DiscordAlertService | null = null;

export function setDiscordAlertService(service: DiscordAlertService | null) {
  alertService = service;
}

export function getDiscordAlertService(): DiscordAlertService {
  if (alertService) return alertService;
  alertService = defaultService;
  return alertService;
}
