import { env } from '../config/env.js';
import { testDbConnection } from '../config/db.js';
import { resolveContractAddress } from './blockchainService.js';
import { checkIpfsHealth } from './ipfsService.js';

export async function getHealthStatus() {
  let database = { status: 'disconnected' };

  try {
    const info = await testDbConnection();
    database = {
      status: 'connected',
      name: info.database_name,
    };
  } catch (err) {
    database = {
      status: 'disconnected',
      error: env.nodeEnv === 'development' ? err.message : 'Database unreachable',
    };
  }

  const ipfs = await checkIpfsHealth();
  let contractAddress = '';
  try {
    contractAddress = resolveContractAddress();
  } catch {
    contractAddress = '';
  }

  const blockchain = {
    status:
      contractAddress && env.blockchainRpcUrl
        ? 'configured'
        : 'not_configured',
    network: env.blockchainNetwork,
    chainId: env.blockchainChainId,
    rpcConfigured: Boolean(env.blockchainRpcUrl),
    contractConfigured: Boolean(contractAddress),
  };

  return {
    status: 'ok',
    service: 'carbon-quest-backend',
    environment: env.nodeEnv,
    database,
    ipfs,
    blockchain,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}
