const fs = require('fs');
const path = require('path');
const hre = require('hardhat');

async function main() {
  const { ethers, network } = hre;
  const deploymentPath = path.resolve(__dirname, `../deployments/${network.name}.json`);

  if (!fs.existsSync(deploymentPath)) {
    throw new Error(
      `No deployment record found at ${deploymentPath}. Run deployment first.`
    );
  }

  const deployment = JSON.parse(fs.readFileSync(deploymentPath, 'utf8'));
  const providerNetwork = await ethers.provider.getNetwork();
  const chainId = Number(providerNetwork.chainId);

  if (chainId !== deployment.chainId) {
    throw new Error(
      `Connected chainId ${chainId} does not match recorded deployment chainId ${deployment.chainId}`
    );
  }

  const [signer] = await ethers.getSigners();
  const contract = new ethers.Contract(
    deployment.contractAddress,
    deployment.abi,
    signer
  );

  // 1. Read-only checks
  const owner = await contract.owner();
  const countBefore = await contract.certificateCount();
  const adminActivitiesBefore = await contract.getUserActivities(owner);

  console.log('=== Read-Only Contract Verification ===');
  console.log(`Network          : ${network.name} (chainId=${chainId})`);
  console.log(`Contract Address : ${deployment.contractAddress}`);
  console.log(`Admin Owner      : ${owner}`);
  console.log(`CertificateCount : ${countBefore.toString()}`);
  console.log(`Admin Activities : [${adminActivitiesBefore.join(', ')}]`);

  // 2. Admin transaction test using test ETH (enabled with RUN_TEST_TX=true)
  if (process.env.RUN_TEST_TX === 'true') {
    if (signer.address.toLowerCase() !== owner.toLowerCase()) {
      throw new Error(
        `Signer ${signer.address} is not the contract admin (${owner}).`
      );
    }

    const testRef = ethers.keccak256(
      ethers.toUtf8Bytes(`verify-tx-${Date.now()}`)
    );
    const testMeta = ethers.keccak256(
      ethers.toUtf8Bytes('sepolia-deployment-smoke-test')
    );

    console.log('\nSending admin verification test transaction...');
    const tx = await contract.recordVerifiedActivity(
      signer.address,
      'bafkreidlp6sdj6jkroakvmbntpy2clsj77foijheae5byt3iwz7d2k542a',
      'Tree Plantation',
      testMeta,
      testRef
    );
    const receipt = await tx.wait(network.name === 'sepolia' ? 2 : 1);

    let emittedCertId = null;
    for (const log of receipt.logs) {
      try {
        const parsed = contract.interface.parseLog(log);
        if (parsed && parsed.name === 'ActivityVerified') {
          emittedCertId = parsed.args.certificateId;
          break;
        }
      } catch {
        // Ignore unrelated logs
      }
    }

    if (!emittedCertId) {
      throw new Error('ActivityVerified event was not found in transaction receipt.');
    }

    const cert = await contract.getCertificate(emittedCertId);
    console.log('=== Admin Test Transaction Confirmed ===');
    console.log(`Tx Hash          : ${tx.hash}`);
    console.log(`Certificate ID   : ${cert.certificateId.toString()}`);
    console.log(`Verified At      : ${cert.verifiedAt.toString()}`);
    if (chainId === 11155111) {
      console.log(`Explorer Tx URL  : https://sepolia.etherscan.io/tx/${tx.hash}`);
    }
  }
}

main().catch((err) => {
  console.error('Verification failed:', err.message);
  process.exit(1);
});
