# Adding a feature

1. Create a module in `src/features/`, exporting one function that validates its input.
2. Import it in `src/features/index.js`.
3. Add a `FEATURES` entry with unique `code`, Telegram `command`, category and minimum access tier.
4. Add the public command to `scripts/set-commands.js`.
5. Add handler-specific argument parsing/output in `src/bot.js` if it needs multiple arguments, files or a special Telegram message type.
6. Add tests for invalid and boundary inputs, provider errors and rate/plan gating.
7. Run `npm run check`.

Never put API keys in feature source. Keep them in `.env` and read them through `src/config.js`.
