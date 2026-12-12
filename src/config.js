const parsePositiveInt = (value, fallback, name) => {
  const parsed = Number.parseInt(value ?? String(fallback), 10);
  if (!Number.isInteger(parsed) || parsed < 1) throw new Error(`${name} must be a positive integer.`);
  return parsed;
};

const parsePrice = value => {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) throw new Error('Plan prices must be positive USD amounts.');
  return Number(amount.toFixed(2));
};

const adminIds = new Set(
  (process.env.ADMIN_IDS || '').split(',').map(value => value.trim()).filter(value => /^\d+$/.test(value))
);

if (!process.env.TELEGRAM_BOT_TOKEN) throw new Error('Missing TELEGRAM_BOT_TOKEN.');
if (!process.env.DB_HOST || !process.env.DB_NAME || !process.env.DB_USER) {
  throw new Error('Configure DB_HOST, DB_NAME and DB_USER in .env before starting the bot.');
}
if (process.env.ADMIN_PASSKEY_SHA256 && !/^[a-f0-9]{64}$/i.test(process.env.ADMIN_PASSKEY_SHA256.trim())) {
  throw new Error('ADMIN_PASSKEY_SHA256 must be a 64-character SHA-256 hex digest.');
}

export const config = Object.freeze({
  botToken: process.env.TELEGRAM_BOT_TOKEN,
  webhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET || '',
  appUrl: (process.env.APP_URL || '').replace(/\/$/, ''),
  polling: String(process.env.POLLING || 'false').toLowerCase() === 'true',
  adminIds,
  adminPasskeySha256: (process.env.ADMIN_PASSKEY_SHA256 || '').trim().toLowerCase(),
  db: {
    host: process.env.DB_HOST,
    port: parsePositiveInt(process.env.DB_PORT, 3306, 'DB_PORT'),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASS || '',
    charset: process.env.DB_CHARSET || 'utf8mb4',
    connectionLimit: parsePositiveInt(process.env.DB_CONNECTION_LIMIT, 10, 'DB_CONNECTION_LIMIT')
  },
  flutterwave: {
    secretKey: process.env.FLW_SECRET_KEY || '',
    secretHash: process.env.FLW_SECRET_HASH || '',
    currency: (process.env.FLW_CURRENCY || 'USD').toUpperCase(),
    callbackUrl: process.env.FLW_CALLBACK_URL || `${(process.env.APP_URL || '').replace(/\/$/, '')}/api/payment-callback`,
    paymentOptions: process.env.FLW_PAYMENT_OPTIONS || 'card'
  },
  plans: {
    starter: parsePrice(process.env.PLAN_STARTER_USD),
    pro: parsePrice(process.env.PLAN_PRO_USD),
    ultimate: parsePrice(process.env.PLAN_ULTIMATE_USD)
  },
  openAiKey: process.env.OPENAI_API_KEY || '',
  openAiModel: process.env.OPENAI_MODEL || 'gpt-5-mini',
  transcriptionModel: process.env.OPENAI_TRANSCRIPTION_MODEL || 'whisper-1',
  integrations: {
    libreTranslateUrl: (process.env.LIBRETRANSLATE_URL || '').replace(/\/$/, ''),
    libreTranslateKey: process.env.LIBRETRANSLATE_API_KEY || '',
    ocrSpaceKey: process.env.OCR_SPACE_API_KEY || '',
    removeBgKey: process.env.REMOVE_BG_API_KEY || '',
    elevenLabsKey: process.env.ELEVENLABS_API_KEY || '',
    elevenLabsVoiceId: process.env.ELEVENLABS_VOICE_ID || '',
    ffmpegPath: process.env.FFMPEG_PATH || 'ffmpeg',
    pdfToPpmPath: process.env.PDFTOPPM_PATH || 'pdftoppm',
    tempDir: process.env.MEDIA_TEMP_DIR || './tmp'
  },
  botName: process.env.BOT_NAME || 'ITH MultiTask Bot',
  supportContact: process.env.SUPPORT_CONTACT || 'Contact the bot administrator.',
  adminLogChatId: process.env.ADMIN_LOG_CHAT_ID || '',
  maxMessageLength: parsePositiveInt(process.env.MAX_MESSAGE_LENGTH, 12000, 'MAX_MESSAGE_LENGTH'),
  rateLimitPerMinute: parsePositiveInt(process.env.RATE_LIMIT_PER_MINUTE, 20, 'RATE_LIMIT_PER_MINUTE'),
  freeDailyLimit: parsePositiveInt(process.env.FREE_DAILY_LIMIT, 25, 'FREE_DAILY_LIMIT'),
  starterDailyLimit: parsePositiveInt(process.env.STARTER_DAILY_LIMIT, 80, 'STARTER_DAILY_LIMIT'),
  proDailyLimit: parsePositiveInt(process.env.PRO_DAILY_LIMIT, 250, 'PRO_DAILY_LIMIT')
});
