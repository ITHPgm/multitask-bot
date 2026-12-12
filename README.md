# ITH Telegram MultiTask Bot — upgrade bundle

This bundle replaces the repository's monolithic tools module and Stars-based starter billing with a MySQL-backed, modular feature system and a Flutterwave hosted-checkout integration.

## Important deployment notes

- Node.js 20+ is required.
- MySQL 8+ or a compatible MariaDB version is required.
- Use a persistent Node host or a Vercel deployment with a reachable managed MySQL database.
- Media processing commands that invoke FFmpeg and Poppler require those binaries installed on the machine running the bot. They will not work in a serverless deployment unless you move processing to a separate media worker.
- Provider-backed tools require the corresponding API keys/endpoints in `.env`. They return a clear configuration error until enabled.
- No API key, DB password, admin secret or Flutterwave credential is committed.

## 1. Install

```bash
npm install
cp .env.example .env
# npm install refreshes package-lock.json from the new package.json
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Configure Telegram and MySQL in `.env`. In phpMyAdmin (XAMPP) or MySQL, create the database first:

```sql
CREATE DATABASE ith_telegram_bot CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Set `DB_NAME=ith_telegram_bot` in `.env`. For a default local XAMPP installation, `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_USER=root` and an empty `DB_PASS` may be appropriate; use a restricted database user and strong password in production. Then run:

```bash
npm run migrate
npm run check
npm run set:commands
npm start
```

For webhook deployment, set `POLLING=false`, configure `APP_URL` and `TELEGRAM_WEBHOOK_SECRET`, deploy the app, then run `npm run set:webhook`.

## 2. MySQL configuration and users table

The connection is loaded from `src/config.js` and `src/db.js`. The migration file is `database/schema.sql`. The `users` table includes `is_paid` (`0` or `1`) plus `plan_code`, `subscription_status`, `subscription_expires_at`, `trial_ends_at`, registration fields and terms acceptance.

`is_paid` is maintained for compatibility/reporting. Actual access decisions also check the plan, status and expiry; never trust the Boolean flag by itself.

Use a restricted MySQL database user in production. Do not run the bot as the MySQL root user. Prepared statements are used for user input; SQL table/column names are selected from fixed allow-lists.

## 3. Registration and seven-day trial

`/start` collects first name, last name, email and country, then requests acceptance of `/terms` and `/privacy`. On acceptance, a seven-day full-access trial starts. The registration values are saved in MySQL.

The bot stores account metadata and usage counters, not the content of normal user requests. Configurable greeting/automatic replies run even before a visitor starts registration; `/start` then begins the required registration flow. The start menu includes inline category, plans, feedback and contact buttons. Feedback/contact messages are stored and forwarded to Telegram IDs in `ADMIN_IDS`. Email ownership is not verified by this starter implementation; add an email verification step before using the address for security-sensitive account recovery.

## 4. Subscription tiers and Flutterwave

Set three USD prices:

```env
PLAN_STARTER_USD=...
PLAN_PRO_USD=...
PLAN_ULTIMATE_USD=...
FLW_CURRENCY=USD
FLW_SECRET_KEY=...
# Secret hash configured in Flutterwave Dashboard; webhook expects flutterwave-signature HMAC-SHA256
FLW_SECRET_HASH=...
FLW_CALLBACK_URL=https://your-domain.example/api/payment-callback
```

Prices are deliberately not guessed. A tier is unavailable for checkout until its price is configured.

Checkout uses Flutterwave Standard (`POST /v3/payments`). The server creates a unique `tx_ref`, calculates Flutterwave’s optional `payload_hash` from the server-held order details, and stores a pending order before sending the hosted payment link. The webhook checks the HMAC-SHA256 `flutterwave-signature` over the raw request body, calls Flutterwave's transaction verification endpoint, matches `tx_ref`, currency and amount, then activates the relevant plan in a database transaction. The `payments` table has unique reference and transaction ID constraints for idempotency.

Configure the Flutterwave webhook URL to:

`https://YOUR_HOST/api/flutterwave-webhook`

Set the same random secret hash in Flutterwave Dashboard and `FLW_SECRET_HASH`; the webhook validates Flutterwave’s Base64 HMAC-SHA256 signature. Set the redirect/callback URL to `/api/payment-callback`.

### Renewal model

The current implementation intentionally uses one-time hosted checkouts and grants one month of access per verified payment. Users renew manually through /buy. It does not claim automatic recurring billing or provide a cancellation endpoint for recurring charges. Add and test Flutterwave payment-plan renewal events and cancellation handling before enabling auto-renewal.

### USD eligibility for a Nigerian merchant

Flutterwave documents USD for some flows, but available payment methods and account permissions depend on the merchant's country, currency, and approval status. Confirm that your specific Nigerian Flutterwave account is enabled to collect USD and that the methods you select are offered to your customers before enabling live checkout. A USD plan in your application does not itself guarantee that the merchant account can settle USD. Run sandbox tests and confirm settlement details with Flutterwave.

## 5. Feature catalogue

Feature metadata and access levels are centralised in `src/features/index.js`. Implementations are individual files inside `src/features/`. `tools.js` remains only as a backwards-compatible export barrel.

- Productivity: calculator, QR generator, URL shortener, text stats, bill split, PDF-to-image.
- Daily life: weather.
- Finance: currency converter and bill splitter.
- Developer tools: UUID, slug, SHA-256 hash, random number and unit converter.
- Security: password generator.
- AI: AI assistant and summariser.
- Education: translation and unit conversion.
- Media: OCR, background removal, text-to-speech, audio transcription and video frame extraction.

`starter` receives AI, summarisation, translation and OCR; `pro` adds TTS and transcription; `ultimate` receives all registered features. The seven-day trial temporarily receives ultimate access. Daily request caps still apply to paid tiers except Ultimate; a separate per-minute rate limit applies to every account.

## 6. Media tools and provider requirements

- `ocr.js`: OCR.Space; configure `OCR_SPACE_API_KEY`.
- `background-remover.js`: remove.bg; configure `REMOVE_BG_API_KEY`.
- `translator.js`: a self-hosted or licensed LibreTranslate server; configure `LIBRETRANSLATE_URL` and optional key.
- `text-to-speech.js`: ElevenLabs; configure API key and voice ID.
- `audio-to-text.js`: OpenAI Audio Transcriptions; configure `OPENAI_API_KEY`.
- `pdf-to-image.js`: Poppler `pdftoppm` on a persistent host.
- `video-frames.js`: FFmpeg on a persistent host.

The Telegram file bridge is implemented in `src/media.js`. Users start a task with `/ocr`, `/transcribe`, `/pdfimages`, `/removebg` or `/frames`, then upload the requested media. `/transcribe` accepts supported audio and video uploads; when a video is supplied, FFmpeg extracts its audio before transcription. The bot downloads the file through Telegram's Bot API, enforces supported formats and size limits, runs the provider/local converter, and sends output back. PDF pages are delivered individually and as a ZIP file. Video frames can be selected by timestamp (`/frames 00:01:25, 00:02:40`) or extracted at detected scene changes (`/frames all`). To protect CPU and memory, no more than 12 frames are sent per upload; the scene-detection mode processes up to the first 10 minutes of a video, and selected timestamps must be within 24 hours. Use `/cancel` to clear a pending upload. Telegram's hosted Bot API has download-size limits; this implementation caps files at 20 MB (PDFs 15 MB and images 10 MB), verifies basic file signatures, and caps PDF conversion at 30 pages.

FFmpeg and Poppler are external system packages, not npm packages. They must be installed on a persistent host and be available on PATH (or configured with `FFMPEG_PATH` / `PDFTOPPM_PATH`). Vercel serverless functions are not a suitable environment for these local binaries and large media tasks; run the bot/media worker on a persistent Node server for those features.


### Hosting layout for media features

Run Telegram long polling (`POLLING=true`) on a persistent Node.js host that has FFmpeg and Poppler installed. The same app's public payment callback and Flutterwave webhook endpoints must be reachable over HTTPS; deploy the `api/` routes to a serverless host such as Vercel with the same MySQL and Flutterwave environment settings, and point Flutterwave to those public endpoints. Do not register Telegram's webhook at the same time as long polling. If you choose Telegram webhooks on Vercel instead, note that the serverless functions in this bundle do not package FFmpeg/Poppler or implement a separate queued media worker, so local media conversion commands will not run there without additional infrastructure.

## 7. Security model

- Admin commands are scoped to known numeric `ADMIN_IDS` by `scripts/set-commands.js`, and server-side handler checks are mandatory.
- Numeric Telegram IDs are used rather than usernames because usernames can change.
- `ADMIN_PASSKEY_SHA256` is required to unlock privileged admin commands after numeric `ADMIN_IDS` allowlisting. A successful login opens an eight-hour session. Use a high-entropy random passkey; never hardcode it into JavaScript or commit it. The `/admin_login` message is deleted immediately where Telegram permits, but this is not a substitute for a secret manager or device security.
- Telegram webhook checks `X-Telegram-Bot-Api-Secret-Token`.
- Flutterwave webhook verifies the HMAC-SHA256 `flutterwave-signature` over the raw request body, then verifies the transaction directly with Flutterwave.
- Unique database constraints and a transaction protect payment idempotency.
- Rate limits are stored in MySQL, so restarts do not reset them. Configure a platform WAF/firewall (for example, Vercel Firewall or Cloudflare) in front of public webhook endpoints; the application also validates HTTP methods and webhook secrets. Do not rely on fixed Flutterwave IP allowlists because Flutterwave documents that its webhook IPs can change.
- Text input is length-limited and normalised; messages resembling API keys, access tokens, passwords, private keys, card data or credential-bearing URLs are blocked from external processing. This is a practical filter, not a guarantee that all sensitive information can be detected, especially within uploaded images/audio/video.
- User-provided SQL values are parameterised.
- Logs should contain error summaries only, not prompts, registration details, media contents or credentials.

## 8. Policies

The bot exposes `/terms`, `/privacy` and `/refunds`. These are starter policy texts, not legal advice. Before collecting real payments, replace them with policies identifying the operator, legal basis, data retention periods, provider list, deletion process, refund procedure and governing law.

## 9. Existing repository and rollout

The previous implementation used Telegram Stars and a Redis/JSON store. This upgrade replaces those assumptions with MySQL and Flutterwave. Do not deploy against the existing production bot until you have backed up its data and tested registration, trial expiry, payment success/failure, duplicate webhooks, rate limits, command scopes and support routing in a staging bot.

The bundle is an upgrade overlay. Extract it into a clean copy of your repository and review the differences before replacing production code. Existing payment history from Telegram Stars is not automatically migrated.
