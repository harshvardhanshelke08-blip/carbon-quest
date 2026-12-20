export const ACTIVITY_CATEGORIES = [
  'Tree Plantation',
  'Solar Energy',
  'Recycling',
  'River Cleaning',
  'Rainwater Harvesting',
  'Organic Farming',
  'Community Gardening',
];

export function shortenAddress(address) {
  if (!address || address.length < 12) return address || 'Not connected';
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
