import { pool } from './db.js';
import { config } from './config.js';

const allowedColumns = new Map([
  ['firstName', 'first_name'], ['lastName', 'last_name'], ['username', 'username'],
  ['email', 'email'], ['country', 'country'], ['registrationStep', 'registration_step'],
  ['registrationCompletedAt', 'registration_completed_at'], ['termsAcceptedAt', 'terms_accepted_at'],
  ['trialStartedAt', 'trial_started_at'], ['trialEndsAt', 'trial_ends_at'],
  ['role', 'role'], ['isPaid', 'is_paid'], ['planCode', 'plan_code'], ['subscriptionStatus', 'subscription_status'],
  ['subscriptionExpiresAt', 'subscription_expires_at'], ['adminSessionUntil', 'admin_session_until'], ['pendingAction', 'pending_action'], ['pendingPayload', 'pending_payload'],
  ['lastSeenAt', 'last_seen_at']
]);

function toUser(row) {
  if (!row) return null;
  return {
    id: String(row.telegram_id), telegramId: String(row.telegram_id),
    firstName: row.first_name, lastName: row.last_name, username: row.username,
    email: row.email, country: row.country, role: row.role, registrationStep: row.registration_step,
    registrationCompletedAt: row.registration_completed_at, termsAcceptedAt: row.terms_accepted_at,
    trialStartedAt: row.trial_started_at, trialEndsAt: row.trial_ends_at,
    is_paid: Number(row.is_paid), isPaid: Number(row.is_paid) === 1,
    planCode: row.plan_code, subscriptionStatus: row.subscription_status,
    subscriptionExpiresAt: row.subscription_expires_at, adminSessionUntil: row.admin_session_until, pendingAction: row.pending_action, pendingPayload: row.pending_payload,
    lastSeenAt: row.last_seen_at, createdAt: row.created_at, updatedAt: row.updated_at
  };
}

export async function ensureUser(from) {
  const id = String(from.id);
  await pool.execute(
    `INSERT INTO users (telegram_id, first_name, last_name, username, registration_step, last_seen_at)
     VALUES (?, ?, ?, ?, 'not_started', UTC_TIMESTAMP())
     ON DUPLICATE KEY UPDATE
       first_name = IF(registration_step = 'deleted', first_name, IF(VALUES(first_name) <> '', VALUES(first_name), first_name)),
       last_name = IF(registration_step = 'deleted', last_name, IF(VALUES(last_name) <> '', VALUES(last_name), last_name)),
       username = IF(registration_step = 'deleted', username, VALUES(username)), last_seen_at = UTC_TIMESTAMP()`,
    [id, String(from.first_name || '').slice(0, 80), String(from.last_name || '').slice(0, 80), from.username || null]
  );
  if(config.adminIds.has(id)) await pool.execute("UPDATE users SET role = 'admin' WHERE telegram_id = ?",[id]);
  return getUser(id);
}

export async function getUser(telegramId) {
  const id=String(telegramId);
  const [rows] = await pool.execute('SELECT * FROM users WHERE telegram_id = ?', [id]);
  const row=rows[0];
  if(row && Number(row.is_paid)===1 && row.subscription_expires_at && new Date(row.subscription_expires_at).getTime()<=Date.now()) {
    await pool.execute("UPDATE users SET is_paid=0, plan_code='free', subscription_status='expired' WHERE telegram_id=? AND is_paid=1",[id]);
    row.is_paid=0; row.plan_code='free'; row.subscription_status='expired';
  }
  return toUser(row);
}

export async function saveUser(telegramId, patch) {
  const id = String(telegramId);
  const entries = Object.entries(patch).filter(([key]) => allowedColumns.has(key));
  if (!entries.length) return getUser(id);
  const columns = entries.map(([key]) => allowedColumns.get(key));
  const values = entries.map(([key, value]) => {
    if (key === 'isPaid' || key === 'is_paid') return value ? 1 : 0;
    return value;
  });
  const updates = columns.map(column => `${column} = VALUES(${column})`).join(', ');
  await pool.execute(
    `INSERT INTO users (telegram_id, ${columns.join(', ')}) VALUES (?, ${columns.map(() => '?').join(', ')})
     ON DUPLICATE KEY UPDATE ${updates}`,
    [id, ...values]
  );
  if(config.adminIds.has(id)) await pool.execute("UPDATE users SET role = 'admin' WHERE telegram_id = ?",[id]);
  return getUser(id);
}

export async function getUsers() {
  const [rows] = await pool.query('SELECT * FROM users ORDER BY created_at DESC LIMIT 5000');
  return rows.map(toUser);
}

export async function setRegistrationStep(id, step) {
  await pool.execute('UPDATE users SET registration_step = ? WHERE telegram_id = ?', [step, String(id)]);
}

export async function incrementUsage(telegramId, featureCode) {
  await pool.execute(
    `INSERT INTO usage_counters (telegram_id, feature_code, usage_day, request_count)
     VALUES (?, ?, UTC_DATE(), 1)
     ON DUPLICATE KEY UPDATE request_count = request_count + 1`,
    [String(telegramId), String(featureCode).slice(0, 80)]
  );
  const [rows] = await pool.execute(
    'SELECT request_count FROM usage_counters WHERE telegram_id = ? AND feature_code = ? AND usage_day = UTC_DATE()',
    [String(telegramId), String(featureCode).slice(0, 80)]
  );
  return Number(rows[0]?.request_count || 0);
}

export async function consumeRateLimit(telegramId, scope, limit, windowSeconds = 60) {
  const id = String(telegramId);
  const scopeName = String(scope).slice(0, 80);
  const seconds = Math.max(1, Math.min(86400, Number(windowSeconds) || 60));
  await pool.execute(
    `INSERT INTO rate_limits (telegram_id, scope_name, window_started_at, request_count)
     VALUES (?, ?, UTC_TIMESTAMP(), 1)
     ON DUPLICATE KEY UPDATE
       request_count = IF(window_started_at <= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${seconds} SECOND), 1, request_count + 1),
       window_started_at = IF(window_started_at <= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${seconds} SECOND), UTC_TIMESTAMP(), window_started_at)`,
    [id, scopeName]
  );
  const [rows] = await pool.execute(
    'SELECT request_count FROM rate_limits WHERE telegram_id = ? AND scope_name = ?',
    [id, scopeName]
  );
  return Number(rows[0]?.request_count || 0) <= limit;
}

export async function createPendingPayment({ txRef, telegramId, planCode, amount, currency }) {
  await pool.execute(
    `INSERT INTO payments (tx_ref, telegram_id, plan_code, amount, currency, payment_status)
     VALUES (?, ?, ?, ?, ?, 'pending')`,
    [txRef, String(telegramId), planCode, amount, currency]
  );
}

export async function attachCheckoutUrl(txRef, checkoutUrl) {
  await pool.execute('UPDATE payments SET checkout_url = ? WHERE tx_ref = ? AND payment_status = ?', [checkoutUrl, txRef, 'pending']);
}

export async function getPaymentByReference(txRef) {
  const [rows] = await pool.execute('SELECT * FROM payments WHERE tx_ref = ? LIMIT 1', [txRef]);
  return rows[0] || null;
}

export async function markPaymentSuccessful({ txRef, transactionId, amount, currency }) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute('SELECT * FROM payments WHERE tx_ref = ? FOR UPDATE', [txRef]);
    const payment = rows[0];
    if (!payment) throw new Error('Payment reference was not found.');
    if (payment.payment_status === 'successful') {
      await connection.commit();
      return { alreadyProcessed: true, telegramId: String(payment.telegram_id), planCode: payment.plan_code };
    }
    if (payment.payment_status !== 'pending') throw new Error('This payment is not in a payable state.');
    if (Number(payment.amount) !== Number(amount) || payment.currency !== currency) {
      throw new Error('Verified payment amount or currency does not match the pending order.');
    }
    await connection.execute(
      `UPDATE payments SET payment_status = 'successful', flutterwave_transaction_id = ?, paid_at = UTC_TIMESTAMP()
       WHERE id = ?`,
      [String(transactionId), payment.id]
    );
    await connection.execute(
      `UPDATE users SET
        plan_code = ?, is_paid = 1, subscription_status = 'active',
        subscription_expires_at = DATE_ADD(
          GREATEST(COALESCE(subscription_expires_at, UTC_TIMESTAMP()), UTC_TIMESTAMP()),
          INTERVAL 1 MONTH
        )
       WHERE telegram_id = ?`,
      [payment.plan_code, String(payment.telegram_id)]
    );
    await connection.commit();
    return { alreadyProcessed: false, telegramId: String(payment.telegram_id), planCode: payment.plan_code };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function addFeedback(telegramId, message) {
  await pool.execute('INSERT INTO feedback (telegram_id, message) VALUES (?, ?)', [String(telegramId), message]);
}

export async function deleteUserProfile(telegramId) {
  // Keep payment/audit records; remove user-submitted feedback and personal profile fields.
  const id=String(telegramId);
  await pool.execute('DELETE FROM feedback WHERE telegram_id = ?', [id]);
  await pool.execute('DELETE FROM usage_counters WHERE telegram_id = ?', [id]);
  await pool.execute('DELETE FROM rate_limits WHERE telegram_id = ?', [id]);
  await pool.execute(
    `UPDATE users SET first_name = '', last_name = '', username = NULL, email = NULL, country = NULL,
      registration_step = 'deleted', registration_completed_at = NULL, terms_accepted_at = NULL,
      pending_action = NULL, pending_payload = NULL, admin_session_until = NULL,
      is_paid = 0, plan_code = 'free', subscription_status = 'cancelled', subscription_expires_at = NULL
     WHERE telegram_id = ?`,
    [id]
  );
}

export const storageMode = 'mysql';
