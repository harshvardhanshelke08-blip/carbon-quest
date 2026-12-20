import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ethers } from 'ethers';
import { env } from '../config/env.js';
import AppError from '../utils/AppError.js';
import abiArtifact from '../contracts/CarbonQuestAbi.json' with { type: 'json' };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const CARBON_QUEST_ABI = abiArtifact.abi;

export function resolveContractAddress() {
  if (env.contractAddress) {
    if (!ethers.isAddress(env.contractAddress)) {
      throw new AppError(
        `Configured CARBON_QUEST_CONTRACT_ADDRESS "${env.contractAddress}" is not a valid Ethereum address.`,
        500
      );
    }
    return ethers.getAddress(env.contractAddress);
  }

  const deployedFile = path.resolve(__dirname, '../contracts/CarbonQuest.json');
  if (fs.existsSync(deployedFile)) {
    try {
      const data = JSON.parse(fs.readFileSync(deployedFile, 'utf8'));
      if (data?.contractAddress && ethers.isAddress(String(data.contractAddress).trim())) {
        return ethers.getAddress(String(data.contractAddress).trim());
      }
    } catch {
      // Ignore malformed file
    }
  }

  return '';
}

export async function getBlockchainStatus(adminWalletAddress = null) {
  let contractAddress = '';
  try {
    contractAddress = resolveContractAddress();
  } catch (err) {
    return {
      configured: false,
      connected: false,
      approvalReady: false,
      network: env.blockchainNetwork,
      expectedChainId: env.blockchainChainId,
      rpcConfigured: Boolean(env.blockchainRpcUrl),
      contractAddressConfigured: false,
      contractAddress: null,
      abiLoaded: Array.isArray(CARBON_QUEST_ABI) && CARBON_QUEST_ABI.length > 0,
      adminWallet: adminWalletAddress || null,
      adminWalletMatchesContractOwner: false,
      reason: err.message,
    };
  }

  const baseStatus = {
    configured: Boolean(env.blockchainRpcUrl && contractAddress),
    connected: false,
    approvalReady: false,
    network: env.blockchainNetwork,
    expectedChainId: env.blockchainChainId,
    rpcConfigured: Boolean(env.blockchainRpcUrl),
    contractAddressConfigured: Boolean(contractAddress),
    contractAddress: contractAddress || null,
    abiLoaded: Array.isArray(CARBON_QUEST_ABI) && CARBON_QUEST_ABI.length > 0,
    rpcChainId: null,
    contractBytecodePresent: false,
    contractOwner: null,
    certificateCount: null,
    adminWallet: adminWalletAddress || null,
    adminWalletMatchesContractOwner: false,
    reason: null,
  };

  if (!contractAddress) {
    return {
      ...baseStatus,
      reason:
        'CarbonQuest contract address is not configured. Deploy CarbonQuest to Sepolia and set CARBON_QUEST_CONTRACT_ADDRESS in backend/.env.',
    };
  }

  if (!env.blockchainRpcUrl) {
    return {
      ...baseStatus,
      reason:
        'Ethereum RPC URL is not configured (set BLOCKCHAIN_RPC_URL in backend/.env).',
    };
  }

  try {
    const provider = new ethers.JsonRpcProvider(env.blockchainRpcUrl);
    const network = await provider.getNetwork();
    const rpcChainId = Number(network.chainId);

    if (rpcChainId !== env.blockchainChainId) {
      return {
        ...baseStatus,
        rpcChainId,
        reason: `Chain ID mismatch: expected ${env.blockchainChainId}, RPC returned ${rpcChainId}.`,
      };
    }

    const code = await provider.getCode(contractAddress);
    if (!code || code === '0x') {
      return {
        ...baseStatus,
        rpcChainId,
        reason: `No smart contract bytecode exists at ${contractAddress} on chain ${rpcChainId}.`,
      };
    }

    const contract = new ethers.Contract(contractAddress, CARBON_QUEST_ABI, provider);
    const [contractOwner, certCount] = await Promise.all([
      contract.owner(),
      contract.certificateCount(),
    ]);

    const adminMatches =
      Boolean(adminWalletAddress) &&
      adminWalletAddress.trim().toLowerCase() === contractOwner.toLowerCase();

    return {
      ...baseStatus,
      connected: true,
      rpcChainId,
      contractBytecodePresent: true,
      contractOwner,
      certificateCount: Number(certCount),
      adminWalletMatchesContractOwner: adminMatches,
      approvalReady: adminMatches,
      reason: adminMatches
        ? 'Connected to CarbonQuest contract and verified admin wallet matches contract owner().'
        : `Connected to CarbonQuest contract (owner: ${contractOwner}), but logged-in admin wallet (${adminWalletAddress || 'Not set'}) does not match owner().`,
    };
  } catch (err) {
    const mapped = mapRpcError(err);
    return {
      ...baseStatus,
      reason: mapped.message,
    };
  }
}

export function computeActivityRef(activityId) {
  return ethers.keccak256(ethers.toUtf8Bytes(String(activityId)));
}

export async function checkActivityEligibilityOnChain(activityRef) {
  const { provider, contractAddress } = createRpcProvider();

  try {
    const network = await provider.getNetwork();
    const chainId = Number(network.chainId);
    if (chainId !== env.blockchainChainId) {
      throw new AppError(
        `RPC network chainId mismatch: expected ${env.blockchainChainId}, got ${chainId}.`,
        503
      );
    }

    const code = await provider.getCode(contractAddress);
    if (!code || code === '0x') {
      throw new AppError(
        `No CarbonQuest smart contract bytecode found at ${contractAddress} on chain ${chainId}.`,
        503
      );
    }

    const contract = new ethers.Contract(
      contractAddress,
      CARBON_QUEST_ABI,
      provider
    );
    const [contractOwner, alreadyUsed] = await Promise.all([
      contract.owner(),
      contract.usedActivityRefs(activityRef),
    ]);

    if (alreadyUsed) {
      throw new AppError(
        'This activity reference has already been recorded on the CarbonQuest smart contract (duplicate prevented).',
        409
      );
    }

    return { contractAddress, chainId, contractOwner };
  } catch (err) {
    throw mapRpcError(err);
  }
}

function createRpcProvider() {
  const rpcUrl = env.blockchainRpcUrl;
  const contractAddress = resolveContractAddress();

  if (!rpcUrl) {
    throw new AppError(
      'Blockchain verification RPC URL is not configured (set BLOCKCHAIN_RPC_URL in backend/.env).',
      503
    );
  }

  if (!contractAddress || !ethers.isAddress(contractAddress)) {
    throw new AppError(
      'CarbonQuest smart contract address is not configured (set CARBON_QUEST_CONTRACT_ADDRESS in backend/.env).',
      503
    );
  }

  return {
    provider: new ethers.JsonRpcProvider(rpcUrl),
    contractAddress,
  };
}

function mapRpcError(err) {
  if (err instanceof AppError) return err;
  const msg = String(err?.shortMessage || err?.message || '');
  if (
    err?.code === 'NETWORK_ERROR' ||
    err?.code === 'TIMEOUT' ||
    err?.code === 'SERVER_ERROR' ||
    /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|fetch failed|could not detect network/i.test(msg)
  ) {
    return new AppError(
      'Ethereum RPC node is currently unreachable. No database approval state was changed.',
      503
    );
  }
  return new AppError(`Ethereum RPC query failed: ${msg}`, 502);
}

export async function verifyActivityTransactionOnChain({
  txHash,
  expectedUserAddress,
  expectedIpfsCid,
  expectedCategory,
  expectedMetadataHash,
  expectedActivityRef,
}) {
  const { provider, contractAddress } = createRpcProvider();

  let network;
  let receipt;
  try {
    network = await provider.getNetwork();
    const chainId = Number(network.chainId);
    if (chainId !== env.blockchainChainId) {
      throw new AppError(
        `RPC network chainId mismatch: expected ${env.blockchainChainId}, got ${chainId}.`,
        503
      );
    }
    receipt = await provider.getTransactionReceipt(txHash);
  } catch (err) {
    throw mapRpcError(err);
  }

  const chainId = Number(network.chainId);

  if (!receipt) {
    return {
      txState: 'PENDING',
      txHash,
      chainId,
      contractAddress,
    };
  }

  if (receipt.status !== 1) {
    const revertedErr = new AppError(
      'On-chain transaction reverted (status=0). Activity remains unverified.',
      400
    );
    revertedErr.isRevertedOnChain = true;
    revertedErr.chainId = chainId;
    throw revertedErr;
  }

  // The top-level transaction may call an intermediary contract.
  // The actual CarbonQuest execution is verified below by checking:
  // 1. The authorized transaction sender.
  // 2. ActivityVerified emitted by the configured CarbonQuest contract.
  // 3. Every event field against the expected activity data.

  let contractOwner;
  try {
    const contract = new ethers.Contract(
      contractAddress,
      CARBON_QUEST_ABI,
      provider
    );
    contractOwner = await contract.owner();
  } catch (err) {
    throw mapRpcError(err);
  }

  if (!receipt.from || receipt.from.toLowerCase() !== contractOwner.toLowerCase()) {
    throw new AppError(
      `Transaction sender (${receipt.from}) is not the authorized CarbonQuest contract admin (${contractOwner}).`,
      403
    );
  }

  const iface = new ethers.Interface(CARBON_QUEST_ABI);
  let verifiedEvent = null;

  for (const log of receipt.logs) {
    if (!log.address || log.address.toLowerCase() !== contractAddress.toLowerCase()) {
      continue;
    }
    try {
      const parsed = iface.parseLog(log);
      if (parsed && parsed.name === 'ActivityVerified') {
        verifiedEvent = parsed;
        break;
      }
    } catch {
      // Ignore unrelated logs
    }
  }

  if (!verifiedEvent) {
    throw new AppError(
      'Expected ActivityVerified event was not emitted in this transaction.',
      400
    );
  }

  const {
    certificateId,
    userAddress,
    activityRef,
    ipfsCid,
    category,
    metadataHash,
    verifiedAt,
  } = verifiedEvent.args;

  if (!certificateId || certificateId <= 0n) {
    throw new AppError('Invalid certificateId in ActivityVerified event.', 400);
  }

  if (userAddress.toLowerCase() !== expectedUserAddress.toLowerCase()) {
    throw new AppError(
      `Event userAddress (${userAddress}) does not match contributor wallet (${expectedUserAddress}).`,
      400
    );
  }

  if (activityRef.toLowerCase() !== expectedActivityRef.toLowerCase()) {
    throw new AppError(
      'Event activityRef does not match this activity submission.',
      400
    );
  }

  if (ipfsCid !== expectedIpfsCid) {
    throw new AppError(
      'Event ipfsCid does not match the stored evidence CID.',
      400
    );
  }

  if (category !== expectedCategory) {
    throw new AppError(
      'Event category does not match the activity category.',
      400
    );
  }

  if (metadataHash.toLowerCase() !== expectedMetadataHash.toLowerCase()) {
    throw new AppError(
      'Event metadataHash does not match the stored activity metadata hash.',
      400
    );
  }

  return {
    txState: 'CONFIRMED',
    certificateId: Number(certificateId),
    verifiedAtUnix: Number(verifiedAt),
    txHash: receipt.hash,
    chainId,
    blockNumber: Number(receipt.blockNumber),
    gasUsed: receipt.gasUsed ? Number(receipt.gasUsed) : null,
    contractAddress,
    fromAddress: receipt.from,
  };
}

export async function readCertificateFromChain(onchainCertificateId) {
  const { provider, contractAddress } = createRpcProvider();

  try {
    const network = await provider.getNetwork();
    const chainId = Number(network.chainId);
    if (chainId !== env.blockchainChainId) {
      throw new AppError(
        `RPC network chainId mismatch: expected ${env.blockchainChainId}, got ${chainId}.`,
        503
      );
    }

    const contract = new ethers.Contract(
      contractAddress,
      CARBON_QUEST_ABI,
      provider
    );
    const cert = await contract.getCertificate(BigInt(onchainCertificateId));

    return {
      existsOnChain: true,
      chainId,
      contractAddress,
      certificateId: Number(cert.certificateId),
      userAddress: cert.userAddress,
      ipfsCid: cert.ipfsCid,
      category: cert.category,
      metadataHash: cert.metadataHash,
      activityRef: cert.activityRef,
      verifiedAtUnix: Number(cert.verifiedAt),
      verifiedBy: cert.verifiedBy,
    };
  } catch (err) {
    const msg = String(err?.reason || err?.shortMessage || err?.message || '');
    if (/Certificate does not exist/i.test(msg)) {
      return {
        existsOnChain: false,
        chainId: env.blockchainChainId,
        contractAddress,
        reason: 'Certificate does not exist on the CarbonQuest smart contract.',
      };
    }
    throw mapRpcError(err);
  }
}
