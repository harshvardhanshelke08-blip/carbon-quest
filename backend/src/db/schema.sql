-- Carbon Quest PostgreSQL Schema
-- Requires PostgreSQL 13+ (gen_random_uuid() is built into core PostgreSQL)

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN')),
  wallet_address VARCHAR(42),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_users_wallet_format CHECK (
    wallet_address IS NULL OR wallet_address ~ '^0x[a-fA-F0-9]{40}$'
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower
  ON users (LOWER(email));

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_wallet_lower_unique
  ON users (LOWER(wallet_address))
  WHERE wallet_address IS NOT NULL;

-- 2. Activities Table
CREATE TABLE IF NOT EXISTS activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(180) NOT NULL,
  category VARCHAR(80) NOT NULL CHECK (
    category IN (
      'Tree Plantation',
      'Solar Energy',
      'Recycling',
      'River Cleaning',
      'Rainwater Harvesting',
      'Organic Farming',
      'Community Gardening'
    )
  ),
  description TEXT NOT NULL,
  activity_date DATE NOT NULL,
  location VARCHAR(180) NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'PENDING' CHECK (
    status IN ('PENDING', 'APPROVED_PENDING_BLOCKCHAIN', 'VERIFIED_ON_BLOCKCHAIN', 'APPROVED', 'REJECTED')
  ),
  metadata_hash VARCHAR(66),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activities_user_id ON activities (user_id);
CREATE INDEX IF NOT EXISTS idx_activities_status ON activities (status);
CREATE INDEX IF NOT EXISTS idx_activities_category ON activities (category);
CREATE INDEX IF NOT EXISTS idx_activities_created_at ON activities (created_at DESC);

-- 3. Evidence Table (Uploaded Photographs + Local Path / IPFS CIDs)
CREATE TABLE IF NOT EXISTS evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id UUID NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  ipfs_cid VARCHAR(255),
  local_path TEXT,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0),
  sha256_hash VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evidence_activity_id ON evidence (activity_id);
CREATE INDEX IF NOT EXISTS idx_evidence_ipfs_cid ON evidence (ipfs_cid);

-- 4. Verifications Table (Admin Approval or Rejection Record)
CREATE TABLE IF NOT EXISTS verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id UUID NOT NULL UNIQUE REFERENCES activities(id) ON DELETE CASCADE,
  admin_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  decision VARCHAR(40) NOT NULL CHECK (
    decision IN ('APPROVED_PENDING_BLOCKCHAIN', 'VERIFIED_ON_BLOCKCHAIN', 'APPROVED', 'REJECTED')
  ),
  rejection_reason TEXT,
  admin_wallet_address VARCHAR(42),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_verification_rejection_reason CHECK (
    decision IN ('APPROVED_PENDING_BLOCKCHAIN', 'VERIFIED_ON_BLOCKCHAIN', 'APPROVED')
    OR (decision = 'REJECTED' AND rejection_reason IS NOT NULL AND length(trim(rejection_reason)) > 0)
  ),
  CONSTRAINT chk_admin_wallet_format CHECK (
    admin_wallet_address IS NULL OR admin_wallet_address ~ '^0x[a-fA-F0-9]{40}$'
  )
);

CREATE INDEX IF NOT EXISTS idx_verifications_admin_id ON verifications (admin_id);
CREATE INDEX IF NOT EXISTS idx_verifications_decision ON verifications (decision);

-- 5. Certificates Table (Issued Only After Blockchain Confirmation)
CREATE TABLE IF NOT EXISTS certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id UUID NOT NULL UNIQUE REFERENCES activities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  certificate_code VARCHAR(64) NOT NULL UNIQUE,
  onchain_certificate_id BIGINT UNIQUE,
  ipfs_cid VARCHAR(255) NOT NULL,
  metadata_hash VARCHAR(66) NOT NULL,
  pdf_path TEXT,
  pdf_ipfs_cid VARCHAR(255),
  pdf_data BYTEA,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE certificates ADD COLUMN IF NOT EXISTS pdf_ipfs_cid VARCHAR(255);
ALTER TABLE certificates ADD COLUMN IF NOT EXISTS pdf_data BYTEA;

CREATE INDEX IF NOT EXISTS idx_certificates_user_id ON certificates (user_id);
CREATE INDEX IF NOT EXISTS idx_certificates_code ON certificates (certificate_code);

-- 6. BlockchainTransactions Table (Ethereum Sepolia Confirmation Details)
CREATE TABLE IF NOT EXISTS blockchain_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id UUID NOT NULL UNIQUE REFERENCES activities(id) ON DELETE CASCADE,
  certificate_id UUID UNIQUE REFERENCES certificates(id) ON DELETE CASCADE,
  tx_hash VARCHAR(66) NOT NULL UNIQUE,
  network VARCHAR(50) NOT NULL DEFAULT 'sepolia',
  chain_id INTEGER NOT NULL DEFAULT 11155111,
  contract_address VARCHAR(42) NOT NULL,
  block_number BIGINT,
  gas_used BIGINT,
  status VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED' CHECK (
    status IN ('PENDING', 'CONFIRMED', 'FAILED')
  ),
  failure_reason TEXT,
  verified_at TIMESTAMPTZ,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_tx_hash_format CHECK (tx_hash ~ '^0x[a-fA-F0-9]{64}$'),
  CONSTRAINT chk_contract_address_format CHECK (contract_address ~ '^0x[a-fA-F0-9]{40}$')
);

CREATE INDEX IF NOT EXISTS idx_tx_hash ON blockchain_transactions (tx_hash);
CREATE INDEX IF NOT EXISTS idx_tx_status ON blockchain_transactions (status);
CREATE INDEX IF NOT EXISTS idx_tx_chain_id ON blockchain_transactions (chain_id);
