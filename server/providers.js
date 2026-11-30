/**
 * Provider catalog for future authorised financial integrations.
 *
 * Nothing here is connected. Each entry documents the official API, the
 * environment variables a future OAuth implementation would need and the
 * partnership/approval prerequisite. The API reports availability from env
 * presence, and the connect endpoint deliberately returns 501 until a real
 * OAuth flow exists — the UI never shows a fake working connection.
 */
export const PROVIDER_CATALOG = [
  {
    id: 'maya',
    name: 'Maya (PayMaya)',
    category: 'E-wallet',
    api: 'Maya Business / Payments API (partner onboarding required)',
    scopes: ['wallet.balance.read', 'transactions.read'],
    envKey: 'MAYA_CLIENT_ID',
    envKeys: ['MAYA_CLIENT_ID', 'MAYA_CLIENT_SECRET', 'MAYA_REDIRECT_URI'],
    requirement: 'Maya partner account, approved API credentials and OAuth redirect registration.',
    docs: 'https://developers.maya.ph/',
  },
  {
    id: 'gcash',
    name: 'GCash',
    category: 'E-wallet',
    api: 'GCash Open Finance / partner API',
    scopes: ['balance.read', 'transactions.read'],
    envKey: 'GCASH_CLIENT_ID',
    envKeys: ['GCASH_CLIENT_ID', 'GCASH_CLIENT_SECRET', 'GCASH_REDIRECT_URI'],
    requirement: 'GCash enterprise partnership approval before any API access is granted.',
    docs: 'https://www.gcash.com/business',
  },
  {
    id: 'paypal',
    name: 'PayPal',
    category: 'Payments',
    api: 'PayPal REST API (Transactions, Reporting)',
    scopes: ['https://api.paypal.com/v1/reporting/read'],
    envKey: 'PAYPAL_CLIENT_ID',
    envKeys: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'PAYPAL_REDIRECT_URI'],
    requirement: 'PayPal developer app with Log in with PayPal enabled and reporting scopes approved.',
    docs: 'https://developer.paypal.com/api/rest/',
  },
  {
    id: 'youtube',
    name: 'YouTube (Creator revenue)',
    category: 'Creator platform',
    api: 'YouTube Analytics API + YouTube Data API v3 (OAuth 2.0)',
    scopes: ['https://www.googleapis.com/auth/yt-analytics-monetary.readonly'],
    envKey: 'GOOGLE_CLIENT_ID',
    envKeys: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI'],
    requirement: 'Google Cloud project with YouTube Analytics API enabled and OAuth consent screen verified for sensitive scopes.',
    docs: 'https://developers.google.com/youtube/analytics',
  },
  {
    id: 'tiktok',
    name: 'TikTok (Creator)',
    category: 'Creator platform',
    api: 'TikTok for Developers — Creator/Display API',
    scopes: ['user.info.basic'],
    envKey: 'TIKTOK_CLIENT_KEY',
    envKeys: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET', 'TIKTOK_REDIRECT_URI'],
    requirement: 'TikTok developer app review; revenue reporting is not publicly available to third parties.',
    docs: 'https://developers.tiktok.com/',
  },
  {
    id: 'facebook',
    name: 'Facebook / Meta',
    category: 'Creator platform',
    api: 'Meta Graph API — Pages & monetisation insights',
    scopes: ['pages_read_engagement', 'read_insights'],
    envKey: 'META_APP_ID',
    envKeys: ['META_APP_ID', 'META_APP_SECRET', 'META_REDIRECT_URI'],
    requirement: 'Meta app with App Review approval for the requested permissions.',
    docs: 'https://developers.facebook.com/docs/graph-api',
  },
  {
    id: 'bank',
    name: 'Bank accounts (open banking)',
    category: 'Banking',
    api: 'Open-finance aggregator with a licensed local partner',
    scopes: ['accounts.read', 'transactions.read'],
    envKey: 'BANK_AGGREGATOR_KEY',
    envKeys: ['BANK_AGGREGATOR_KEY', 'BANK_AGGREGATOR_SECRET', 'BANK_REDIRECT_URI'],
    requirement: 'Licensed open-banking aggregator contract; FixIt never collects bank passwords.',
    docs: '',
  },
]
