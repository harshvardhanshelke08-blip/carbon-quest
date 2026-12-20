const fs = require('fs');
const path = require('path');
const hre = require('hardhat');

async function main() {
  const { ethers, network, artifacts } = hre;
  const providerNetwork = await ethers.provider.getNetwork();
  const chainId = Number(providerNetwork.chainId);

  console.log(`Target network: ${network.name} (chainId=${chainId})`);

  if (network.name === 'sepolia') {
    if (!process.env.SEPOLIA_RPC_URL || process.env.SEPOLIA_RPC_URL.includes('YOUR_API_KEY')) {
      throw new Error('SEPOLIA_RPC_URL is not configured in blockchain/.env');
    }
    if (chainId !== 11155111) {
      throw new Error(`Expected Ethereum Sepolia chainId 11155111, got ${chainId}`);
    }
  }

  const signers = await ethers.getSigners();
  if (!signers.length) {
    throw new Error(
      'No deployer wallet configured. Set a valid 64-hex DEPLOYER_PRIVATE_KEY in blockchain/.env'
    );
  }

  const deployer = signers[0];
  const expectedAdmin = (process.env.EXPECTED_ADMIN_ADDRESS || '').trim();
  if (expectedAdmin && deployer.address.toLowerCase() !== expectedAdmin.toLowerCase()) {
    throw new Error(
      `Deployer wallet ${deployer.address} does not match EXPECTED_ADMIN_ADDRESS ${expectedAdmin}`
    );
  }

  const balanceWei = await ethers.provider.getBalance(deployer.address);
  console.log(`Admin / Deployer Address: ${deployer.address}`);
  console.log(`Deployer Balance: ${ethers.formatEther(balanceWei)} ETH`);

  if (balanceWei === 0n) {
    throw new Error(
      `Deployer wallet ${deployer.address} has 0 ETH. Fund it with Sepolia test ETH from an official faucet before deploying.`
    );
  }

  const CarbonQuest = await ethers.getContractFactory('CarbonQuest');
  console.log('Deploying CarbonQuest...');
  const contract = await CarbonQuest.deploy();
  const deployTx = contract.deploymentTransaction();

  await contract.waitForDeployment();
  const confirmations = network.name === 'sepolia' ? 2 : 1;
  const receipt = await deployTx.wait(confirmations);

  const contractAddress = await contract.getAddress();
  const onChainOwner = await contract.owner();
  const initialCount = await contract.certificateCount();

  if (onChainOwner.toLowerCase() !== deployer.address.toLowerCase()) {
    throw new Error(
      `Owner verification failed: expected ${deployer.address}, got ${onChainOwner}`
    );
  }

  const artifact = await artifacts.readArtifact('CarbonQuest');
  const explorerBase =
    chainId === 11155111 ? 'https://sepolia.etherscan.io' : null;

  const deploymentInfo = {
    contractName: 'CarbonQuest',
    network: network.name,
    chainId,
    contractAddress,
    adminAddress: onChainOwner,
    deploymentTxHash: deployTx.hash,
    blockNumber: receipt.blockNumber,
    deployedAt: new Date().toISOString(),
    explorerAddressUrl: explorerBase ? `${explorerBase}/address/${contractAddress}` : null,
    explorerTxUrl: explorerBase ? `${explorerBase}/tx/${deployTx.hash}` : null,
    abi: artifact.abi,
  };

  // Save full deployment record in blockchain/deployments/
  const deploymentsDir = path.resolve(__dirname, '../deployments');
  fs.mkdirSync(deploymentsDir, { recursive: true });
  const networkFile = path.join(deploymentsDir, `${network.name}.json`);
  fs.writeFileSync(networkFile, JSON.stringify(deploymentInfo, null, 2));

  // Save shared ABI + address metadata for backend and frontend
  const sharedPayload = {
    contractName: 'CarbonQuest',
    network: network.name,
    chainId,
    contractAddress,
    adminAddress: onChainOwner,
    abi: artifact.abi,
  };

  for (const targetDir of [
    path.resolve(__dirname, '../../backend/src/contracts'),
    path.resolve(__dirname, '../../frontend/src/contracts'),
  ]) {
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(
      path.join(targetDir, 'CarbonQuest.json'),
      JSON.stringify(sharedPayload, null, 2)
    );
  }

  console.log('\n=== Deployment Confirmed ===');
  console.log(`Contract Address : ${contractAddress}`);
  console.log(`Deployment Tx    : ${deployTx.hash}`);
  console.log(`Admin (owner)    : ${onChainOwner}`);
  console.log(`CertificateCount : ${initialCount.toString()}`);
  if (explorerBase) {
    console.log(`Sepolia Explorer : ${explorerBase}/address/${contractAddress}`);
  }
  console.log(`Saved ABI & metadata to ${networkFile}, backend/src/contracts/, and frontend/src/contracts/.`);
}

main().catch((err) => {
  console.error('Deployment failed:', err.message);
  process.exit(1);
});
