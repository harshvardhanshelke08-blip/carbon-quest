// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title CarbonQuest
 * @notice Records admin-verified environmental activities on Ethereum and issues certificate records.
 * @dev Intentionally simple design for clarity and auditability (no NFTs, proxies, or complex inheritance).
 */
contract CarbonQuest is Ownable {
    // Counter that automatically increases for each new verified activity (1, 2, 3, ...)
    uint256 public certificateCount;

    // Structure representing one verified green activity certificate
    struct Certificate {
        uint256 certificateId;
        address userAddress;
        string ipfsCid;
        string category;
        bytes32 metadataHash;
        bytes32 activityRef;
        uint256 verifiedAt;
        address verifiedBy;
    }

    // Maps certificateId -> Certificate details
    mapping(uint256 => Certificate) private certificates;

    // Maps user wallet address -> list of their verified certificate IDs
    mapping(address => uint256[]) private userActivities;

    // Tracks unique backend activity references so the same activity cannot be verified twice
    mapping(bytes32 => bool) public usedActivityRefs;

    // Emitted whenever the admin approves and records a green activity on-chain
    event ActivityVerified(
        uint256 indexed certificateId,
        address indexed userAddress,
        bytes32 indexed activityRef,
        string ipfsCid,
        string category,
        bytes32 metadataHash,
        uint256 verifiedAt
    );

    // Sets the contract deployer as the initial admin (owner)
    constructor() Ownable(msg.sender) {}

    /**
     * @notice Records an approved green activity and creates a new certificate ID.
     * @dev Only the authorized admin (owner) can call this function.
     */
    function recordVerifiedActivity(
        address _userAddress,
        string memory _ipfsCid,
        string memory _category,
        bytes32 _metadataHash,
        bytes32 _activityRef
    ) external onlyOwner returns (uint256) {
        require(_userAddress != address(0), "Invalid user wallet address");
        require(bytes(_ipfsCid).length > 0, "IPFS CID cannot be empty");
        require(bytes(_category).length > 0, "Category cannot be empty");
        require(_metadataHash != bytes32(0), "Metadata hash cannot be empty");
        require(_activityRef != bytes32(0), "Activity reference cannot be empty");
        require(!usedActivityRefs[_activityRef], "Activity already verified");

        // Mark this backend activity reference as used before creating the certificate
        usedActivityRefs[_activityRef] = true;

        // Generate the next unique certificate ID (starts at 1)
        certificateCount += 1;
        uint256 newCertificateId = certificateCount;

        certificates[newCertificateId] = Certificate({
            certificateId: newCertificateId,
            userAddress: _userAddress,
            ipfsCid: _ipfsCid,
            category: _category,
            metadataHash: _metadataHash,
            activityRef: _activityRef,
            verifiedAt: block.timestamp,
            verifiedBy: msg.sender
        });

        userActivities[_userAddress].push(newCertificateId);

        emit ActivityVerified(
            newCertificateId,
            _userAddress,
            _activityRef,
            _ipfsCid,
            _category,
            _metadataHash,
            block.timestamp
        );

        return newCertificateId;
    }

    /**
     * @notice Allows anyone to read the details of a verified certificate.
     */
    function getCertificate(
        uint256 _certificateId
    ) external view returns (Certificate memory) {
        require(
            _certificateId > 0 && _certificateId <= certificateCount,
            "Certificate does not exist"
        );
        return certificates[_certificateId];
    }

    /**
     * @notice Allows anyone to retrieve all verified certificate IDs belonging to a user.
     */
    function getUserActivities(
        address _userAddress
    ) external view returns (uint256[] memory) {
        require(_userAddress != address(0), "Invalid user wallet address");
        return userActivities[_userAddress];
    }
}
