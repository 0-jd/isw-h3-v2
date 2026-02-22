import { getLogger } from '../logger';

export interface BetExecutionRequest {
  aoiID: string;
  layerID: string;
  markets: string[];
  sessionID: string;
  context?: Record<string, unknown>;
}

export interface BetExecutionService {
  execute(request: BetExecutionRequest): Promise<void>;
}

const defaultBetService: BetExecutionService = {
  async execute(request) {
    const log = getLogger('bet-service', {
      aoiID: request.aoiID,
      layerID: request.layerID,
      sessionID: request.sessionID,
    });
    log.info('Bet execution stub invoked', 'bet-service-stub', {
      markets: request.markets,
      context: request.context,
    } as any);
  },
};

// Allow optional injection of fully-fledged execution service
import { defaultBetExecutionService } from './bet-execution';

let betService: BetExecutionService | null = null;

export function setBetExecutionService(service: BetExecutionService | null) {
  betService = service;
}

export function getBetExecutionService(): BetExecutionService {
  if (betService) return betService;
  betService = defaultBetExecutionService;
  return betService;
}
