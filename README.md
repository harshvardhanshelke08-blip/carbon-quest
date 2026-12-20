# Carbon Quest

Carbon Quest is a blockchain-based **Green Activity Verification Platform**.

Users submit photographs and details of environmental activities (such as tree plantation, solar panel installation, plastic waste collection, river cleaning, rainwater harvesting, recycling, organic farming, and community gardening). An authorized administrator reviews each submission, verifies it on the Ethereum Sepolia testnet using a Solidity smart contract, and issues a blockchain-verifiable PDF + QR code certificate.

## Project Folder Structure

```text
carbon-quest/
├── frontend/                  # React.js + Vite frontend (Phase 2)
│   └── src/
│       ├── components/        # Reusable UI components
│       ├── pages/             # Route pages (Login, User Dashboard, Admin Dashboard, Verify)
│       ├── services/          # API and MetaMask/Ethers.js helpers
│       ├── utils/             # Formatting and validation helpers
│       └── styles/            # CSS stylesheets
├── backend/                   # Node.js + Express.js backend (Phase 3)
│   └── src/
│       ├── config/            # Environment, database, and Kubo IPFS configuration
│       ├── controllers/       # Route handler logic
│       ├── middleware/        # Auth (JWT), role checks, file upload validation
│       ├── routes/            # Express API routes
│       ├── services/          # IPFS, blockchain verification, PDF/QR generation
│       └── utils/             # Shared helpers
├── blockchain/                # Solidity + Hardhat workspace (Phase 9)
│   ├── contracts/             # Smart contracts
│   ├── scripts/               # Deployment scripts
│   └── test/                  # Hardhat unit tests
├── docs/                      # Architecture notes and viva guide
├── .gitignore                 # Protects secrets, node_modules, and build artifacts
└── README.md                  # Project overview
```

## Development Phases

- Phase 1: Project setup and folder structure (Current)
- Phases 2–19: Frontend, Backend, PostgreSQL, Auth, IPFS/Kubo, Admin Review, Smart Contract, Sepolia Deployment, MetaMask, Certificates, Verification, Security Testing, Documentation.
