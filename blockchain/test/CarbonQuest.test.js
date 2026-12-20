const { expect } = require('chai');
const { ethers } = require('hardhat');
const {
  loadFixture,
  time,
} = require('@nomicfoundation/hardhat-toolbox/network-helpers');

describe('CarbonQuest Smart Contract — Complete Phase 10 Suite', function () {
  async function deployCarbonQuestFixture() {
    const [admin, user1, user2, unauthorizedUser] = await ethers.getSigners();

    const CarbonQuest = await ethers.getContractFactory('CarbonQuest');
    const contract = await CarbonQuest.deploy();
    await contract.waitForDeployment();

    const sampleCid = 'bafkreidlp6sdj6jkroakvmbntpy2clsj77foijheae5byt3iwz7d2k542a';
    const sampleCategory = 'Tree Plantation';
    const sampleMetadataHash = ethers.keccak256(
      ethers.toUtf8Bytes('carbon-quest-activity-metadata-1')
    );
    const sampleActivityRef = ethers.keccak256(
      ethers.toUtf8Bytes('550e8400-e29b-41d4-a716-446655440001')
    );

    return {
      contract,
      admin,
      user1,
      user2,
      unauthorizedUser,
      sampleCid,
      sampleCategory,
      sampleMetadataHash,
      sampleActivityRef,
    };
  }

  describe('1 & 2. Contract Deployment & Admin Address', function () {
    it('1. Deploys the CarbonQuest contract with a valid address and initial certificateCount of 0', async function () {
      const { contract } = await loadFixture(deployCarbonQuestFixture);

      const deployedAddress = await contract.getAddress();
      expect(ethers.isAddress(deployedAddress)).to.equal(true);
      expect(deployedAddress).to.not.equal(ethers.ZeroAddress);
      expect(await contract.certificateCount()).to.equal(0n);
    });

    it('2. Sets the deployer account as the authorized admin (owner)', async function () {
      const { contract, admin, unauthorizedUser } = await loadFixture(
        deployCarbonQuestFixture
      );

      expect(await contract.owner()).to.equal(admin.address);
      expect(await contract.owner()).to.not.equal(unauthorizedUser.address);
    });
  });

  describe('3, 4 & 12. Activity Approval, Certificate ID Generation & Event Emission', function () {
    it('3. Allows the admin to approve and record a verified green activity', async function () {
      const {
        contract,
        admin,
        user1,
        sampleCid,
        sampleCategory,
        sampleMetadataHash,
        sampleActivityRef,
      } = await loadFixture(deployCarbonQuestFixture);

      const tx = await contract
        .connect(admin)
        .recordVerifiedActivity(
          user1.address,
          sampleCid,
          sampleCategory,
          sampleMetadataHash,
          sampleActivityRef
        );
      await tx.wait();

      expect(await contract.certificateCount()).to.equal(1n);
      expect(await contract.usedActivityRefs(sampleActivityRef)).to.equal(true);

      const cert = await contract.getCertificate(1n);
      expect(cert.certificateId).to.equal(1n);
      expect(cert.userAddress).to.equal(user1.address);
      expect(cert.ipfsCid).to.equal(sampleCid);
      expect(cert.category).to.equal(sampleCategory);
      expect(cert.metadataHash).to.equal(sampleMetadataHash);
      expect(cert.activityRef).to.equal(sampleActivityRef);
      expect(cert.verifiedBy).to.equal(admin.address);
      expect(cert.verifiedAt).to.be.greaterThan(0n);
    });

    it('4. Generates sequential auto-increasing certificate IDs (1, 2, 3) across multiple approvals', async function () {
      const { contract, admin, user1, user2 } = await loadFixture(
        deployCarbonQuestFixture
      );

      const meta = ethers.keccak256(ethers.toUtf8Bytes('meta-seq'));
      const ref1 = ethers.keccak256(ethers.toUtf8Bytes('seq-ref-1'));
      const ref2 = ethers.keccak256(ethers.toUtf8Bytes('seq-ref-2'));
      const ref3 = ethers.keccak256(ethers.toUtf8Bytes('seq-ref-3'));

      // Check staticCall return values as well as actual state increments
      expect(
        await contract
          .connect(admin)
          .recordVerifiedActivity.staticCall(
            user1.address,
            'bafkreicid1',
            'Tree Plantation',
            meta,
            ref1
          )
      ).to.equal(1n);

      await contract
        .connect(admin)
        .recordVerifiedActivity(user1.address, 'bafkreicid1', 'Tree Plantation', meta, ref1);
      await contract
        .connect(admin)
        .recordVerifiedActivity(user2.address, 'bafkreicid2', 'Solar Energy', meta, ref2);
      await contract
        .connect(admin)
        .recordVerifiedActivity(user1.address, 'bafkreicid3', 'Recycling', meta, ref3);

      expect(await contract.certificateCount()).to.equal(3n);
      expect((await contract.getCertificate(1n)).certificateId).to.equal(1n);
      expect((await contract.getCertificate(2n)).certificateId).to.equal(2n);
      expect((await contract.getCertificate(3n)).certificateId).to.equal(3n);
    });

    it('12. Emits the ActivityVerified event with exact certificate and verification arguments', async function () {
      const {
        contract,
        admin,
        user1,
        sampleCid,
        sampleCategory,
        sampleMetadataHash,
        sampleActivityRef,
      } = await loadFixture(deployCarbonQuestFixture);

      const nextTimestamp = (await time.latest()) + 10;
      await time.setNextBlockTimestamp(nextTimestamp);

      await expect(
        contract
          .connect(admin)
          .recordVerifiedActivity(
            user1.address,
            sampleCid,
            sampleCategory,
            sampleMetadataHash,
            sampleActivityRef
          )
      )
        .to.emit(contract, 'ActivityVerified')
        .withArgs(
          1n,
          user1.address,
          sampleActivityRef,
          sampleCid,
          sampleCategory,
          sampleMetadataHash,
          nextTimestamp
        );
    });
  });

  describe('5, 6, 7, 8 & 9. Security Guards, Input Validation & Duplicate Prevention', function () {
    it('5. Rejects unauthorized approval attempts from non-admin accounts and mints no certificate', async function () {
      const {
        contract,
        unauthorizedUser,
        user1,
        sampleCid,
        sampleCategory,
        sampleMetadataHash,
        sampleActivityRef,
      } = await loadFixture(deployCarbonQuestFixture);

      await expect(
        contract
          .connect(unauthorizedUser)
          .recordVerifiedActivity(
            user1.address,
            sampleCid,
            sampleCategory,
            sampleMetadataHash,
            sampleActivityRef
          )
      )
        .to.be.revertedWithCustomError(contract, 'OwnableUnauthorizedAccount')
        .withArgs(unauthorizedUser.address);

      expect(await contract.certificateCount()).to.equal(0n);
      expect(await contract.usedActivityRefs(sampleActivityRef)).to.equal(false);
    });

    it('6. Rejects an invalid (zero) user wallet address and mints no certificate', async function () {
      const {
        contract,
        admin,
        sampleCid,
        sampleCategory,
        sampleMetadataHash,
        sampleActivityRef,
      } = await loadFixture(deployCarbonQuestFixture);

      await expect(
        contract
          .connect(admin)
          .recordVerifiedActivity(
            ethers.ZeroAddress,
            sampleCid,
            sampleCategory,
            sampleMetadataHash,
            sampleActivityRef
          )
      ).to.be.revertedWith('Invalid user wallet address');

      expect(await contract.certificateCount()).to.equal(0n);
    });

    it('7. Rejects an empty IPFS CID and mints no certificate', async function () {
      const {
        contract,
        admin,
        user1,
        sampleCategory,
        sampleMetadataHash,
        sampleActivityRef,
      } = await loadFixture(deployCarbonQuestFixture);

      await expect(
        contract
          .connect(admin)
          .recordVerifiedActivity(
            user1.address,
            '',
            sampleCategory,
            sampleMetadataHash,
            sampleActivityRef
          )
      ).to.be.revertedWith('IPFS CID cannot be empty');

      expect(await contract.certificateCount()).to.equal(0n);
    });

    it('8. Rejects an empty activity category and mints no certificate', async function () {
      const {
        contract,
        admin,
        user1,
        sampleCid,
        sampleMetadataHash,
        sampleActivityRef,
      } = await loadFixture(deployCarbonQuestFixture);

      await expect(
        contract
          .connect(admin)
          .recordVerifiedActivity(
            user1.address,
            sampleCid,
            '',
            sampleMetadataHash,
            sampleActivityRef
          )
      ).to.be.revertedWith('Category cannot be empty');

      expect(await contract.certificateCount()).to.equal(0n);
    });

    it('Rejects zero metadataHash and zero activityRef without creating certificates', async function () {
      const {
        contract,
        admin,
        user1,
        sampleCid,
        sampleCategory,
        sampleMetadataHash,
        sampleActivityRef,
      } = await loadFixture(deployCarbonQuestFixture);

      await expect(
        contract
          .connect(admin)
          .recordVerifiedActivity(
            user1.address,
            sampleCid,
            sampleCategory,
            ethers.ZeroHash,
            sampleActivityRef
          )
      ).to.be.revertedWith('Metadata hash cannot be empty');

      await expect(
        contract
          .connect(admin)
          .recordVerifiedActivity(
            user1.address,
            sampleCid,
            sampleCategory,
            sampleMetadataHash,
            ethers.ZeroHash
          )
      ).to.be.revertedWith('Activity reference cannot be empty');

      expect(await contract.certificateCount()).to.equal(0n);
    });

    it('9. Prevents duplicate certificate issuance for the same activityRef', async function () {
      const {
        contract,
        admin,
        user1,
        sampleCid,
        sampleCategory,
        sampleMetadataHash,
        sampleActivityRef,
      } = await loadFixture(deployCarbonQuestFixture);

      await contract
        .connect(admin)
        .recordVerifiedActivity(
          user1.address,
          sampleCid,
          sampleCategory,
          sampleMetadataHash,
          sampleActivityRef
        );

      await expect(
        contract
          .connect(admin)
          .recordVerifiedActivity(
            user1.address,
            sampleCid,
            sampleCategory,
            sampleMetadataHash,
            sampleActivityRef
          )
      ).to.be.revertedWith('Activity already verified');

      expect(await contract.certificateCount()).to.equal(1n);
      expect(await contract.getUserActivities(user1.address)).to.deep.equal([1n]);
    });
  });

  describe('10 & 11. Certificate Retrieval & User Activity Retrieval', function () {
    it('10. Allows anyone (public caller) to retrieve a verified certificate and reverts for non-existent IDs', async function () {
      const {
        contract,
        admin,
        user1,
        unauthorizedUser,
        sampleCid,
        sampleCategory,
        sampleMetadataHash,
        sampleActivityRef,
      } = await loadFixture(deployCarbonQuestFixture);

      await contract
        .connect(admin)
        .recordVerifiedActivity(
          user1.address,
          sampleCid,
          sampleCategory,
          sampleMetadataHash,
          sampleActivityRef
        );

      // Public read from any non-admin account
      const cert = await contract.connect(unauthorizedUser).getCertificate(1n);
      expect(cert.certificateId).to.equal(1n);
      expect(cert.userAddress).to.equal(user1.address);
      expect(cert.ipfsCid).to.equal(sampleCid);
      expect(cert.category).to.equal(sampleCategory);

      await expect(contract.getCertificate(0n)).to.be.revertedWith(
        'Certificate does not exist'
      );
      await expect(contract.getCertificate(2n)).to.be.revertedWith(
        'Certificate does not exist'
      );
    });

    it('11. Allows anyone to retrieve all certificate IDs belonging to a user and reverts on zero address', async function () {
      const { contract, admin, user1, user2, unauthorizedUser } =
        await loadFixture(deployCarbonQuestFixture);

      const meta = ethers.keccak256(ethers.toUtf8Bytes('meta-user-list'));
      const refA = ethers.keccak256(ethers.toUtf8Bytes('user-ref-a'));
      const refB = ethers.keccak256(ethers.toUtf8Bytes('user-ref-b'));
      const refC = ethers.keccak256(ethers.toUtf8Bytes('user-ref-c'));

      await contract
        .connect(admin)
        .recordVerifiedActivity(user1.address, 'bafkreia', 'Tree Plantation', meta, refA);
      await contract
        .connect(admin)
        .recordVerifiedActivity(user2.address, 'bafkreib', 'River Cleaning', meta, refB);
      await contract
        .connect(admin)
        .recordVerifiedActivity(user1.address, 'bafkreic', 'Organic Farming', meta, refC);

      expect(
        await contract.connect(unauthorizedUser).getUserActivities(user1.address)
      ).to.deep.equal([1n, 3n]);
      expect(
        await contract.connect(unauthorizedUser).getUserActivities(user2.address)
      ).to.deep.equal([2n]);
      expect(
        await contract.getUserActivities(unauthorizedUser.address)
      ).to.deep.equal([]);

      await expect(
        contract.getUserActivities(ethers.ZeroAddress)
      ).to.be.revertedWith('Invalid user wallet address');
    });
  });
});
