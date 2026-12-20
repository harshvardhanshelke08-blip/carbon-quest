import { useCallback, useEffect, useState } from 'react';
import {
  connectMetaMaskWallet,
  getConfiguredAdminAddress,
  isAuthorizedAdminWallet,
  isMetaMaskAvailable,
  readConnectedWallet,
  SEPOLIA_CHAIN_ID,
  subscribeMetaMaskEvents,
  switchToSepoliaNetwork,
  verifyAdminApprovalPrerequisites,
} from '../services/walletService';
import { shortenAddress } from '../utils/constants';

const WALLET_DISCONNECTED_KEY = 'carbon_quest_wallet_disconnected';

function getConnectionStatusInfo({ busy, wallet }) {
  if (busy && !wallet) {
    return {
      key: 'connecting',
      label: 'Connecting',
      badgeClass: 'badge-info',
    };
  }
  if (!wallet?.address) {
    return {
      key: 'not_connected',
      label: 'Not Connected',
      badgeClass: 'badge-pending',
    };
  }
  if (!wallet.isSepolia || !wallet.networkVerified) {
    return {
      key: 'wrong_network',
      label: 'Wrong Network',
      badgeClass: 'badge-rejected',
    };
  }
  return {
    key: 'connected',
    label: 'Connected',
    badgeClass: 'badge-approved',
  };
}

export default function WalletPanel({
  mode = 'user',
  expectedAdminAddress = '',
  onWalletChange,
}) {
  const [metaMaskPresent] = useState(() => isMetaMaskAvailable());
  const [wallet, setWallet] = useState(null);
  const [busy, setBusy] = useState(false);
  const [walletError, setWalletError] = useState('');
  const [txStatus, setTxStatus] = useState(null);

  const adminTarget = expectedAdminAddress || getConfiguredAdminAddress();
  const statusInfo = getConnectionStatusInfo({ busy, wallet });

  const updateWalletState = useCallback(
    (nextWallet) => {
      setWallet(nextWallet);
      if (typeof onWalletChange === 'function') {
        onWalletChange(nextWallet);
      }
    },
    [onWalletChange]
  );

  const refreshWallet = useCallback(async () => {
    if (!isMetaMaskAvailable()) return;
    if (sessionStorage.getItem(WALLET_DISCONNECTED_KEY) === 'true') {
      updateWalletState(null);
      return;
    }
    const snapshot = await readConnectedWallet();
    updateWalletState(snapshot);
  }, [updateWalletState]);

  useEffect(() => {
    refreshWallet();

    const unsubscribe = subscribeMetaMaskEvents({
      onAccountsChanged: async (accounts) => {
        setWalletError('');
        setTxStatus(null);
        if (!accounts || accounts.length === 0) {
          updateWalletState(null);
          return;
        }
        if (sessionStorage.getItem(WALLET_DISCONNECTED_KEY) === 'true') {
          return;
        }
        const snapshot = await readConnectedWallet();
        updateWalletState(snapshot);
      },
      onChainChanged: async () => {
        setWalletError('');
        setTxStatus(null);
        if (sessionStorage.getItem(WALLET_DISCONNECTED_KEY) === 'true') {
          return;
        }
        const snapshot = await readConnectedWallet();
        updateWalletState(snapshot);
      },
    });

    return unsubscribe;
  }, [refreshWallet, updateWalletState]);

  const handleConnect = async () => {
    setBusy(true);
    setWalletError('');
    setTxStatus(null);
    try {
      sessionStorage.removeItem(WALLET_DISCONNECTED_KEY);
      const snapshot = await connectMetaMaskWallet();
      updateWalletState(snapshot);
    } catch (err) {
      setWalletError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = () => {
    sessionStorage.setItem(WALLET_DISCONNECTED_KEY, 'true');
    setWalletError('');
    setTxStatus(null);
    updateWalletState(null);
  };

  const handleSwitchSepolia = async () => {
    setBusy(true);
    setWalletError('');
    try {
      const snapshot = await switchToSepoliaNetwork();
      updateWalletState(snapshot);
    } catch (err) {
      setWalletError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyAdminReadiness = async () => {
    setWalletError('');
    setTxStatus({
      state: 'checking_network',
      message: 'Checking Sepolia network, admin wallet authorization, and ETH balance...',
    });

    try {
      await verifyAdminApprovalPrerequisites({
        wallet,
        expectedAdminAddress: adminTarget,
      });
      setTxStatus({
        state: 'confirmed',
        message:
          'Authorized Admin wallet verified on Sepolia with sufficient ETH. Ready for on-chain approvals.',
      });
    } catch (err) {
      setTxStatus({
        state: 'failed',
        message: err.message,
      });
    }
  };

  const isAdminWalletMatch =
    mode === 'admin' &&
    wallet?.address &&
    adminTarget &&
    isAuthorizedAdminWallet(wallet.address, adminTarget);

  const hasZeroEth =
    wallet &&
    wallet.networkVerified &&
    BigInt(wallet.balanceWei || '0') === 0n;

  return (
    <div className="card" style={{ marginBottom: '1.5rem' }}>
      <div className="card-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <h2 className="card-title">
              {mode === 'admin' ? 'Admin MetaMask Wallet (Sepolia)' : 'MetaMask Wallet Connection'}
            </h2>
            <span className={`badge ${statusInfo.badgeClass}`} data-testid="wallet-connection-state">
              {statusInfo.label}
            </span>
          </div>
          <p className="page-subtitle">
            {mode === 'admin'
              ? `Only the authorized Admin wallet on Ethereum Sepolia (Chain ID ${SEPOLIA_CHAIN_ID}) can execute blockchain approvals.`
              : `Connect your MetaMask wallet on Ethereum Sepolia (Chain ID ${SEPOLIA_CHAIN_ID}) to link your contributor address.`}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {wallet ? (
            <>
              {(!wallet.isSepolia || !wallet.networkVerified) && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={handleSwitchSepolia}
                >
                  {busy ? 'Switching...' : 'Switch to Sepolia'}
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleDisconnect}
              >
                Disconnect Wallet
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy || !metaMaskPresent}
              onClick={handleConnect}
            >
              {busy ? 'Connecting...' : 'Connect MetaMask'}
            </button>
          )}
        </div>
      </div>

      {!metaMaskPresent && (
        <div className="alert alert-warning">
          MetaMask browser extension was not detected. Install MetaMask and refresh this page to connect your wallet.
        </div>
      )}

      {walletError && (
        <div className="alert alert-warning" style={{ marginBottom: '0.85rem' }}>
          {walletError}
        </div>
      )}

      {wallet ? (
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.6rem',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.85rem 1rem',
              borderRadius: 'var(--cq-radius-sm)',
              background: statusInfo.key === 'connected' ? 'var(--cq-green-50)' : '#fffbeb',
              border: '1px solid var(--cq-border)',
            }}
          >
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--cq-text-light)', fontWeight: 600 }}>
                {statusInfo.key === 'connected'
                  ? `Connected Address (${shortenAddress(wallet.address)})`
                  : `Detected Account (${shortenAddress(wallet.address)}) — Network Verification Pending`}
              </div>
              <div className="mono mono-break" style={{ fontWeight: 700, color: 'var(--cq-green-950)' }}>
                {wallet.address}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <span className={`badge ${statusInfo.key === 'connected' ? 'badge-approved' : 'badge-pending'}`}>
                {wallet.isSepolia && wallet.networkVerified
                  ? `Ethereum Sepolia (${wallet.chainId})`
                  : `${wallet.networkName} (${wallet.chainId})`}
              </span>
              <span className="badge badge-info mono">
                {wallet.networkVerified ? `${wallet.balanceEth} ETH` : 'RPC Offline'}
              </span>
            </div>
          </div>

          {!wallet.isSepolia && (
            <div className="alert alert-warning">
              <strong>Wrong Network ({wallet.networkName} · Chain ID {wallet.chainId}):</strong>{' '}
              Carbon Quest uses Ethereum Sepolia (Chain ID {SEPOLIA_CHAIN_ID}). Click{' '}
              <strong>Switch to Sepolia</strong> above, or open MetaMask &rarr; click the network selector
              at the top-left &rarr; turn on &ldquo;Show test networks&rdquo; &rarr; select{' '}
              <strong>Sepolia</strong>.
            </div>
          )}

          {wallet.isSepolia && !wallet.networkVerified && (
            <div className="alert alert-warning">
              <strong>Sepolia RPC Unreachable:</strong> MetaMask is on Chain ID {wallet.chainId},
              but could not read your balance ({wallet.rpcError || 'RPC check failed'}). Verify your
              Sepolia RPC connection in MetaMask and click <strong>Switch to Sepolia</strong> or refresh.
            </div>
          )}

          {hasZeroEth && (
            <div className="alert alert-warning">
              Insufficient Sepolia ETH (0.0000 ETH). You need Sepolia test ETH to pay gas fees for blockchain transactions.
            </div>
          )}

          {mode === 'admin' && (
            <div
              className={`alert ${isAdminWalletMatch ? 'alert-success' : 'alert-warning'}`}
              style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}
            >
              <div>
                {isAdminWalletMatch ? (
                  <>
                    <strong>Authorized Admin Wallet Connected:</strong> Matches authorized verifier{' '}
                    <span className="mono">{shortenAddress(adminTarget)}</span>.
                  </>
                ) : (
                  <>
                    <strong>Unauthorized Wallet Blocked:</strong> Connected wallet{' '}
                    <span className="mono">{shortenAddress(wallet.address)}</span> is not the authorized Admin wallet (
                    <span className="mono">{shortenAddress(adminTarget)}</span>). Switch to the authorized Admin account in MetaMask.
                  </>
                )}
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleVerifyAdminReadiness}
              >
                Check Approval Readiness
              </button>
            </div>
          )}
        </div>
      ) : (
        metaMaskPresent && (
          <div className="alert alert-info">
            {busy
              ? 'Connecting to MetaMask... Please approve the connection prompt in your Chrome MetaMask popup.'
              : 'Not Connected. Click Connect MetaMask to connect your Chrome MetaMask wallet on Ethereum Sepolia (11155111).'}
          </div>
        )
      )}

      {txStatus && (
        <div
          className={`alert ${
            txStatus.state === 'confirmed'
              ? 'alert-success'
              : txStatus.state === 'rejected' || txStatus.state === 'failed'
                ? 'alert-warning'
                : 'alert-info'
          }`}
          style={{ marginTop: '0.85rem' }}
        >
          <div>
            <strong>Transaction Status ({txStatus.state}):</strong> {txStatus.message}
          </div>
          {txStatus.txHash && (
            <div className="mono mono-break" style={{ marginTop: '0.25rem', fontSize: '0.82rem' }}>
              Tx Hash: {txStatus.txHash}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
