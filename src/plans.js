import { config } from './config.js';

export const PLANS = Object.freeze({
  free: {
    code: 'free', label: 'Free', price: null,
    description: 'Everyday utilities with daily limits.',
    dailyLimit: config.freeDailyLimit,
    features: ['calculator', 'weather', 'currency', 'qr', 'url-shortener', 'text-stats', 'password', 'uuid', 'random', 'coinflip', 'dice', 'choose', 'sports-quiz', 'unit', 'slug', 'hash', 'bill-split']
  },
  starter: {
    code: 'starter', label: 'Starter', price: config.plans.starter,
    description: 'AI access and selected productivity features.',
    dailyLimit: config.starterDailyLimit,
    features: ['calculator', 'weather', 'currency', 'qr', 'url-shortener', 'text-stats', 'password', 'uuid', 'random', 'coinflip', 'dice', 'choose', 'sports-quiz', 'unit', 'slug', 'hash', 'bill-split', 'ai', 'summarize', 'translate', 'ocr']
  },
  pro: {
    code: 'pro', label: 'Pro', price: config.plans.pro,
    description: 'More AI and media productivity tools.',
    dailyLimit: config.proDailyLimit,
    features: ['calculator', 'weather', 'currency', 'qr', 'url-shortener', 'text-stats', 'password', 'uuid', 'random', 'coinflip', 'dice', 'choose', 'sports-quiz', 'unit', 'slug', 'hash', 'bill-split', 'ai', 'summarize', 'translate', 'ocr', 'tts', 'transcribe']
  },
  ultimate: {
    code: 'ultimate', label: 'Ultimate', price: config.plans.ultimate,
    description: 'All listed tools, with the highest tier allowance.',
    dailyLimit: Infinity,
    features: ['*']
  }
});

export function isTrialActive(user) {
  return Boolean(user?.trialEndsAt && new Date(user.trialEndsAt).getTime() > Date.now());
}

export function isSubscriptionActive(user) {
  return Boolean(
    user?.is_paid &&
    user.subscriptionStatus === 'active' &&
    user.subscriptionExpiresAt &&
    new Date(user.subscriptionExpiresAt).getTime() > Date.now()
  );
}

export function effectivePlan(user) {
  if (isTrialActive(user)) return 'ultimate';
  if (isSubscriptionActive(user) && PLANS[user.planCode]) return user.planCode;
  return 'free';
}

export function canUseFeature(user, featureCode) {
  const plan = PLANS[effectivePlan(user)] || PLANS.free;
  return plan.features.includes('*') || plan.features.includes(featureCode);
}

export function dailyLimitFor(user) {
  return PLANS[effectivePlan(user)]?.dailyLimit ?? config.freeDailyLimit;
}
