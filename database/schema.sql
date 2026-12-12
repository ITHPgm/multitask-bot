CREATE TABLE IF NOT EXISTS users (
  telegram_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  first_name VARCHAR(80) NOT NULL DEFAULT '',
  last_name VARCHAR(80) NOT NULL DEFAULT '',
  username VARCHAR(64) NULL,
  email VARCHAR(254) NULL,
  country VARCHAR(100) NULL,
  registration_step VARCHAR(32) NOT NULL DEFAULT 'not_started',
  registration_completed_at DATETIME NULL,
  terms_accepted_at DATETIME NULL,
  trial_started_at DATETIME NULL,
  trial_ends_at DATETIME NULL,
  role ENUM('user','admin','suspended') NOT NULL DEFAULT 'user',
  is_paid TINYINT(1) NOT NULL DEFAULT 0,
  plan_code ENUM('free','starter','pro','ultimate') NOT NULL DEFAULT 'free',
  subscription_status ENUM('trialing','active','expired','cancelled','free') NOT NULL DEFAULT 'free',
  subscription_expires_at DATETIME NULL,
  admin_session_until DATETIME NULL,
  pending_action VARCHAR(40) NULL,
  pending_payload TEXT NULL,
  last_seen_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_email (email),
  INDEX idx_users_plan_expiry (plan_code, subscription_expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS usage_counters (
  telegram_id BIGINT UNSIGNED NOT NULL,
  feature_code VARCHAR(80) NOT NULL,
  usage_day DATE NOT NULL,
  request_count INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (telegram_id, feature_code, usage_day),
  CONSTRAINT fk_usage_user FOREIGN KEY (telegram_id) REFERENCES users(telegram_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rate_limits (
  telegram_id BIGINT UNSIGNED NOT NULL,
  scope_name VARCHAR(80) NOT NULL,
  window_started_at DATETIME NOT NULL,
  request_count INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (telegram_id, scope_name),
  CONSTRAINT fk_rate_user FOREIGN KEY (telegram_id) REFERENCES users(telegram_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tx_ref VARCHAR(100) NOT NULL UNIQUE,
  flutterwave_transaction_id VARCHAR(80) NULL UNIQUE,
  telegram_id BIGINT UNSIGNED NOT NULL,
  plan_code ENUM('starter','pro','ultimate') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  payment_status ENUM('pending','successful','failed','cancelled') NOT NULL DEFAULT 'pending',
  checkout_url TEXT NULL,
  paid_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_payment_user (telegram_id, created_at),
  CONSTRAINT fk_payment_user FOREIGN KEY (telegram_id) REFERENCES users(telegram_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feedback (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  telegram_id BIGINT UNSIGNED NOT NULL,
  message TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_feedback_user (telegram_id, created_at),
  CONSTRAINT fk_feedback_user FOREIGN KEY (telegram_id) REFERENCES users(telegram_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
