import { getLogger } from '../logger';
import { getAppConfig } from './state';
import type { DiscordEmbedPayload } from './discord-info';

type MessageComponent = unknown; // placeholder for future button support

interface SendOptions {
  channelId: string;
  embed: DiscordEmbedPayload;
  attachments?: Array<{ filename: string; data: Buffer; contentType?: string }>;
}

interface FetchMessagesOptions {
  channelId: string;
  after?: string;
  limit?: number;
}

interface DiscordMessage {
  id: string;
  author: { bot?: boolean };
  content: string;
  timestamp: string;
}

const DISCORD_API_BASE = 'https://discord.com/api/v10';

function buildHeaders(token: string) {
  return {
    Authorization: `Bot ${token}`,
  } as Record<string, string>;
}

function ensureConfig() {
  const app = getAppConfig();
  const discord = app.system.rendering?.discord;
  if (!discord?.botToken) {
    throw new Error('Discord bot token not configured');
  }
  return discord;
}

async function postJson(path: string, body: unknown, token: string) {
  const res = await fetch(`${DISCORD_API_BASE}${path}`, {
    method: 'POST',
    headers: {
      ...buildHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord API error ${res.status}: ${text}`);
  }
  return res.json();
}

async function postMultipart(path: string, form: FormData, token: string) {
  const res = await fetch(`${DISCORD_API_BASE}${path}`, {
    method: 'POST',
    headers: buildHeaders(token),
    body: form as any,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord API error ${res.status}: ${text}`);
  }
  return res.json();
}

async function getJson(path: string, token: string) {
  const res = await fetch(`${DISCORD_API_BASE}${path}`, {
    headers: buildHeaders(token),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord API error ${res.status}: ${text}`);
  }
  return res.json();
}

export class DiscordBotClient {
  private readonly token: string;
  private readonly dryRun: boolean;

  constructor(token: string, dryRun?: boolean) {
    this.token = token;
    this.dryRun = Boolean(dryRun);
  }

  async send(options: SendOptions): Promise<{ id: string; channelId: string; timestamp: string }> {
    const { channelId, embed, attachments } = options;
    const log = getLogger('discord-bot', { channelId });

    if (this.dryRun || !this.token || !channelId) {
      log.info('Discord send (dry-run)', 'discord-dry-send', {
        hasAttachment: Boolean(attachments?.length),
        title: embed.title,
      } as any);
      const fakeId = `${Date.now()}`;
      return { id: fakeId, channelId, timestamp: new Date().toISOString() };
    }

    try {
      if (attachments && attachments.length > 0) {
        const form = new FormData();
        form.append('payload_json', JSON.stringify({ embeds: [embed] }));
        attachments.forEach((file, idx) => {
          const blob = new Blob([file.data], { type: file.contentType ?? 'application/octet-stream' });
          form.append(`files[${idx}]`, blob, file.filename);
        });
        const json = await postMultipart(`/channels/${channelId}/messages`, form, this.token);
        return { id: json.id, channelId, timestamp: json.timestamp };
      }

      const json = await postJson(`/channels/${channelId}/messages`, { embeds: [embed] }, this.token);
      return { id: json.id, channelId, timestamp: json.timestamp };
    } catch (err) {
      log.error('Discord send failed', 'discord-send-error', { error: err } as any);
      throw err;
    }
  }

  async fetchMessages(options: FetchMessagesOptions): Promise<DiscordMessage[]> {
    const { channelId, after, limit = 50 } = options;
    const log = getLogger('discord-bot', { channelId });
    if (this.dryRun || !this.token || !channelId) {
      log.debug('Discord fetch messages skipped (dry-run)', 'discord-dry-fetch');
      return [];
    }

    const params = new URLSearchParams();
    params.set('limit', String(limit));
    if (after) params.set('after', after);

    const path = `/channels/${channelId}/messages?${params.toString()}`;
    try {
      const json = await getJson(path, this.token);
      return json as DiscordMessage[];
    } catch (err) {
      log.error('Fetch messages failed', 'discord-fetch-error', { error: err } as any);
      return [];
    }
  }
}

let cachedClient: DiscordBotClient | null = null;

export function getDiscordBotClient(): DiscordBotClient | null {
  if (cachedClient) return cachedClient;
  try {
    const discord = ensureConfig();
    cachedClient = new DiscordBotClient(discord.botToken!, discord.dryRun);
    return cachedClient;
  } catch (err) {
    const log = getLogger('discord-bot');
    log.warn('Discord bot client unavailable; using dry-run', 'discord-bot-missing', { error: err } as any);
    cachedClient = new DiscordBotClient('', true);
    return cachedClient;
  }
}
