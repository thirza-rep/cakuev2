-- ==============================================================
-- CAKUE DATABASE SCHEMA (PostgreSQL - 100% ACID & Multi-Tenant Sync)
-- ==============================================================

-- 1. Tabel Cabang & Lokasi
CREATE TABLE IF NOT EXISTS branches (
    id VARCHAR(100) PRIMARY KEY,
    owner_email VARCHAR(150),
    code VARCHAR(30),
    name VARCHAR(100) NOT NULL,
    type VARCHAR(20) NOT NULL CHECK (type IN ('warehouse', 'branch')),
    city VARCHAR(100),
    address TEXT,
    phone VARCHAR(30),
    status VARCHAR(20) DEFAULT 'open',
    manager_name VARCHAR(100),
    operating_hours VARCHAR(60),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Master Produk (Terisolasi per owner_email)
CREATE TABLE IF NOT EXISTS products (
    id VARCHAR(150) PRIMARY KEY,
    owner_email VARCHAR(150),
    client_id VARCHAR(60),
    sku VARCHAR(60) NOT NULL,
    name VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL,
    cost_price NUMERIC(15, 2) NOT NULL,
    selling_price NUMERIC(15, 2) NOT NULL,
    central_stock INT DEFAULT 0,
    min_alert_qty INT DEFAULT 10,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Stok Per Cabang (Materialized current branch stock per tenant)
CREATE TABLE IF NOT EXISTS branch_stocks (
    owner_email VARCHAR(150) NOT NULL,
    branch_id VARCHAR(100) NOT NULL,
    product_id VARCHAR(150) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    client_product_id VARCHAR(60) NOT NULL,
    qty INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (owner_email, branch_id, product_id)
);

-- 4. INVENTORY MOVEMENT LEDGER (Mutasi Stok Presisi)
CREATE TABLE IF NOT EXISTS inventory_ledger (
    id BIGSERIAL PRIMARY KEY,
    owner_email VARCHAR(150),
    ledger_id VARCHAR(80),
    product_id VARCHAR(150) REFERENCES products(id) ON DELETE CASCADE,
    client_product_id VARCHAR(60),
    product_name VARCHAR(150),
    sku VARCHAR(60),
    branch_id VARCHAR(100),
    location_name VARCHAR(150),
    action_type VARCHAR(20),
    qty INT DEFAULT 0,
    change_qty INT NOT NULL,
    reference_type VARCHAR(50) NOT NULL,
    reference_id VARCHAR(100),
    notes TEXT,
    actor_role VARCHAR(100),
    balance_after INT DEFAULT 0,
    event_timestamp VARCHAR(30),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. SURAT JALAN & TRANSFER ANTAR CABANG
CREATE TABLE IF NOT EXISTS stock_transfers (
    id VARCHAR(150) PRIMARY KEY,
    owner_email VARCHAR(150),
    client_id VARCHAR(60),
    date_str VARCHAR(30),
    from_branch_id VARCHAR(100),
    to_branch_id VARCHAR(100),
    from_name VARCHAR(150),
    to_name VARCHAR(150),
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    driver_name VARCHAR(100),
    status VARCHAR(20) NOT NULL CHECK (status IN ('DRAFT', 'IN_TRANSIT', 'RECEIVED')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    received_at TIMESTAMP
);

-- 6. DOUBLE-ENTRY FINANCIAL BOOKKEEPING (Buku Besar Keuangan)
CREATE TABLE IF NOT EXISTS accounts (
    id VARCHAR(150) PRIMARY KEY,
    owner_email VARCHAR(150),
    client_id VARCHAR(60),
    name VARCHAR(100) NOT NULL,
    type VARCHAR(30) NOT NULL CHECK (type IN ('CASH', 'BANK', 'EWALLET', 'RECEIVABLE', 'PAYABLE', 'EQUITY', 'REVENUE', 'EXPENSE')),
    account_group VARCHAR(20) DEFAULT 'cash',
    icon VARCHAR(50) DEFAULT 'Wallet',
    current_balance NUMERIC(15, 2) DEFAULT 0.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS journal_entries (
    id BIGSERIAL PRIMARY KEY,
    owner_email VARCHAR(150),
    tx_id VARCHAR(80),
    transaction_date DATE NOT NULL,
    tx_time VARCHAR(20),
    category VARCHAR(100),
    description TEXT NOT NULL,
    tx_type VARCHAR(20),
    amount NUMERIC(15, 2) DEFAULT 0.00,
    account_name VARCHAR(120),
    tag VARCHAR(80),
    verified BOOLEAN DEFAULT TRUE,
    reference_no VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS journal_lines (
    id BIGSERIAL PRIMARY KEY,
    journal_id BIGINT REFERENCES journal_entries(id) ON DELETE CASCADE,
    account_id VARCHAR(150) REFERENCES accounts(id) ON DELETE CASCADE,
    debit NUMERIC(15, 2) DEFAULT 0.00,
    credit NUMERIC(15, 2) DEFAULT 0.00
);

-- 7. POS ORDERS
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

-- 8. UTANG & PIUTANG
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

-- 9. ASET TETAP & DEPRESIASI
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

-- 10. PENGATURAN PER USER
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

-- 10b. AUTO-REKAP NOTIFIKASI BANK & E-WALLET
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

-- 11. USER SESSIONS & HAK AKSES (RBAC)
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(50) PRIMARY KEY,
    username VARCHAR(50) UNIQUE,
    email VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(30),
    company_name VARCHAR(150),
    phone_verified BOOLEAN DEFAULT TRUE,
    otp_code VARCHAR(10),
    otp_expires_at TIMESTAMP,
    is_profile_complete BOOLEAN DEFAULT TRUE,
    password_hash VARCHAR(255),
    account_type VARCHAR(20) NOT NULL CHECK (account_type IN ('personal', 'business')),
    role VARCHAR(30) NOT NULL CHECK (role IN ('superadmin', 'owner', 'manager', 'cashier', 'warehouse', 'personal')),
    branch_id VARCHAR(50) REFERENCES branches(id),
    avatar_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_login TIMESTAMP
);

-- Seed Data Cabang & Gudang Jogja (Shared Default)
INSERT INTO branches (id, code, name, type, city, address, phone, status, manager_name, operating_hours) VALUES
('jogja-wh', 'WH-JOG', 'Gudang Pusat Jogja (Hub Distribusi)', 'warehouse', 'Sleman, DIY', 'Kawasan Pergudangan Maguwoharjo, Sleman, D.I. Yogyakarta', '0811-2233-4455', 'open', 'Hendra Wijaya', '24 Jam Operasional'),
('jogja-1', 'JOG-01', 'Cabang 1 - Malioboro', 'branch', 'Kota Yogyakarta', 'Jl. Malioboro No. 12, Danurejan, Kota Yogyakarta', '0812-9988-7711', 'open', 'Ahmad Fauzi', '08:00 - 23:00 WIB'),
('jogja-2', 'JOG-02', 'Cabang 2 - Gejayan', 'branch', 'Sleman, DIY', 'Jl. Affandi (Gejayan) No. 45, Caturtunggal, Sleman, D.I. Yogyakarta', '0813-7766-5544', 'open', 'Siti Rahmawati', '08:00 - 22:30 WIB'),
('jogja-3', 'JOG-03', 'Cabang 3 - Kaliurang', 'branch', 'Sleman, DIY', 'Jl. Kaliurang KM 5.2 No. 8, Sinduadi, Mlati, Sleman, D.I. Yogyakarta', '0815-4433-2211', 'open', 'Rian Santoso', '07:30 - 23:00 WIB'),
('jogja-4', 'JOG-04', 'Cabang 4 - Seturan', 'branch', 'Sleman, DIY', 'Jl. Seturan Raya No. 23, Kledokan, Caturtunggal, Sleman, D.I. Yogyakarta', '0816-1234-5678', 'open', 'Dimas Kurniawan', '09:00 - 24:00 WIB'),
('jogja-5', 'JOG-05', 'Cabang 5 - Kotagede', 'branch', 'Kota Yogyakarta', 'Jl. Mondorakan No. 17, Kotagede, Kota Yogyakarta', '0817-9876-5432', 'open', 'Tri Haryanto', '08:00 - 21:30 WIB'),
('jogja-6', 'JOG-06', 'Cabang 6 - Bantul', 'branch', 'Bantul, DIY', 'Jl. Jend. Sudirman No. 88, Nyeparan, Bantul, D.I. Yogyakarta', '0818-5544-3322', 'open', 'Bambang Sutrisno', '08:00 - 22:00 WIB')
ON CONFLICT (id) DO UPDATE SET
  code = COALESCE(branches.code, EXCLUDED.code),
  name = EXCLUDED.name,
  type = EXCLUDED.type,
  city = COALESCE(branches.city, EXCLUDED.city),
  address = EXCLUDED.address;
