import { pool } from './db.js'

/**
 * Ensures all multi-tenant relational tables, columns, and indexes exist
 * non-destructively on startup against existing PostgreSQL volumes.
 */
export async function ensureSchema() {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    // 1. Expand existing column widths & drop overly-rigid cross-tenant constraints
    await client.query(`
      ALTER TABLE branches ALTER COLUMN id TYPE VARCHAR(100);
      ALTER TABLE branches ADD COLUMN IF NOT EXISTS owner_email VARCHAR(150);
      ALTER TABLE branches ADD COLUMN IF NOT EXISTS code VARCHAR(30);
      ALTER TABLE branches ADD COLUMN IF NOT EXISTS city VARCHAR(100);
      ALTER TABLE branches ADD COLUMN IF NOT EXISTS phone VARCHAR(30);
      ALTER TABLE branches ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'open';
      ALTER TABLE branches ADD COLUMN IF NOT EXISTS manager_name VARCHAR(100);
      ALTER TABLE branches ADD COLUMN IF NOT EXISTS operating_hours VARCHAR(60);

      ALTER TABLE users ADD COLUMN IF NOT EXISTS company_name VARCHAR(150);

      ALTER TABLE accounts ALTER COLUMN id TYPE VARCHAR(150);
      ALTER TABLE journal_lines ALTER COLUMN account_id TYPE VARCHAR(150);
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS owner_email VARCHAR(150);
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS client_id VARCHAR(60);
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS account_group VARCHAR(20) DEFAULT 'cash';
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS icon VARCHAR(50) DEFAULT 'Wallet';
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

      ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS owner_email VARCHAR(150);
      ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS tx_id VARCHAR(80);
      ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS tx_time VARCHAR(20);
      ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS category VARCHAR(100);
      ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS tx_type VARCHAR(20);
      ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS amount NUMERIC(15, 2) DEFAULT 0.00;
      ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS account_name VARCHAR(120);
      ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS tag VARCHAR(80);
      ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS verified BOOLEAN DEFAULT TRUE;

      ALTER TABLE products DROP CONSTRAINT IF EXISTS products_sku_key;
      ALTER TABLE products ALTER COLUMN id TYPE VARCHAR(150);
      ALTER TABLE inventory_ledger ALTER COLUMN product_id TYPE VARCHAR(150);
      ALTER TABLE products ADD COLUMN IF NOT EXISTS owner_email VARCHAR(150);
      ALTER TABLE products ADD COLUMN IF NOT EXISTS client_id VARCHAR(60);
      ALTER TABLE products ADD COLUMN IF NOT EXISTS central_stock INT DEFAULT 0;

      ALTER TABLE inventory_ledger DROP CONSTRAINT IF EXISTS inventory_ledger_branch_id_fkey;
      ALTER TABLE inventory_ledger ALTER COLUMN branch_id TYPE VARCHAR(100);
      ALTER TABLE inventory_ledger ADD COLUMN IF NOT EXISTS owner_email VARCHAR(150);
      ALTER TABLE inventory_ledger ADD COLUMN IF NOT EXISTS ledger_id VARCHAR(80);
      ALTER TABLE inventory_ledger ADD COLUMN IF NOT EXISTS client_product_id VARCHAR(60);
      ALTER TABLE inventory_ledger ADD COLUMN IF NOT EXISTS product_name VARCHAR(150);
      ALTER TABLE inventory_ledger ADD COLUMN IF NOT EXISTS sku VARCHAR(60);
      ALTER TABLE inventory_ledger ADD COLUMN IF NOT EXISTS location_name VARCHAR(150);
      ALTER TABLE inventory_ledger ADD COLUMN IF NOT EXISTS action_type VARCHAR(20);
      ALTER TABLE inventory_ledger ADD COLUMN IF NOT EXISTS qty INT DEFAULT 0;
      ALTER TABLE inventory_ledger ADD COLUMN IF NOT EXISTS actor_role VARCHAR(100);
      ALTER TABLE inventory_ledger ADD COLUMN IF NOT EXISTS balance_after INT DEFAULT 0;
      ALTER TABLE inventory_ledger ADD COLUMN IF NOT EXISTS event_timestamp VARCHAR(30);

      ALTER TABLE stock_transfers DROP CONSTRAINT IF EXISTS stock_transfers_from_branch_id_fkey;
      ALTER TABLE stock_transfers DROP CONSTRAINT IF EXISTS stock_transfers_to_branch_id_fkey;
      ALTER TABLE stock_transfers ALTER COLUMN id TYPE VARCHAR(150);
      ALTER TABLE stock_transfers ALTER COLUMN from_branch_id TYPE VARCHAR(100);
      ALTER TABLE stock_transfers ALTER COLUMN to_branch_id TYPE VARCHAR(100);
      ALTER TABLE stock_transfers ADD COLUMN IF NOT EXISTS owner_email VARCHAR(150);
      ALTER TABLE stock_transfers ADD COLUMN IF NOT EXISTS client_id VARCHAR(60);
      ALTER TABLE stock_transfers ADD COLUMN IF NOT EXISTS date_str VARCHAR(30);
      ALTER TABLE stock_transfers ADD COLUMN IF NOT EXISTS from_name VARCHAR(150);
      ALTER TABLE stock_transfers ADD COLUMN IF NOT EXISTS to_name VARCHAR(150);
      ALTER TABLE stock_transfers ADD COLUMN IF NOT EXISTS items JSONB NOT NULL DEFAULT '[]'::jsonb;
    `)

    // 2. Create new relational tables
    await client.query(`
      CREATE TABLE IF NOT EXISTS branch_stocks (
        owner_email VARCHAR(150) NOT NULL,
        branch_id VARCHAR(100) NOT NULL,
        product_id VARCHAR(150) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        client_product_id VARCHAR(60) NOT NULL,
        qty INT NOT NULL DEFAULT 0,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (owner_email, branch_id, product_id)
      );

      CREATE TABLE IF NOT EXISTS pos_orders (
        id VARCHAR(150) PRIMARY KEY,
        owner_email VARCHAR(150) NOT NULL,
        client_id VARCHAR(60) NOT NULL,
        order_date VARCHAR(30),
        branch_id VARCHAR(100),
        branch_name VARCHAR(150),
        customer VARCHAR(150),
        phone VARCHAR(50),
        items JSONB NOT NULL DEFAULT '[]'::jsonb,
        subtotal NUMERIC(15, 2) DEFAULT 0.00,
        discount NUMERIC(15, 2) DEFAULT 0.00,
        tax NUMERIC(15, 2) DEFAULT 0.00,
        total NUMERIC(15, 2) DEFAULT 0.00,
        payment_method VARCHAR(30),
        cash_given NUMERIC(15, 2) DEFAULT 0.00,
        change_due NUMERIC(15, 2) DEFAULT 0.00,
        cashier_name VARCHAR(100),
        status VARCHAR(30) DEFAULT 'PAID',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (owner_email, client_id)
      );

      CREATE TABLE IF NOT EXISTS debts (
        id VARCHAR(150) PRIMARY KEY,
        owner_email VARCHAR(150) NOT NULL,
        client_id VARCHAR(60) NOT NULL,
        contact VARCHAR(150) NOT NULL,
        debt_type VARCHAR(20) NOT NULL CHECK (debt_type IN ('utang', 'piutang')),
        total NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
        paid NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
        due_date VARCHAR(30),
        status VARCHAR(30) DEFAULT 'Belum Lunas',
        account_name VARCHAR(120),
        note TEXT,
        payments JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (owner_email, client_id)
      );

      CREATE TABLE IF NOT EXISTS assets (
        id VARCHAR(150) PRIMARY KEY,
        owner_email VARCHAR(150) NOT NULL,
        client_id VARCHAR(60) NOT NULL,
        name VARCHAR(150) NOT NULL,
        category VARCHAR(80),
        branch VARCHAR(150),
        purchase_date VARCHAR(30),
        cost NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
        useful_life_years INT NOT NULL DEFAULT 1,
        salvage_value NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
        current_value NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
        monthly_depreciation NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
        accumulated_depreciation NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (owner_email, client_id)
      );

      CREATE TABLE IF NOT EXISTS user_settings (
        owner_email VARCHAR(150) PRIMARY KEY,
        app_name VARCHAR(100),
        app_subtitle VARCHAR(150),
        app_logo TEXT,
        user_address TEXT,
        maps_coordinates VARCHAR(80),
        user_pin VARCHAR(20),
        receipt_settings JSONB,
        financial_settings JSONB,
        whatsapp_settings JSONB,
        staff_list JSONB,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS captured_notifications (
        id VARCHAR(150) PRIMARY KEY,
        owner_email VARCHAR(150) NOT NULL,
        dedup_hash VARCHAR(128) NOT NULL,
        source VARCHAR(40) NOT NULL DEFAULT 'android_notif',
        package_name VARCHAR(150),
        provider VARCHAR(60) NOT NULL,
        raw_title TEXT,
        raw_text TEXT NOT NULL,
        tx_type VARCHAR(20),
        amount NUMERIC(15, 2) DEFAULT 0.00,
        account_name VARCHAR(120),
        category VARCHAR(100),
        merchant_or_sender VARCHAR(150),
        confidence NUMERIC(4, 2) DEFAULT 0.00,
        status VARCHAR(30) NOT NULL DEFAULT 'pending_review',
        journal_tx_id VARCHAR(80),
        captured_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (owner_email, dedup_hash)
      );

      CREATE TABLE IF NOT EXISTS auto_capture_settings (
        owner_email VARCHAR(150) PRIMARY KEY,
        auto_post_enabled BOOLEAN DEFAULT FALSE,
        min_confidence NUMERIC(4, 2) DEFAULT 0.70,
        provider_account_map JSONB NOT NULL DEFAULT '{}'::jsonb,
        webhook_token VARCHAR(100),
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `)

    // 3. Indexes for fast multi-tenant querying & idempotency
    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_accounts_owner_client ON accounts (owner_email, client_id) WHERE owner_email IS NOT NULL AND client_id IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_products_owner_client ON products (owner_email, client_id) WHERE owner_email IS NOT NULL AND client_id IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_journal_owner_txid ON journal_entries (owner_email, tx_id) WHERE owner_email IS NOT NULL AND tx_id IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_owner_lid ON inventory_ledger (owner_email, ledger_id) WHERE owner_email IS NOT NULL AND ledger_id IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_journal_owner_date ON journal_entries (owner_email, transaction_date DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_ledger_owner_created ON inventory_ledger (owner_email, id DESC);
      CREATE INDEX IF NOT EXISTS idx_captured_owner_created ON captured_notifications (owner_email, created_at DESC);
    `)

    // 4. Populate metadata on default Jogja branches if missing
    await client.query(`
      UPDATE branches SET
        code = CASE id
          WHEN 'jogja-wh' THEN 'WH-JOG'
          WHEN 'jogja-1' THEN 'JOG-01'
          WHEN 'jogja-2' THEN 'JOG-02'
          WHEN 'jogja-3' THEN 'JOG-03'
          WHEN 'jogja-4' THEN 'JOG-04'
          WHEN 'jogja-5' THEN 'JOG-05'
          WHEN 'jogja-6' THEN 'JOG-06'
          ELSE COALESCE(code, UPPER(id))
        END,
        city = CASE id
          WHEN 'jogja-1' THEN 'Kota Yogyakarta'
          WHEN 'jogja-5' THEN 'Kota Yogyakarta'
          WHEN 'jogja-6' THEN 'Bantul, DIY'
          ELSE COALESCE(city, 'Sleman, DIY')
        END,
        status = COALESCE(status, 'open'),
        operating_hours = COALESCE(operating_hours, '08:00 - 22:00 WIB')
      WHERE id LIKE 'jogja-%' AND (code IS NULL OR city IS NULL);
    `)

    await client.query('COMMIT')
    console.log('[CAKUE DB] Multi-tenant ACID schema verified & ready.')
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('[CAKUE DB] Schema migration error:', err)
    throw err
  } finally {
    client.release()
  }
}
