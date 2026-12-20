import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const rawPort = Number(process.env.PORT || 5002);
if (!Number.isInteger(rawPort) || rawPort < 1 || rawPort > 65535) {
  throw new Error(`Invalid PORT environment value: "${process.env.PORT}"`);
}

const rawOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const databaseUrl = process.env.DATABASE_URL || '';
if (!databaseUrl) {
  throw new Error('Missing DATABASE_URL environment variable');
}

const jwtSecret = process.env.JWT_SECRET || '';
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be set and at least 32 characters long');
}

const bcryptSaltRounds = Number(process.env.BCRYPT_SALT_ROUNDS || 12);
if (!Number.isInteger(bcryptSaltRounds) || bcryptSaltRounds < 10 || bcryptSaltRounds > 14) {
  throw new Error('BCRYPT_SALT_ROUNDS must be an integer between 10 and 14');
}

const kuboApiUrl = (process.env.KUBO_API_URL || 'http://127.0.0.1:5001/api/v0').replace(/\/$/, '');
const ipfsTimeoutMs = Number(process.env.IPFS_TIMEOUT_MS || 15000);
if (!Number.isInteger(ipfsTimeoutMs) || ipfsTimeoutMs < 1000) {
  throw new Error('IPFS_TIMEOUT_MS must be an integer >= 1000');
}

const blockchainChainId = Number(process.env.BLOCKCHAIN_CHAIN_ID || 11155111);
if (!Number.isInteger(blockchainChainId) || blockchainChainId <= 0) {
  throw new Error('BLOCKCHAIN_CHAIN_ID must be a positive integer');
}

const rawContractAddress = (process.env.CARBON_QUEST_CONTRACT_ADDRESS || '').trim();
if (rawContractAddress && !/^0x[a-fA-F0-9]{40}$/.test(rawContractAddress)) {
  throw new Error(
    `Invalid CARBON_QUEST_CONTRACT_ADDRESS format: "${rawContractAddress}". Expected a 42-character Ethereum address.`
  );
}

const rawRpcUrl = (process.env.BLOCKCHAIN_RPC_URL || '').trim();
if (rawRpcUrl && !/^https?:\/\/.+/.test(rawRpcUrl)) {
  throw new Error(
    'Invalid BLOCKCHAIN_RPC_URL format. Expected an http:// or https:// RPC endpoint.'
  );
}

const rawDbSsl = (process.env.DB_SSL || '').trim().toLowerCase();
const dbSsl =
  rawDbSsl === 'true'
    ? true
    : rawDbSsl === 'false'
      ? false
      : databaseUrl.includes('-postgres.render.com') ||
        databaseUrl.includes('sslmode=require') ||
        databaseUrl.includes('ssl=true');

const pinataJwt = (process.env.PINATA_JWT || '').trim();
const ipfsProvider = (
  process.env.IPFS_PROVIDER || (pinataJwt ? 'pinata' : 'kubo')
)
  .trim()
  .toLowerCase();
if (!['kubo', 'pinata'].includes(ipfsProvider)) {
  throw new Error(
    `Invalid IPFS_PROVIDER "${ipfsProvider}". Expected "kubo" or "pinata".`
  );
}

const pinataGatewayDomain = (
  process.env.PINATA_GATEWAY_DOMAIN || 'gateway.pinata.cloud'
)
  .trim()
  .replace(/^https?:\/\//i, '')
  .replace(/\/.*$/, '');
const pinataGatewayToken = (process.env.PINATA_GATEWAY_TOKEN || '').trim();

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: rawPort,
  allowedOrigins: rawOrigins,
  databaseUrl,
  dbSsl,
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  bcryptSaltRounds,
  ipfsProvider,
  kuboApiUrl,
  pinataJwt,
  pinataGatewayDomain,
  pinataGatewayToken,
  ipfsTimeoutMs,
  blockchainNetwork: (process.env.BLOCKCHAIN_NETWORK || 'sepolia').trim(),
  blockchainChainId,
  blockchainRpcUrl: rawRpcUrl,
  contractAddress: rawContractAddress,
});
