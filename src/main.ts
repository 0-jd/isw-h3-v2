import { initLogger, getLogger } from './logger';
import { loadAppConfig } from './config/loaders';
import { buildPrecomputedState } from './services/precompute';
import { setAppConfig, setPrecomputedState } from './services/state';

async function bootstrap() {
  initLogger('info');
  const log = getLogger('main');
  log.info('Starting service bootstrap', 'startup');

  const appConfig = await loadAppConfig();
  initLogger(appConfig.system.logLevel);
  setAppConfig(appConfig);

  const precomputed = buildPrecomputedState(appConfig.aois, appConfig.system.h3Resolution);
  setPrecomputedState(precomputed);

  log.info('Startup complete', 'ready', {
    layers: appConfig.layerState.length,
    aois: appConfig.aois.length,
    h3Resolution: appConfig.system.h3Resolution,
  } as any);
}

function setupShutdown() {
  const log = getLogger('shutdown');
  const handle = (signal: NodeJS.Signals) => {
    log.warn('Received shutdown signal', 'shutdown', { signal } as any);
    process.exit(0);
  };
  process.on('SIGINT', handle);
  process.on('SIGTERM', handle);
}

bootstrap()
  .then(() => setupShutdown())
  .catch((err) => {
    const log = getLogger('main');
    log.error('Bootstrap failed', 'startup-error', { error: err } as any);
    process.exit(1);
  });
