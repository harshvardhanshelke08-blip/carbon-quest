import {
  getCurrentUserProfile,
  linkUserWallet,
  loginUser,
  registerUser,
} from '../services/authService.js';

export async function register(req, res, next) {
  try {
    const { fullName, email, password, walletAddress } = req.body;
    const result = await registerUser({
      fullName,
      email,
      password,
      walletAddress,
    });

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const result = await loginUser({ email, password });

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function me(req, res, next) {
  try {
    const profile = await getCurrentUserProfile(req.user.id);
    res.status(200).json({
      success: true,
      data: { user: profile },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateWallet(req, res, next) {
  try {
    const user = await linkUserWallet(req.user.id, req.body.walletAddress);
    res.status(200).json({
      success: true,
      message: 'Wallet address linked to your account',
      data: { user },
    });
  } catch (err) {
    next(err);
  }
}
