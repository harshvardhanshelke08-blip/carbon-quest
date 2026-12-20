import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import AppError from '../utils/AppError.js';
import {
  createUser,
  findUserByEmail,
  findUserById,
  findUserByWallet,
  findUserWithPasswordByEmail,
  updateUserWalletAddress,
} from '../models/userModel.js';

function formatUser(userRow) {
  return {
    id: userRow.id,
    fullName: userRow.full_name,
    email: userRow.email,
    role: userRow.role,
    walletAddress: userRow.wallet_address,
    createdAt: userRow.created_at,
  };
}

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email,
    },
    env.jwtSecret,
    {
      expiresIn: env.jwtExpiresIn,
    }
  );
}

export async function registerUser({ fullName, email, password, walletAddress }) {
  const existingEmail = await findUserByEmail(email);
  if (existingEmail) {
    throw new AppError('An account with this email already exists', 409);
  }

  const normalizedWallet = walletAddress ? walletAddress.trim() : null;
  if (normalizedWallet) {
    const existingWallet = await findUserByWallet(normalizedWallet);
    if (existingWallet) {
      throw new AppError('This wallet address is already linked to another account', 409);
    }
  }

  const passwordHash = await bcrypt.hash(password, env.bcryptSaltRounds);

  let created;
  try {
    created = await createUser({
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      walletAddress: normalizedWallet,
    });
  } catch (err) {
    if (err.code === '23505') {
      throw new AppError('Email or wallet address is already registered', 409);
    }
    throw err;
  }

  const token = signAccessToken(created);
  return {
    token,
    user: formatUser(created),
  };
}

export async function loginUser({ email, password }) {
  const userRecord = await findUserWithPasswordByEmail(email.trim().toLowerCase());
  if (!userRecord) {
    throw new AppError('Invalid email or password', 401);
  }

  const passwordMatches = await bcrypt.compare(password, userRecord.password_hash);
  if (!passwordMatches) {
    throw new AppError('Invalid email or password', 401);
  }

  const token = signAccessToken(userRecord);
  return {
    token,
    user: formatUser(userRecord),
  };
}

export async function getCurrentUserProfile(userId) {
  const user = await findUserById(userId);
  if (!user) {
    throw new AppError('Authenticated user not found', 404);
  }
  return formatUser(user);
}

export async function linkUserWallet(userId, walletAddress) {
  const normalized = walletAddress.trim();
  const existingOwner = await findUserByWallet(normalized);
  if (existingOwner && existingOwner.id !== userId) {
    throw new AppError('This wallet address is already linked to another account', 409);
  }

  const updated = await updateUserWalletAddress(userId, normalized);
  if (!updated) {
    throw new AppError('User account not found', 404);
  }
  return formatUser(updated);
}
