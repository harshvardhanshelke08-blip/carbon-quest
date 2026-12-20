require('dotenv').config();
require('@nomicfoundation/hardhat-toolbox');

const sepoliaRpcUrl = process.env.SEPOLIA_RPC_URL || '';
const deployerPrivateKey = process.env.DEPLOYER_PRIVATE_KEY || '';
const etherscanApiKey = process.env.ETHERSCAN_API_KEY || '';

const sepoliaAccounts = [];
if (/^0x[a-fA-F0-9]{64}$/.test(deployerPrivateKey.trim())) {
  sepoliaAccounts.push(deployerPrivateKey.trim());
} else if (/^[a-fA-F0-9]{64}$/.test(deployerPrivateKey.trim())) {
  sepoliaAccounts.push(`0x${deployerPrivateKey.trim()}`);
}

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: '0.8.24',
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    hardhat: {
      chainId: 31337,
    },
    localhost: {
      url: 'http://127.0.0.1:8545',
      chainId: 31337,
    },
    sepolia: {
      url: sepoliaRpcUrl,
      chainId: 11155111,
      accounts: sepoliaAccounts,
    },
  },
  etherscan: {
    apiKey: etherscanApiKey,
  },
  paths: {
    sources: './contracts',
    tests: './test',
    cache: './cache',
    artifacts: './artifacts',
  },
};
