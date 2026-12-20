import assert from 'assert';
import {
  classifyWalletError,
  connectMetaMaskWallet,
  isAuthorizedAdminWallet,
  isSepoliaChain,
  readConnectedWallet,
  subscribeMetaMaskEvents,
  switchToSepoliaNetwork,
  verifyAdminApprovalPrerequisites,
} from '../src/services/walletService.js';

const ADMIN = '0x9a8F12b4C6d8E01234567890abCDEf1234567890';
const NORMAL_USER = '0x71C7656EC7ab88b098defB751B7401B5f6d8976F';

function makeMockEthereum({
  accounts = [ADMIN],
  chainIdHex = '0xaa36a7',
  balanceHex = '0xde0b6b3a7640000',
  rejectConnect = false,
  switch4902 = false,
  failBalanceOnWrongChain = false,
  codeHex = '0x608060',
} = {}) {
  let currentChain = chainIdHex;
  return {
    isMetaMask: true,
    on() {},
    removeListener() {},
    async request({ method, params }) {
      if (method === 'eth_requestAccounts') {
        if (rejectConnect) {
          const e = new Error('User rejected the request.');
          e.code = 4001;
          throw e;
        }
        return accounts;
      }
      if (method === 'eth_accounts') return accounts;
      if (method === 'eth_chainId' || method === 'net_version') {
        return method === 'eth_chainId'
          ? currentChain
          : String(parseInt(currentChain, 16));
      }
      if (method === 'eth_getBalance') {
        if (failBalanceOnWrongChain && currentChain !== '0xaa36a7') {
          throw new Error('Unable to connect to Hardhat Local (31337).');
        }
        return balanceHex;
      }
      if (method === 'eth_getCode') return codeHex;
      if (method === 'wallet_switchEthereumChain') {
        if (switch4902) {
          const e = new Error('Unrecognized chain ID');
          e.code = 4902;
          throw e;
        }
        currentChain = params[0].chainId;
        return null;
      }
      if (method === 'wallet_addEthereumChain') {
        currentChain = params[0].chainId;
        return null;
      }
      throw new Error(`Unhandled mock RPC: ${method}`);
    },
  };
}

async function runTests() {
  // 1. Admin wallet connects on Sepolia
  const adminEth = makeMockEthereum({ accounts: [ADMIN], chainIdHex: '0xaa36a7' });
  const adminWallet = await connectMetaMaskWallet(adminEth);
  assert.strictEqual(adminWallet.address.toLowerCase(), ADMIN.toLowerCase());
  assert.strictEqual(adminWallet.isSepolia, true);
  assert.strictEqual(isSepoliaChain(adminWallet.chainId), true);
  assert.strictEqual(isAuthorizedAdminWallet(adminWallet.address, ADMIN), true);
  await verifyAdminApprovalPrerequisites({
    wallet: adminWallet,
    expectedAdminAddress: ADMIN,
    contractAddress: '',
  });
  console.log('PASS 1: Admin wallet connected on Sepolia and passed prerequisites');

  // 2. Normal user wallet blocked from admin approval
  const userEth = makeMockEthereum({ accounts: [NORMAL_USER], chainIdHex: '0xaa36a7' });
  const userWallet = await readConnectedWallet(userEth);
  assert.strictEqual(isAuthorizedAdminWallet(userWallet.address, ADMIN), false);
  await assert.rejects(
    () =>
      verifyAdminApprovalPrerequisites({
        wallet: userWallet,
        expectedAdminAddress: ADMIN,
        contractAddress: '',
      }),
    /Unauthorized wallet/
  );
  console.log('PASS 2: Normal user wallet blocked from admin approval');

  // 3. Wrong network detection & automatic switch (4902 add-chain fallback)
  const mainnetEth = makeMockEthereum({
    accounts: [ADMIN],
    chainIdHex: '0x1',
    switch4902: true,
  });
  const wrongNetWallet = await connectMetaMaskWallet(mainnetEth);
  assert.strictEqual(wrongNetWallet.isSepolia, false);
  await assert.rejects(
    () =>
      verifyAdminApprovalPrerequisites({
        wallet: wrongNetWallet,
        expectedAdminAddress: ADMIN,
        contractAddress: '',
      }),
    /Wrong network detected/
  );
  const switchedWallet = await switchToSepoliaNetwork(mainnetEth);
  assert.strictEqual(switchedWallet.isSepolia, true);
  console.log('PASS 3: Wrong network detected and switched to Sepolia');

  // 4. User rejection (code 4001)
  const rejectEth = makeMockEthereum({ rejectConnect: true });
  await assert.rejects(() => connectMetaMaskWallet(rejectEth), /rejected by the user/);
  assert.strictEqual(
    classifyWalletError({ code: 4001 }),
    'Wallet request was rejected by the user in MetaMask.'
  );
  console.log('PASS 4: User rejection (4001) handled cleanly');

  // 5. Insufficient Sepolia ETH (0 ETH)
  const zeroEth = makeMockEthereum({
    accounts: [ADMIN],
    chainIdHex: '0xaa36a7',
    balanceHex: '0x0',
  });
  const zeroWallet = await connectMetaMaskWallet(zeroEth);
  await assert.rejects(
    () =>
      verifyAdminApprovalPrerequisites({
        wallet: zeroWallet,
        expectedAdminAddress: ADMIN,
        contractAddress: '',
      }),
    /Insufficient Sepolia ETH/
  );
  assert.match(
    classifyWalletError({ code: 'INSUFFICIENT_FUNDS' }),
    /Insufficient Sepolia ETH/
  );
  console.log('PASS 5: Insufficient Sepolia ETH handled cleanly');

  // 6. Offline Hardhat Local (31337) wrong network still detects account cleanly and switches to Sepolia
  const offlineHardhatEth = makeMockEthereum({
    accounts: [ADMIN],
    chainIdHex: '0x7a69',
    failBalanceOnWrongChain: true,
  });
  const hardhatWallet = await readConnectedWallet(offlineHardhatEth);
  assert.ok(hardhatWallet, 'Connected account must still be detected when Hardhat RPC is offline');
  assert.strictEqual(hardhatWallet.chainId, 31337);
  assert.strictEqual(hardhatWallet.isSepolia, false);
  assert.strictEqual(hardhatWallet.networkVerified, false);
  await assert.rejects(
    () =>
      verifyAdminApprovalPrerequisites({
        wallet: hardhatWallet,
        expectedAdminAddress: ADMIN,
        contractAddress: '',
      }),
    /Wrong network detected/
  );
  const recoveredSepolia = await switchToSepoliaNetwork(offlineHardhatEth);
  assert.strictEqual(recoveredSepolia.isSepolia, true);
  assert.strictEqual(recoveredSepolia.networkVerified, true);
  console.log('PASS 6: Offline Hardhat Local (31337) detected as Wrong Network and switched to Sepolia');

  // 7. Out-of-gas and un-deployed contract address errors classified clearly
  assert.match(
    classifyWalletError(new Error('transaction failed: out of gas')),
    /out of gas/
  );
  const emptyCodeEth = makeMockEthereum({
    accounts: [ADMIN],
    chainIdHex: '0xaa36a7',
    codeHex: '0x',
  });
  const sepoliaAdmin = await connectMetaMaskWallet(emptyCodeEth);
  await assert.rejects(
    () =>
      verifyAdminApprovalPrerequisites({
        wallet: sepoliaAdmin,
        expectedAdminAddress: ADMIN,
        ethereum: emptyCodeEth,
        contractAddress: '0x1111111111111111111111111111111111111111',
      }),
    /No CarbonQuest smart contract is deployed/
  );
  console.log('PASS 7: Out-of-gas error classification and contract bytecode verification passed');

  // 8. Account change & chain change listeners trigger dashboard state updates
  const listeners = {};
  const eventEth = {
    on(evt, fn) {
      listeners[evt] = fn;
    },
    removeListener(evt) {
      delete listeners[evt];
    },
  };
  let seenAccount = null;
  let seenChain = null;
  const unsub = subscribeMetaMaskEvents(
    {
      onAccountsChanged: (accs) => {
        seenAccount = accs[0];
      },
      onChainChanged: (cid) => {
        seenChain = cid;
      },
    },
    eventEth
  );
  listeners.accountsChanged([NORMAL_USER]);
  listeners.chainChanged('0xaa36a7');
  assert.strictEqual(seenAccount, NORMAL_USER);
  assert.strictEqual(seenChain, 11155111);
  unsub();
  assert.strictEqual(listeners.accountsChanged, undefined);
  console.log('PASS 8: Account change and chain change event listeners update state cleanly');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
