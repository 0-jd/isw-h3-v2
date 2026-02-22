import { getLogger } from '../logger';
import { getAppConfig } from './state';
import { getDiscordBotClient } from './discord-bot';

export type ConfirmationStatus = 'yes' | 'no' | 'timeout';

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordEmbedPayload {
  title: string;
  description?: string;
  fields?: DiscordEmbedField[];
  footer?: string;
  timestamp?: string;
  image?: { url: string };
}

export interface DiscordMessageHandle {
  id: string;
  sentAt: number;
  embed: DiscordEmbedPayload;
  includeConfirmation: boolean;
  channelId: string;
}

export interface SendOptions {
  includeConfirmationButtons?: boolean;
}

export interface ConfirmationResult {
  status: ConfirmationStatus;
  respondedAt: number;
  userId?: string;
}

export interface DiscordInfoService {
  sendInfoEmbed(embed: DiscordEmbedPayload, options?: SendOptions): Promise<DiscordMessageHandle>;
  awaitConfirmation(handle: DiscordMessageHandle, timeoutMs: number): Promise<ConfirmationResult>;
  sendFollowup(handle: DiscordMessageHandle, content: string): Promise<void>;
}

const DEFAULT_TIMEOUT_RESULT: ConfirmationResult = {
  status: 'timeout',
  respondedAt: Date.now(),
};

const defaultService: DiscordInfoService = {
  async sendInfoEmbed(embed, options) {
    const app = getAppConfig();
    const channelId = app.system.rendering?.discord?.infoChannelId;
    const bot = getDiscordBotClient();
    const includeConfirmation = Boolean(options?.includeConfirmationButtons);
    const log = getLogger('discord-info', { channelId });

    const sent = await bot.send({
      channelId: channelId ?? '',
      embed,
    });

    log.info('Info embed dispatched', 'discord-info-send', {
      title: embed.title,
      includeConfirmation,
      channelId,
    } as any);

    return {
      id: sent.id,
      sentAt: new Date(sent.timestamp).getTime(),
      embed,
      includeConfirmation,
      channelId: channelId ?? '',
    };
  },
  async awaitConfirmation(handle, timeoutMs) {
    const log = getLogger('discord-info', { messageId: handle.id, channelId: handle.channelId });
    if (!handle.includeConfirmation) {
      return { status: 'no', respondedAt: Date.now() };
    }

    const bot = getDiscordBotClient();
    const start = Date.now();
    let lastChecked = handle.id;

    while (Date.now() - start < timeoutMs) {
      const messages = await bot.fetchMessages({ channelId: handle.channelId, after: lastChecked, limit: 20 });
      for (const msg of messages) {
        if (msg.author?.bot) continue;
        const content = msg.content?.trim().toLowerCase();
        if (content.startsWith('yes')) {
          return { status: 'yes', respondedAt: Date.now(), userId: 'user' };
        }
        if (content.startsWith('no')) {
          return { status: 'no', respondedAt: Date.now(), userId: 'user' };
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 3000));
      if (messages.length > 0) {
        lastChecked = messages[0].id;
      }
    }

    log.info('Confirmation timed out', 'discord-info-timeout', { timeoutMs } as any);
    return { ...DEFAULT_TIMEOUT_RESULT, respondedAt: Date.now() };
  },
  async sendFollowup(handle, content) {
    const bot = getDiscordBotClient();
    const log = getLogger('discord-info', { messageId: handle.id, channelId: handle.channelId });
    try {
      await bot.send({
        channelId: handle.channelId,
        embed: {
          title: 'Follow-up',
          description: content,
        },
      });
      log.info('Follow-up message dispatched', 'discord-info-followup', { content } as any);
    } catch (err) {
      log.error('Follow-up message failed', 'discord-info-followup-error', { error: err } as any);
    }
  },
};

let infoService: DiscordInfoService | null = null;

export function setDiscordInfoService(service: DiscordInfoService | null) {
  infoService = service;
}

export function getDiscordInfoService(): DiscordInfoService {
  if (infoService) return infoService;
  infoService = defaultService;
  return infoService;
}
