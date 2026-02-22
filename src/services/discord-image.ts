import { getLogger } from '../logger';
import { getDiscordBotClient } from './discord-bot';
import { getAppConfig } from './state';
import type { DiscordEmbedField } from './discord-info';

export interface ImageAttachment {
  filename: string;
  data: Buffer;
  contentType?: string;
}

export interface ImageEmbedPayload {
  title: string;
  description?: string;
  fields: DiscordEmbedField[];
  image: ImageAttachment;
}

export interface DiscordImageHandle {
  id: string;
  sentAt: number;
  payload: ImageEmbedPayload;
  channelId: string;
}

export interface DiscordImageService {
  sendImageEmbed(payload: ImageEmbedPayload): Promise<DiscordImageHandle>;
}

const defaultService: DiscordImageService = {
  async sendImageEmbed(payload: ImageEmbedPayload): Promise<DiscordImageHandle> {
    const app = getAppConfig();
    const channelId = app.system.rendering?.discord?.imageChannelId;
    const bot = getDiscordBotClient();
    const log = getLogger('discord-image', { channelId });

    const sent = await bot.send({
      channelId: channelId ?? '',
      embed: {
        title: payload.title,
        description: payload.description,
        fields: payload.fields,
        image: { url: `attachment://${payload.image.filename}` },
      },
      attachments: [{ filename: payload.image.filename, data: payload.image.data, contentType: payload.image.contentType }],
    });

    log.info('Image embed dispatched', 'discord-image-send', {
      title: payload.title,
      attachment: payload.image.filename,
    } as any);
    return {
      id: sent.id,
      sentAt: new Date(sent.timestamp).getTime(),
      payload,
      channelId: channelId ?? '',
    };
  },
};

let imageService: DiscordImageService | null = null;

export function setDiscordImageService(service: DiscordImageService | null) {
  imageService = service;
}

export function getDiscordImageService(): DiscordImageService {
  if (imageService) return imageService;
  imageService = defaultService;
  return imageService;
}
