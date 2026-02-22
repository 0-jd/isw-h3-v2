import { Logger as VantaLogger } from 'vanta-logger';

let baseLogger: VantaLogger | null = null;

export const SERVICE_NAME = 'poly-isw-v3';

export function initLogger(level: string): VantaLogger {
  if (baseLogger) return baseLogger;
  baseLogger = new VantaLogger({
    service: SERVICE_NAME,
    transports: {
      console: {
        enabled: true,
        level: level as any,
        entries: 'default',
        colorize: true,
      },
    },
  });
  return baseLogger;
}

export type ScopedLogger = ReturnType<VantaLogger['createLogger']>;

export function getLogger(scope: string, context?: Record<string, unknown>): ScopedLogger {
  if (!baseLogger) {
    initLogger('info');
  }
  const scoped = baseLogger!.createLogger(scope);
  if (!context) return scoped;

  const wrapLevel =
    (level: keyof ScopedLogger) =>
    (message: string, identifier: string, entries?: Record<string, unknown>) =>
      (scoped as any)[level](message, identifier, { ...context, ...entries });

  return {
    debug: wrapLevel('debug'),
    info: wrapLevel('info'),
    warn: wrapLevel('warn'),
    error: wrapLevel('error'),
  } as ScopedLogger;
}

export function createSessionID(): string {
  if (!baseLogger) {
    initLogger('info');
  }
  return VantaLogger.createSessionID();
}
