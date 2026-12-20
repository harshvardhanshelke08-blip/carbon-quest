import { ethers } from 'ethers';
import carbonQuestAbiArtifact from '../contracts/CarbonQuestAbi.json' with { type: 'json' };

export const SEPOLIA_CHAIN_ID = Number(import.meta.env?.VITE_SEPOLIA_CHAIN_ID || 11155111);
export const SEPOLIA_CHAIN_ID_HEX = `0x${SEPOLIA_CHAIN_ID.toString(16)}`;
export const CARBON_QUEST_ABI = carbonQuestAbiArtifact.abi;

const SEPOLIA_NETWORK_PARAMS = {
  chainId: SEPOLIA_CHAIN_ID_HEX,
  chainName: 'Sepolia Testnet',
  nativeCurrency: {
    name: 'Sepolia ETH',
    symbol: 'ETH',
    decimals: 18,
  },
  rpcUrls: ['https://rpc.sepolia.org'],
  blockExplorerUrls: ['https://sepolia.etherscan.io'],
};

export function getConfiguredContractAddress() {
  return (import.meta.env?.VITE_CONTRACT_ADDRESS || '').trim();
}

export function getConfiguredAdminAddress() {
  return (import.meta.env?.VITE_ADMIN_WALLET_ADDRESS || '').trim();
}

export function getDefaultEthereum() {
  if (typeof window === 'undefined' || !window.ethereum) return null;
  if (Array.isArray(window.ethereum.providers)) {
    const metaMaskProvider = window.ethereum.providers.find((p) => p.isMetaMask);
    if (metaMaskProvider) return metaMaskProvider;
  }
  return window.ethereum;
}

export function isMetaMaskAvailable() {
  return Boolean(getDefaultEthereum());
}

export function isSepoliaChain(chainId) {
  return Number(chainId) === SEPOLIA_CHAIN_ID;
}

export function isAuthorizedAdminWallet(connectedAddress, adminAddress) {
  if (!connectedAddress || !adminAddress) return false;
  return connectedAddress.trim().toLowerCase() === adminAddress.trim().toLowerCase();
}

export function classifyWalletError(err) {
  if (!err) return 'Unknown wallet error occurred.';

  const code = err.code ?? err?.info?.error?.code;
  const msg = String(err.shortMessage || err.message || '');
  const deepMsg = `${msg} ${err?.info?.error?.message || ''} ${err?.data || ''}`;

  if (code === 4001 || code === 'ACTION_REJECTED' || /user rejected/i.test(msg)) {
    return 'Wallet request was rejected by the user in MetaMask.';
  }

  if (code === -32002) {
    return 'A MetaMask connection or signature request is already open. Please check MetaMask.';
  }

  if (
    code === 'INSUFFICIENT_FUNDS' ||
    /insufficient funds/i.test(deepMsg)
  ) {
    return 'Insufficient Sepolia ETH to pay transaction gas fees. Fund your wallet using an official Sepolia faucet.';
  }

  if (/out of gas|gas required exceeds allowance|intrinsic gas too low/i.test(deepMsg)) {
    return 'Transaction failed because it ran out of gas or exceeded the gas limit.';
  }

  if (/OwnableUnauthorizedAccount|0x118cdaa7/i.test(deepMsg)) {
    return 'Transaction blocked: connected wallet is not the authorized CarbonQuest admin wallet.';
  }

  if (/Unable to connect|Hardhat|31337|could not detect network|Failed to fetch/i.test(deepMsg)) {
    return 'MetaMask could not reach the selected network RPC. Switch MetaMask to Ethereum Sepolia (Chain ID 11155111).';
  }

  return msg || 'MetaMask operation failed.';
}

async function readWalletSnapshot(ethereumProvider, knownAccounts = null) {
  const accounts = Array.isArray(knownAccounts) && knownAccounts.length > 0
    ? knownAccounts
    : await ethereumProvider.request({ method: 'eth_accounts' });

  if (!Array.isArray(accounts) || accounts.length === 0) {
    return null;
  }

  const rawAddress = accounts[0];
  const address = ethers.getAddress(rawAddress);

  // Read chain ID directly from the wallet provider so offline RPCs (e.g. Hardhat Local) still report chainId cleanly
  const rawChainId = await ethereumProvider.request({ method: 'eth_chainId' });
  const chainId = typeof rawChainId === 'string' && rawChainId.startsWith('0x')
    ? parseInt(rawChainId, 16)
    : Number(rawChainId);
  const isSepolia = chainId === SEPOLIA_CHAIN_ID;

  let balanceWei = '0';
  let balanceEth = '0.0000';
  let networkVerified = false;
  let rpcError = null;

  try {
    const provider = new ethers.BrowserProvider(ethereumProvider);
    const bal = await provider.getBalance(address);
    balanceWei = bal.toString();
    balanceEth = Number(ethers.formatEther(bal)).toFixed(4);
    networkVerified = isSepolia;
  } catch (err) {
    rpcError = classifyWalletError(err);
    networkVerified = false;
  }

  const networkName =
    chainId === SEPOLIA_CHAIN_ID
      ? 'Ethereum Sepolia'
      : chainId === 31337
        ? 'Hardhat Local'
        : chainId === 1
          ? 'Ethereum Mainnet'
          : `Chain #${chainId}`;

  return {
    address,
    chainId,
    networkName,
    isSepolia,
    networkVerified,
    rpcError,
    balanceWei,
    balanceEth,
  };
}

export async function connectMetaMaskWallet(ethereum = getDefaultEthereum()) {
  if (!ethereum) {
    throw new Error('MetaMask is not detected. Please install the MetaMask browser extension.');
  }

  try {
    const accounts = await ethereum.request({ method: 'eth_requestAccounts' });
    const snapshot = await readWalletSnapshot(ethereum, accounts);
    if (!snapshot) {
      throw new Error('No MetaMask accounts were authorized.');
    }
    return snapshot;
  } catch (err) {
    throw new Error(classifyWalletError(err));
  }
}

export async function readConnectedWallet(ethereum = getDefaultEthereum()) {
  if (!ethereum) return null;

  try {
    const accounts = await ethereum.request({ method: 'eth_accounts' });
    if (!Array.isArray(accounts) || accounts.length === 0) {
      return null;
    }
    return await readWalletSnapshot(ethereum, accounts);
  } catch {
    return null;
  }
}

export async function switchToSepoliaNetwork(ethereum = getDefaultEthereum()) {
  if (!ethereum) {
    throw new Error('MetaMask is not detected.');
  }

  try {
    await ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
    });
    return await readWalletSnapshot(ethereum);
  } catch (err) {
    const code = err?.code ?? err?.data?.originalError?.code;
    if (code === 4902) {
      try {
        await ethereum.request({
          method: 'wallet_addEthereumChain',
          params: [SEPOLIA_NETWORK_PARAMS],
        });
        return await readWalletSnapshot(ethereum);
      } catch (addErr) {
        throw new Error(classifyWalletError(addErr));
      }
    }
    throw new Error(classifyWalletError(err));
  }
}

export async function verifyAdminApprovalPrerequisites({
  wallet,
  expectedAdminAddress,
  ethereum = getDefaultEthereum(),
  contractAddress = getConfiguredContractAddress(),
}) {
  if (!wallet?.address) {
    throw new Error('Please connect MetaMask before executing a blockchain approval.');
  }

  if (!isSepoliaChain(wallet.chainId)) {
    throw new Error(
      `Wrong network detected (chainId ${wallet.chainId}). Switch MetaMask to Ethereum Sepolia (${SEPOLIA_CHAIN_ID}).`
    );
  }

  if (wallet.networkVerified === false) {
    throw new Error(
      wallet.rpcError ||
        'MetaMask could not verify the Ethereum Sepolia RPC connection. Check MetaMask network settings and retry.'
    );
  }

  if (expectedAdminAddress && !isAuthorizedAdminWallet(wallet.address, expectedAdminAddress)) {
    throw new Error(
      `Unauthorized wallet (${wallet.address}). Only the authorized Admin wallet (${expectedAdminAddress}) can execute on-chain approval.`
    );
  }

  if (contractAddress && ethereum) {
    const provider = new ethers.BrowserProvider(ethereum);
    const code = await provider.getCode(contractAddress);
    if (!code || code === '0x') {
      throw new Error(
        `No CarbonQuest smart contract is deployed at ${contractAddress} on Ethereum Sepolia (${SEPOLIA_CHAIN_ID}).`
      );
    }
    const readContract = new ethers.Contract(contractAddress, CARBON_QUEST_ABI, provider);
    const onChainOwner = await readContract.owner();
    if (!isAuthorizedAdminWallet(wallet.address, onChainOwner)) {
      throw new Error(
        `Unauthorized wallet (${wallet.address}). Smart contract owner is ${onChainOwner}.`
      );
    }
  }

  if (BigInt(wallet.balanceWei || '0') === 0n) {
    throw new Error(
      'Insufficient Sepolia ETH (0.0000 ETH) to pay gas fees. Fund your admin wallet from a Sepolia faucet.'
    );
  }

  return true;
}

export async function sendAdminVerificationTx({
  ethereum = getDefaultEthereum(),
  contractAddress,
  expectedAdminAddress,
  userAddress,
  ipfsCid,
  category,
  metadataHash,
  activityRef,
  onTxBroadcast,
  onStatus,
}) {
  const report = (state, message, extra = {}) => {
    if (typeof onStatus === 'function') {
      onStatus({ state, message, ...extra });
    }
  };

  if (!ethereum) {
    const msg = 'MetaMask is not detected.';
    report('failed', msg);
    throw new Error(msg);
  }

  if (!contractAddress) {
    const msg = 'CarbonQuest contract address is not configured. Set VITE_CONTRACT_ADDRESS in frontend/.env.';
    report('failed', msg);
    throw new Error(msg);
  }

  let broadcastTxHash = null;
  try {
    report('checking_network', 'Checking MetaMask wallet and Sepolia network...');
    const wallet = await readWalletSnapshot(ethereum);

    await verifyAdminApprovalPrerequisites({
      wallet,
      expectedAdminAddress,
      ethereum,
      contractAddress,
    });

    report('awaiting_signature', 'Waiting for Admin MetaMask signature...');
    const provider = new ethers.BrowserProvider(ethereum);
    const signer = await provider.getSigner();
    const contract = new ethers.Contract(contractAddress, CARBON_QUEST_ABI, signer);

    const tx = await contract.recordVerifiedActivity(
      userAddress,
      ipfsCid,
      category,
      metadataHash,
      activityRef
    );
    broadcastTxHash = tx.hash;

    if (typeof onTxBroadcast === 'function') {
      await onTxBroadcast(tx.hash);
    }

    report('pending_confirmation', 'Transaction submitted. Waiting for Sepolia confirmation...', {
      txHash: tx.hash,
    });

    const receipt = await tx.wait(1);
    if (!receipt || receipt.status !== 1) {
      throw new Error('Transaction reverted on-chain.');
    }

    report('confirmed', 'Transaction confirmed on Ethereum Sepolia.', {
      txHash: tx.hash,
      blockNumber: receipt.blockNumber,
    });

    return { txHash: tx.hash, receipt };
  } catch (err) {
    const friendly = classifyWalletError(err);
    const isRejected =
      friendly.includes('rejected by the user') || err?.code === 4001;
    report(isRejected ? 'rejected' : 'failed', friendly, {
      ...(broadcastTxHash ? { txHash: broadcastTxHash } : {}),
    });
    const outErr = new Error(friendly);
    if (broadcastTxHash) {
      outErr.txHash = broadcastTxHash;
    }
    throw outErr;
  }
}

export function subscribeMetaMaskEvents(
  { onAccountsChanged, onChainChanged },
  ethereum = getDefaultEthereum()
) {
  if (!ethereum || typeof ethereum.on !== 'function') {
    return () => {};
  }

  const handleAccounts = (accounts) => {
    if (typeof onAccountsChanged === 'function') {
      onAccountsChanged(accounts);
    }
  };

  const handleChain = (chainHex) => {
    if (typeof onChainChanged === 'function') {
      onChainChanged(parseInt(chainHex, 16));
    }
  };

  ethereum.on('accountsChanged', handleAccounts);
  ethereum.on('chainChanged', handleChain);

  return () => {
    if (typeof ethereum.removeListener === 'function') {
      ethereum.removeListener('accountsChanged', handleAccounts);
      ethereum.removeListener('chainChanged', handleChain);
    }
  };
}
