import express from 'express'
import { pool } from './db.js'
import {
  CLEAN_DEFAULT_ACCOUNTS,
  DEMO_ACCOUNTS,
  DEMO_TRANSACTIONS,
  DEMO_DEBTS,
  DEMO_PRODUCTS,
  DEMO_BRANCH_STOCKS,
  DEMO_STOCK_TRANSFERS,
  DEMO_ASSETS,
  DEMO_STOCK_LEDGER,
  DEMO_ORDERS,
  isDemoEmail,
  mapAccountGroupToDbType
} from './seedDefaults.js'

export function createWorkspaceRouter(authenticateToken) {
  const router = express.Router()

  function resolveOwnerEmail(req) {
    const tokenEmail = (req.user?.email || '').toLowerCase().trim()
    const requested = (req.headers['x-workspace-email'] || req.query?.owner_email || '').toLowerCase().trim()
    if (requested && req.user?.role === 'superadmin') {
      return requested
    }
    return tokenEmail
  }

  function dbId(ownerEmail, clientId) {
    return `${ownerEmail}::${clientId}`
  }

  function normalizeDateOnly(dateStr) {
    if (!dateStr) return new Date().toISOString().slice(0, 10)
    const str = String(dateStr).trim().slice(0, 10)
    return /^\d{4}-\d{2}-\d{2}$/.test(str) ? str : new Date().toISOString().slice(0, 10)
  }

  async function upsertAccountRow(client, ownerEmail, acc) {
    const clientId = acc.id || `acc-${Date.now().toString(36)}`
    const fullId = dbId(ownerEmail, clientId)
    const group = (acc.type || 'cash').toLowerCase()
    await client.query(`
      INSERT INTO accounts (id, owner_email, client_id, name, type, account_group, icon, current_balance)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        type = EXCLUDED.type,
        account_group = EXCLUDED.account_group,
        icon = EXCLUDED.icon,
        current_balance = EXCLUDED.current_balance
    `, [fullId, ownerEmail, clientId, acc.name, mapAccountGroupToDbType(group), group, acc.icon || 'Wallet', Number(acc.balance) || 0])
    return fullId
  }

  async function insertJournalTx(client, ownerEmail, tx, accountFullId = null) {
    const txId = tx.id || `TRX-${Date.now().toString().slice(-6)}`
    const txDate = normalizeDateOnly(tx.date)
    const txType = tx.type || 'expense'
    const amount = Number(tx.amount) || 0

    const jRes = await client.query(`
      INSERT INTO journal_entries (
        owner_email, tx_id, transaction_date, tx_time, category, description,
        tx_type, amount, account_name, tag, verified, reference_no
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (owner_email, tx_id) WHERE owner_email IS NOT NULL AND tx_id IS NOT NULL
      DO UPDATE SET
        transaction_date = EXCLUDED.transaction_date,
        category = EXCLUDED.category,
        description = EXCLUDED.description,
        tx_type = EXCLUDED.tx_type,
        amount = EXCLUDED.amount,
        account_name = EXCLUDED.account_name,
        tag = EXCLUDED.tag,
        verified = EXCLUDED.verified
      RETURNING id
    `, [
      ownerEmail,
      txId,
      txDate,
      tx.time || null,
      tx.category || 'Umum',
      tx.desc || 'Transaksi',
      txType,
      amount,
      tx.account || 'Dompet Tunai (Kas Utama)',
      tx.tag || 'Reguler',
      tx.verified !== false,
      tx.referenceNo || txId
    ])

    const journalId = jRes.rows[0].id
    if (accountFullId) {
      await client.query('DELETE FROM journal_lines WHERE journal_id = $1', [journalId])
      const debit = txType === 'income' ? amount : 0
      const credit = txType === 'expense' ? amount : 0
      await client.query(
        'INSERT INTO journal_lines (journal_id, account_id, debit, credit) VALUES ($1, $2, $3, $4)',
        [journalId, accountFullId, debit, credit]
      )
    }
    return journalId
  }

  async function findAccountByNameOrId(client, ownerEmail, accountNameOrId) {
    if (!accountNameOrId) return null
    const res = await client.query(`
      SELECT id, client_id, name, current_balance
      FROM accounts
      WHERE owner_email = $1 AND (client_id = $2 OR LOWER(name) = LOWER($2))
      LIMIT 1
    `, [ownerEmail, accountNameOrId])
    return res.rows[0] || null
  }

  async function seedWorkspaceIfEmpty(client, ownerEmail) {
    const accCheck = await client.query('SELECT count(*)::int AS cnt FROM accounts WHERE owner_email = $1', [ownerEmail])
    if (accCheck.rows[0].cnt > 0) return false

    const demo = isDemoEmail(ownerEmail)
    const accountsToSeed = demo ? DEMO_ACCOUNTS : CLEAN_DEFAULT_ACCOUNTS
    const accMap = new Map()
    for (const acc of accountsToSeed) {
      const fid = await upsertAccountRow(client, ownerEmail, acc)
      accMap.set(acc.name.toLowerCase(), fid)
    }

    if (!demo) return true

    for (const tx of DEMO_TRANSACTIONS) {
      const accFid = accMap.get((tx.account || '').toLowerCase()) || null
      await insertJournalTx(client, ownerEmail, tx, accFid)
    }

    for (const d of DEMO_DEBTS) {
      await client.query(`
        INSERT INTO debts (id, owner_email, client_id, contact, debt_type, total, paid, due_date, status, account_name, note, payments)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb)
        ON CONFLICT (owner_email, client_id) DO NOTHING
      `, [dbId(ownerEmail, d.id), ownerEmail, d.id, d.contact, d.type, d.total, d.paid, d.dueDate, d.status, d.accountName, d.note || '', JSON.stringify(d.payments || [])])
    }

    for (const p of DEMO_PRODUCTS) {
      const pFid = dbId(ownerEmail, p.id)
      await client.query(`
        INSERT INTO products (id, owner_email, client_id, sku, name, category, cost_price, selling_price, central_stock, min_alert_qty)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (id) DO NOTHING
      `, [pFid, ownerEmail, p.id, p.sku, p.name, p.category, p.hpp, p.price, p.centralStock, p.minAlert])
    }

    for (const [bId, prodMap] of Object.entries(DEMO_BRANCH_STOCKS)) {
      for (const [pClientId, qty] of Object.entries(prodMap)) {
        await client.query(`
          INSERT INTO branch_stocks (owner_email, branch_id, product_id, client_product_id, qty)
          VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (owner_email, branch_id, product_id) DO NOTHING
        `, [ownerEmail, bId, dbId(ownerEmail, pClientId), pClientId, qty])
      }
    }

    for (const tf of DEMO_STOCK_TRANSFERS) {
      await client.query(`
        INSERT INTO stock_transfers (id, owner_email, client_id, date_str, from_branch_id, to_branch_id, from_name, to_name, items, driver_name, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
        ON CONFLICT (id) DO NOTHING
      `, [dbId(ownerEmail, tf.id), ownerEmail, tf.id, tf.date, 'jogja-wh', tf.targetBranchId || 'jogja-1', tf.from, tf.to, JSON.stringify(tf.items || []), tf.driver, tf.status])
    }

    for (const a of DEMO_ASSETS) {
      await client.query(`
        INSERT INTO assets (id, owner_email, client_id, name, category, branch, purchase_date, cost, useful_life_years, salvage_value, current_value, monthly_depreciation, accumulated_depreciation, notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        ON CONFLICT (owner_email, client_id) DO NOTHING
      `, [dbId(ownerEmail, a.id), ownerEmail, a.id, a.name, a.category, a.branch, a.purchaseDate, a.cost, a.usefulLifeYears, a.salvageValue, a.currentValue, a.monthlyDepreciation, a.accumulatedDepreciation, a.notes || ''])
    }

    for (const l of DEMO_STOCK_LEDGER) {
      await client.query(`
        INSERT INTO inventory_ledger (owner_email, ledger_id, product_id, client_product_id, product_name, sku, branch_id, location_name, action_type, qty, change_qty, reference_type, notes, actor_role, balance_after, event_timestamp)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
        ON CONFLICT (owner_email, ledger_id) WHERE owner_email IS NOT NULL AND ledger_id IS NOT NULL DO NOTHING
      `, [ownerEmail, l.id, dbId(ownerEmail, l.productId), l.productId, l.productName, l.sku, l.branchId, l.locationName, l.type, l.qty, l.type === 'OUT' ? -l.qty : l.qty, l.type, l.reason, l.actorRole, l.balanceAfter, l.timestamp])
    }

    for (const o of DEMO_ORDERS) {
      await client.query(`
        INSERT INTO pos_orders (id, owner_email, client_id, order_date, branch_name, customer, phone, items, total, payment_method, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11)
        ON CONFLICT (owner_email, client_id) DO NOTHING
      `, [dbId(ownerEmail, o.id), ownerEmail, o.id, o.date, o.branch, o.customer, o.phone, JSON.stringify(o.items || []), o.total, o.paymentMethod, o.status])
    }

    return true
  }

  async function readFullWorkspace(client, ownerEmail) {
    const showSharedDemo = isDemoEmail(ownerEmail) || ownerEmail === 'admin@cakue.id'
    const [accRes, txRes, debtRes, prodRes, bsRes, tfRes, ledRes, astRes, ordRes, brRes, setRes] = await Promise.all([
      client.query('SELECT client_id, id, name, account_group, icon, current_balance FROM accounts WHERE owner_email = $1 ORDER BY created_at ASC, id ASC', [ownerEmail]),
      client.query('SELECT id, tx_id, transaction_date, tx_time, category, description, tx_type, amount, account_name, tag, verified FROM journal_entries WHERE owner_email = $1 ORDER BY transaction_date DESC, id DESC LIMIT 500', [ownerEmail]),
      client.query('SELECT client_id, contact, debt_type, total, paid, due_date, status, account_name, note, payments FROM debts WHERE owner_email = $1 ORDER BY created_at DESC', [ownerEmail]),
      client.query('SELECT client_id, sku, name, category, cost_price, selling_price, central_stock, min_alert_qty FROM products WHERE owner_email = $1 ORDER BY created_at ASC, name ASC', [ownerEmail]),
      client.query('SELECT branch_id, client_product_id, qty FROM branch_stocks WHERE owner_email = $1', [ownerEmail]),
      client.query('SELECT client_id, date_str, from_branch_id, to_branch_id, from_name, to_name, items, driver_name, status FROM stock_transfers WHERE owner_email = $1 ORDER BY created_at DESC', [ownerEmail]),
      client.query('SELECT ledger_id, client_product_id, product_name, sku, branch_id, location_name, action_type, qty, notes, actor_role, balance_after, event_timestamp FROM inventory_ledger WHERE owner_email = $1 ORDER BY id DESC LIMIT 300', [ownerEmail]),
      client.query('SELECT client_id, name, category, branch, purchase_date, cost, useful_life_years, salvage_value, current_value, monthly_depreciation, accumulated_depreciation, notes FROM assets WHERE owner_email = $1 ORDER BY created_at DESC', [ownerEmail]),
      client.query('SELECT client_id, order_date, branch_id, branch_name, customer, phone, items, subtotal, discount, tax, total, payment_method, cash_given, change_due, cashier_name, status FROM pos_orders WHERE owner_email = $1 ORDER BY created_at DESC LIMIT 200', [ownerEmail]),
      client.query("SELECT * FROM branches WHERE owner_email = $1 OR ($2 = TRUE AND owner_email IS NULL AND id NOT IN ('br-1','br-2','br-3','wh-1')) OR id = (SELECT branch_id FROM users WHERE LOWER(email) = $1 LIMIT 1) ORDER BY id ASC", [ownerEmail, showSharedDemo]),
      client.query('SELECT * FROM user_settings WHERE owner_email = $1', [ownerEmail])
    ])

    const branchStocks = {}
    for (const row of bsRes.rows) {
      if (!branchStocks[row.branch_id]) branchStocks[row.branch_id] = {}
      branchStocks[row.branch_id][row.client_product_id] = Number(row.qty) || 0
    }

    return {
      ownerEmail,
      accounts: accRes.rows.map(r => ({
        id: r.client_id || r.id,
        name: r.name,
        balance: Number(r.current_balance) || 0,
        type: (r.account_group || 'cash').toLowerCase(),
        icon: r.icon || 'Wallet'
      })),
      transactions: txRes.rows.map(r => ({
        id: r.tx_id || `TRX-${r.id}`,
        date: r.transaction_date instanceof Date ? r.transaction_date.toISOString().slice(0, 10) : String(r.transaction_date).slice(0, 10),
        time: r.tx_time || undefined,
        category: r.category || 'Umum',
        desc: r.description,
        type: r.tx_type || 'expense',
        amount: Number(r.amount) || 0,
        account: r.account_name || 'Dompet Tunai (Kas Utama)',
        tag: r.tag || 'Reguler',
        verified: r.verified !== false
      })),
      debts: debtRes.rows.map(r => ({
        id: r.client_id,
        contact: r.contact,
        type: r.debt_type,
        total: Number(r.total) || 0,
        paid: Number(r.paid) || 0,
        dueDate: r.due_date,
        status: r.status,
        accountName: r.account_name,
        note: r.note || '',
        payments: Array.isArray(r.payments) ? r.payments : []
      })),
      products: prodRes.rows.map(r => ({
        id: r.client_id,
        sku: r.sku,
        name: r.name,
        category: r.category,
        hpp: Number(r.cost_price) || 0,
        price: Number(r.selling_price) || 0,
        centralStock: Number(r.central_stock) || 0,
        minAlert: Number(r.min_alert_qty) || 10
      })),
      branchStocks,
      stockTransfers: tfRes.rows.map(r => ({
        id: r.client_id,
        date: r.date_str || '',
        from: r.from_name || 'Gudang Pusat Jogja (Hub Distribusi)',
        to: r.to_name || r.to_branch_id,
        targetBranchId: r.to_branch_id,
        items: Array.isArray(r.items) ? r.items : [],
        driver: r.driver_name || 'Armada Logistik Pusat',
        status: r.status
      })),
      stockLedger: ledRes.rows.map(r => ({
        id: r.ledger_id,
        timestamp: r.event_timestamp || '',
        productId: r.client_product_id,
        productName: r.product_name,
        sku: r.sku,
        locationName: r.location_name,
        branchId: r.branch_id,
        type: r.action_type || 'IN',
        qty: Number(r.qty) || 0,
        reason: r.notes || '',
        actorRole: r.actor_role || 'Sistem',
        balanceAfter: Number(r.balance_after) || 0
      })),
      assets: astRes.rows.map(r => ({
        id: r.client_id,
        name: r.name,
        category: r.category,
        branch: r.branch,
        purchaseDate: r.purchase_date,
        cost: Number(r.cost) || 0,
        usefulLifeYears: Number(r.useful_life_years) || 1,
        salvageValue: Number(r.salvage_value) || 0,
        currentValue: Number(r.current_value) || 0,
        monthlyDepreciation: Number(r.monthly_depreciation) || 0,
        accumulatedDepreciation: Number(r.accumulated_depreciation) || 0,
        notes: r.notes || ''
      })),
      posOrders: ordRes.rows.map(r => ({
        id: r.client_id,
        date: r.order_date,
        branch: r.branch_name,
        branchId: r.branch_id,
        customer: r.customer,
        phone: r.phone,
        items: Array.isArray(r.items) ? r.items : [],
        subtotal: Number(r.subtotal) || 0,
        discount: Number(r.discount) || 0,
        tax: Number(r.tax) || 0,
        total: Number(r.total) || 0,
        paymentMethod: r.payment_method,
        cashGiven: Number(r.cash_given) || 0,
        changeDue: Number(r.change_due) || 0,
        cashierName: r.cashier_name,
        status: r.status
      })),
      branches: brRes.rows.map(b => ({
        id: b.id,
        code: b.code || b.id.toUpperCase(),
        name: b.name,
        type: b.type,
        city: b.city || (b.address ? b.address.split(',').pop().trim() : 'D.I. Yogyakarta'),
        address: b.address || '',
        phone: b.phone || '0812-0000-0000',
        status: b.status || 'open',
        managerName: b.manager_name || 'Kepala Cabang',
        operatingHours: b.operating_hours || '08:00 - 22:00 WIB',
        createdAt: b.created_at ? new Date(b.created_at).toISOString().split('T')[0] : '2026-10-21'
      })),
      settings: setRes.rows[0] || null
    }
  }

  // 1. Bootstrap full workspace for logged-in user
  router.get('/workspace/bootstrap', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    if (!ownerEmail) return res.status(400).json({ success: false, message: 'Email workspace tidak ditemukan' })

    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const seeded = await seedWorkspaceIfEmpty(client, ownerEmail)
      await client.query('COMMIT')
      const workspace = await readFullWorkspace(client, ownerEmail)
      res.json({ success: true, seeded, data: workspace })
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  // 2. Import localStorage workspace data to PostgreSQL (idempotent merge)
  router.post('/workspace/import-local', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const payload = req.body || {}
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const accMap = new Map()

      if (Array.isArray(payload.accounts)) {
        for (const acc of payload.accounts) {
          if (!acc?.name) continue
          const fid = await upsertAccountRow(client, ownerEmail, acc)
          accMap.set(acc.name.toLowerCase(), fid)
        }
      }

      if (Array.isArray(payload.transactions)) {
        for (const tx of payload.transactions) {
          if (!tx?.id) continue
          const accFid = accMap.get((tx.account || '').toLowerCase()) || null
          await insertJournalTx(client, ownerEmail, tx, accFid)
        }
      }

      if (Array.isArray(payload.debts)) {
        for (const d of payload.debts) {
          if (!d?.id) continue
          await client.query(`
            INSERT INTO debts (id, owner_email, client_id, contact, debt_type, total, paid, due_date, status, account_name, note, payments)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb)
            ON CONFLICT (owner_email, client_id) DO UPDATE SET
              paid = EXCLUDED.paid, status = EXCLUDED.status, payments = EXCLUDED.payments
          `, [dbId(ownerEmail, d.id), ownerEmail, d.id, d.contact || 'Kontak', d.type || 'utang', Number(d.total) || 0, Number(d.paid) || 0, d.dueDate || '', d.status || 'Belum Lunas', d.accountName || '', d.note || '', JSON.stringify(d.payments || [])])
        }
      }

      if (Array.isArray(payload.products)) {
        for (const p of payload.products) {
          if (!p?.id || !p?.name) continue
          await client.query(`
            INSERT INTO products (id, owner_email, client_id, sku, name, category, cost_price, selling_price, central_stock, min_alert_qty)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            ON CONFLICT (id) DO UPDATE SET
              sku = EXCLUDED.sku, name = EXCLUDED.name, category = EXCLUDED.category,
              cost_price = EXCLUDED.cost_price, selling_price = EXCLUDED.selling_price,
              central_stock = EXCLUDED.central_stock, min_alert_qty = EXCLUDED.min_alert_qty
          `, [dbId(ownerEmail, p.id), ownerEmail, p.id, p.sku || p.id, p.name, p.category || 'Umum', Number(p.hpp) || 0, Number(p.price) || 0, Number(p.centralStock) || 0, Number(p.minAlert) || 10])
        }
      }

      if (payload.branchStocks && typeof payload.branchStocks === 'object') {
        for (const [bId, prodMap] of Object.entries(payload.branchStocks)) {
          if (!prodMap || typeof prodMap !== 'object') continue
          for (const [pClientId, qty] of Object.entries(prodMap)) {
            const pFid = dbId(ownerEmail, pClientId)
            const pExists = await client.query('SELECT 1 FROM products WHERE id = $1', [pFid])
            if (pExists.rows.length > 0) {
              await client.query(`
                INSERT INTO branch_stocks (owner_email, branch_id, product_id, client_product_id, qty)
                VALUES ($1, $2, $3, $4, $5)
                ON CONFLICT (owner_email, branch_id, product_id) DO UPDATE SET qty = EXCLUDED.qty, updated_at = CURRENT_TIMESTAMP
              `, [ownerEmail, bId, pFid, pClientId, Number(qty) || 0])
            }
          }
        }
      }

      if (Array.isArray(payload.stockTransfers)) {
        for (const tf of payload.stockTransfers) {
          if (!tf?.id) continue
          await client.query(`
            INSERT INTO stock_transfers (id, owner_email, client_id, date_str, from_branch_id, to_branch_id, from_name, to_name, items, driver_name, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
            ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status
          `, [dbId(ownerEmail, tf.id), ownerEmail, tf.id, tf.date || '', 'jogja-wh', tf.targetBranchId || 'jogja-1', tf.from || 'Gudang Pusat', tf.to || '', JSON.stringify(tf.items || []), tf.driver || '', tf.status || 'IN_TRANSIT'])
        }
      }

      if (Array.isArray(payload.stockLedger)) {
        for (const l of payload.stockLedger) {
          if (!l?.id) continue
          const pFid = l.productId ? dbId(ownerEmail, l.productId) : null
          const pExists = pFid ? (await client.query('SELECT 1 FROM products WHERE id = $1', [pFid])).rows.length > 0 : false
          if (!pExists) continue
          await client.query(`
            INSERT INTO inventory_ledger (owner_email, ledger_id, product_id, client_product_id, product_name, sku, branch_id, location_name, action_type, qty, change_qty, reference_type, notes, actor_role, balance_after, event_timestamp)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
            ON CONFLICT (owner_email, ledger_id) WHERE owner_email IS NOT NULL AND ledger_id IS NOT NULL DO NOTHING
          `, [ownerEmail, l.id, pFid, l.productId, l.productName || '', l.sku || '', l.branchId || 'central', l.locationName || '', l.type || 'IN', Number(l.qty) || 0, l.type === 'OUT' ? -(Number(l.qty) || 0) : (Number(l.qty) || 0), l.type || 'IN', l.reason || '', l.actorRole || 'Sistem', Number(l.balanceAfter) || 0, l.timestamp || ''])
        }
      }

      if (Array.isArray(payload.assets)) {
        for (const a of payload.assets) {
          if (!a?.id || !a?.name) continue
          await client.query(`
            INSERT INTO assets (id, owner_email, client_id, name, category, branch, purchase_date, cost, useful_life_years, salvage_value, current_value, monthly_depreciation, accumulated_depreciation, notes)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
            ON CONFLICT (owner_email, client_id) DO UPDATE SET
              current_value = EXCLUDED.current_value, accumulated_depreciation = EXCLUDED.accumulated_depreciation
          `, [dbId(ownerEmail, a.id), ownerEmail, a.id, a.name, a.category || 'Mesin & Peralatan', a.branch || '', a.purchaseDate || '', Number(a.cost) || 0, Number(a.usefulLifeYears) || 1, Number(a.salvageValue) || 0, Number(a.currentValue) || 0, Number(a.monthlyDepreciation) || 0, Number(a.accumulatedDepreciation) || 0, a.notes || ''])
        }
      }

      if (Array.isArray(payload.posOrders)) {
        for (const o of payload.posOrders) {
          if (!o?.id) continue
          await client.query(`
            INSERT INTO pos_orders (id, owner_email, client_id, order_date, branch_id, branch_name, customer, phone, items, subtotal, discount, tax, total, payment_method, cash_given, change_due, cashier_name, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14, $15, $16, $17, $18)
            ON CONFLICT (owner_email, client_id) DO NOTHING
          `, [dbId(ownerEmail, o.id), ownerEmail, o.id, o.date || '', o.branchId || null, o.branch || '', o.customer || 'Pelanggan Umum', o.phone || '-', JSON.stringify(o.items || []), Number(o.subtotal) || 0, Number(o.discount) || 0, Number(o.tax) || 0, Number(o.total) || 0, o.paymentMethod || 'CASH', Number(o.cashGiven) || 0, Number(o.changeDue) || 0, o.cashierName || 'Kasir POS', o.status || 'PAID'])
        }
      }

      await client.query('COMMIT')
      const workspace = await readFullWorkspace(client, ownerEmail)
      res.json({ success: true, message: 'Data lokal berhasil disinkronkan ke PostgreSQL.', data: workspace })
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  // 3. POS CHECKOUT (ACID Transaction: Order + Branch Stock + Ledger + Journal + Account Balance)
  router.post('/pos/checkout', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const { order, branchId, targetAccountName, transaction } = req.body || {}
    if (!order || !order.id) return res.status(400).json({ success: false, message: 'Payload order POS wajib diisi' })

    const client = await pool.connect()
    try {
      await client.query('BEGIN')

      const orderIns = await client.query(`
        INSERT INTO pos_orders (id, owner_email, client_id, order_date, branch_id, branch_name, customer, phone, items, subtotal, discount, tax, total, payment_method, cash_given, change_due, cashier_name, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14, $15, $16, $17, $18)
        ON CONFLICT (owner_email, client_id) DO NOTHING
        RETURNING id
      `, [
        dbId(ownerEmail, order.id), ownerEmail, order.id, order.date || '', branchId || order.branchId || 'jogja-1',
        order.branch || 'Cabang 1 - Malioboro', order.customer || 'Pelanggan Umum', order.phone || '-',
        JSON.stringify(order.items || []), Number(order.subtotal) || 0, Number(order.discount) || 0,
        Number(order.tax) || 0, Number(order.total) || 0, order.paymentMethod || 'CASH',
        Number(order.cashGiven) || 0, Number(order.changeDue) || 0, order.cashierName || 'Kasir POS Toko', order.status || 'PAID'
      ])

      if (orderIns.rows.length === 0) {
        await client.query('COMMIT')
        return res.json({ success: true, idempotent: true, message: 'Order sudah diproses sebelumnya' })
      }

      const effectiveBranch = branchId || order.branchId || 'jogja-1'
      for (const item of (order.items || [])) {
        if (!item?.id) continue
        const pFid = dbId(ownerEmail, item.id)
        const prodCheck = await client.query('SELECT id, sku, name FROM products WHERE id = $1', [pFid])
        if (prodCheck.rows.length === 0) continue

        const bsRes = await client.query('SELECT qty FROM branch_stocks WHERE owner_email = $1 AND branch_id = $2 AND product_id = $3', [ownerEmail, effectiveBranch, pFid])
        const curQty = bsRes.rows[0] ? Number(bsRes.rows[0].qty) : 0
        const reqQty = Number(item.qty) || 0
        if (reqQty <= 0) {
          await client.query('ROLLBACK')
          return res.status(400).json({ success: false, message: `Jumlah item ${prodCheck.rows[0].name} harus lebih dari 0` })
        }
        if (curQty < reqQty) {
          await client.query('ROLLBACK')
          return res.status(400).json({ success: false, message: `Stok ${prodCheck.rows[0].name} tidak mencukupi (tersedia ${curQty}, diminta ${reqQty})` })
        }
        const nextQty = curQty - reqQty
        await client.query(`
          INSERT INTO branch_stocks (owner_email, branch_id, product_id, client_product_id, qty)
          VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (owner_email, branch_id, product_id) DO UPDATE SET qty = EXCLUDED.qty, updated_at = CURRENT_TIMESTAMP
        `, [ownerEmail, effectiveBranch, pFid, item.id, nextQty])

        const ledgerId = item.ledgerId || `LED-POS-${order.id}-${item.id}`
        await client.query(`
          INSERT INTO inventory_ledger (owner_email, ledger_id, product_id, client_product_id, product_name, sku, branch_id, location_name, action_type, qty, change_qty, reference_type, reference_id, notes, actor_role, balance_after, event_timestamp)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'OUT', $9, $10, 'POS_SALE', $11, 'Penjualan Kasir POS Ritel', $12, $13, $14)
          ON CONFLICT (owner_email, ledger_id) WHERE owner_email IS NOT NULL AND ledger_id IS NOT NULL DO NOTHING
        `, [ownerEmail, ledgerId, pFid, item.id, prodCheck.rows[0].name, prodCheck.rows[0].sku, effectiveBranch, order.branch || effectiveBranch, Number(item.qty) || 0, -(Number(item.qty) || 0), order.id, order.cashierName || 'Kasir POS Toko', nextQty, order.date || ''])
      }

      const accName = targetAccountName || transaction?.account || 'Dompet Tunai (Kas Utama)'
      const accRow = await findAccountByNameOrId(client, ownerEmail, accName)
      if (accRow) {
        await client.query('UPDATE accounts SET current_balance = current_balance + $1 WHERE id = $2', [Number(order.total) || 0, accRow.id])
      }

      await insertJournalTx(client, ownerEmail, transaction || {
        id: `TRX-${order.id}`,
        date: normalizeDateOnly(order.date),
        category: 'Penjualan / Omset',
        desc: `POS Order ${order.id} (${order.customer || 'Pelanggan Umum'}) - ${order.branch || ''}`,
        type: 'income',
        amount: Number(order.total) || 0,
        account: accRow?.name || accName,
        tag: 'POS Sales',
        referenceNo: order.id
      }, accRow?.id || null)

      await client.query('COMMIT')
      res.json({ success: true, message: 'Checkout POS tersimpan ACID ke PostgreSQL' })
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  // 4. FINANCE: ACCOUNTS CRUD
  router.post('/finance/accounts', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const client = await pool.connect()
    try {
      await upsertAccountRow(client, ownerEmail, req.body)
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  router.put('/finance/accounts/:id', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const client = await pool.connect()
    try {
      await upsertAccountRow(client, ownerEmail, { ...req.body, id: req.params.id })
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  router.delete('/finance/accounts/:id', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    try {
      await pool.query('DELETE FROM accounts WHERE owner_email = $1 AND client_id = $2', [ownerEmail, req.params.id])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  // 5. FINANCE: TRANSACTIONS CRUD + TRANSFER + QRIS
  router.post('/finance/transactions', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const tx = req.body || {}
    const amt = Number(tx.amount)
    if (!Number.isFinite(amt) || amt <= 0) {
      return res.status(400).json({ success: false, message: 'Nominal transaksi harus lebih dari 0' })
    }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const accRow = await findAccountByNameOrId(client, ownerEmail, tx.account)
      if (tx.updateBalance && accRow) {
        const amt = Number(tx.amount) || 0
        if (tx.type === 'income') {
          await client.query('UPDATE accounts SET current_balance = current_balance + $1 WHERE id = $2', [amt, accRow.id])
        } else {
          await client.query('UPDATE accounts SET current_balance = GREATEST(0, current_balance - $1) WHERE id = $2', [amt, accRow.id])
        }
      }
      await insertJournalTx(client, ownerEmail, tx, accRow?.id || null)
      await client.query('COMMIT')
      res.json({ success: true })
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  router.put('/finance/transactions/:id', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const updated = req.body || {}
    try {
      await pool.query(`
        UPDATE journal_entries SET
          transaction_date = COALESCE($3::date, transaction_date),
          category = COALESCE($4, category),
          description = COALESCE($5, description),
          tx_type = COALESCE($6, tx_type),
          amount = COALESCE($7, amount),
          account_name = COALESCE($8, account_name),
          tag = COALESCE($9, tag)
        WHERE owner_email = $1 AND tx_id = $2
      `, [
        ownerEmail,
        req.params.id,
        updated.date ? normalizeDateOnly(updated.date) : null,
        updated.category ?? null,
        updated.desc ?? null,
        updated.type ?? null,
        updated.amount !== undefined ? Number(updated.amount) : null,
        updated.account ?? null,
        updated.tag ?? null
      ])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  router.delete('/finance/transactions/:id', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const existing = await client.query(
        'SELECT id, tx_type, amount, account_name FROM journal_entries WHERE owner_email = $1 AND tx_id = $2 LIMIT 1',
        [ownerEmail, req.params.id]
      )
      if (existing.rows.length > 0) {
        const entry = existing.rows[0]
        const acc = await findAccountByNameOrId(client, ownerEmail, entry.account_name)
        const amt = Number(entry.amount) || 0
        if (acc && amt > 0) {
          if (entry.tx_type === 'income') {
            await client.query('UPDATE accounts SET current_balance = GREATEST(0, current_balance - $1) WHERE id = $2', [amt, acc.id])
          } else if (entry.tx_type === 'expense') {
            await client.query('UPDATE accounts SET current_balance = current_balance + $1 WHERE id = $2', [amt, acc.id])
          }
        }
        await client.query('DELETE FROM journal_entries WHERE id = $1', [entry.id])
      }
      await client.query('COMMIT')
      res.json({ success: true })
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  router.post('/finance/transfer', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const { fromAccount, toAccount, amount, note, tx } = req.body || {}
    const amt = Number(amount)
    if (!Number.isFinite(amt) || amt <= 0) {
      return res.status(400).json({ success: false, message: 'Nominal pindah saldo harus lebih dari 0' })
    }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const fromAcc = await findAccountByNameOrId(client, ownerEmail, fromAccount)
      const toAcc = await findAccountByNameOrId(client, ownerEmail, toAccount)
      if (!fromAcc || !toAcc) {
        await client.query('ROLLBACK')
        return res.status(404).json({ success: false, message: 'Rekening asal atau tujuan tidak ditemukan di database' })
      }
      if (fromAcc.id === toAcc.id) {
        await client.query('ROLLBACK')
        return res.status(400).json({ success: false, message: 'Rekening asal dan tujuan tidak boleh sama' })
      }
      if (Number(fromAcc.current_balance) < amt) {
        await client.query('ROLLBACK')
        return res.status(400).json({ success: false, message: `Saldo ${fromAcc.name} tidak mencukupi untuk transfer Rp ${amt.toLocaleString('id-ID')}` })
      }
      await client.query('UPDATE accounts SET current_balance = current_balance - $1 WHERE id = $2', [amt, fromAcc.id])
      await client.query('UPDATE accounts SET current_balance = current_balance + $1 WHERE id = $2', [amt, toAcc.id])
      const jId = await insertJournalTx(client, ownerEmail, tx || {
        id: `TRF-${Date.now().toString().slice(-6)}`,
        category: 'Transfer Saldo',
        desc: `Pindah Dana ${fromAccount} -> ${toAccount}${note ? ` (${note})` : ''}`,
        type: 'transfer',
        amount: amt,
        account: fromAccount,
        tag: 'Internal Transfer'
      }, fromAcc.id)
      await client.query('INSERT INTO journal_lines (journal_id, account_id, debit, credit) VALUES ($1, $2, $3, 0)', [jId, toAcc.id, amt])
      await client.query('COMMIT')
      res.json({ success: true })
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  // 6. FINANCE: DEBTS
  router.post('/finance/debts', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const { debt, syncToCash, tx } = req.body || {}
    if (!debt?.id) return res.status(400).json({ success: false, message: 'Payload hutang/piutang wajib valid' })
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(`
        INSERT INTO debts (id, owner_email, client_id, contact, debt_type, total, paid, due_date, status, account_name, note, payments)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb)
        ON CONFLICT (owner_email, client_id) DO UPDATE SET
          total = EXCLUDED.total, paid = EXCLUDED.paid, status = EXCLUDED.status, payments = EXCLUDED.payments
      `, [dbId(ownerEmail, debt.id), ownerEmail, debt.id, debt.contact, debt.type, Number(debt.total) || 0, Number(debt.paid) || 0, debt.dueDate || '', debt.status || 'Belum Lunas', debt.accountName || '', debt.note || '', JSON.stringify(debt.payments || [])])

      if (syncToCash && tx) {
        const acc = await findAccountByNameOrId(client, ownerEmail, debt.accountName)
        if (acc) {
          const amt = Number(debt.total) || 0
          if (debt.type === 'utang') {
            await client.query('UPDATE accounts SET current_balance = current_balance + $1 WHERE id = $2', [amt, acc.id])
          } else {
            await client.query('UPDATE accounts SET current_balance = GREATEST(0, current_balance - $1) WHERE id = $2', [amt, acc.id])
          }
        }
        await insertJournalTx(client, ownerEmail, tx, acc?.id || null)
      }
      await client.query('COMMIT')
      res.json({ success: true })
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  router.post('/finance/debts/:id/settle', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const { debt, payAmount, paymentAccount, tx } = req.body || {}
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      if (debt) {
        await client.query(`
          UPDATE debts SET paid = $3, status = $4, payments = $5::jsonb
          WHERE owner_email = $1 AND client_id = $2
        `, [ownerEmail, req.params.id, Number(debt.paid) || 0, debt.status || 'Sebagian', JSON.stringify(debt.payments || [])])
      }
      const acc = await findAccountByNameOrId(client, ownerEmail, paymentAccount || debt?.accountName)
      const amt = Number(payAmount) || 0
      if (acc && amt > 0) {
        if (debt?.type === 'utang') {
          await client.query('UPDATE accounts SET current_balance = GREATEST(0, current_balance - $1) WHERE id = $2', [amt, acc.id])
        } else {
          await client.query('UPDATE accounts SET current_balance = current_balance + $1 WHERE id = $2', [amt, acc.id])
        }
      }
      if (tx) await insertJournalTx(client, ownerEmail, tx, acc?.id || null)
      await client.query('COMMIT')
      res.json({ success: true })
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  router.delete('/finance/debts/:id', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    try {
      await pool.query('DELETE FROM debts WHERE owner_email = $1 AND client_id = $2', [ownerEmail, req.params.id])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  // 7. STOCK: PRODUCTS, ADJUSTMENTS, TRANSFERS, ASSETS
  router.post('/stock/products', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const p = req.body || {}
    if (!p.id || !p.name) return res.status(400).json({ success: false, message: 'ID & nama produk wajib diisi' })
    const pFid = dbId(ownerEmail, p.id)
    try {
      await pool.query(`
        INSERT INTO products (id, owner_email, client_id, sku, name, category, cost_price, selling_price, central_stock, min_alert_qty)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (id) DO UPDATE SET
          sku = EXCLUDED.sku, name = EXCLUDED.name, category = EXCLUDED.category,
          cost_price = EXCLUDED.cost_price, selling_price = EXCLUDED.selling_price,
          central_stock = EXCLUDED.central_stock, min_alert_qty = EXCLUDED.min_alert_qty
      `, [pFid, ownerEmail, p.id, p.sku || p.id, p.name, p.category || 'Bahan Baku', Number(p.hpp) || 0, Number(p.price) || 0, Number(p.centralStock) || 0, Number(p.minAlert) || 10])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  router.put('/stock/products/:id', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const p = req.body || {}
    try {
      await pool.query(`
        UPDATE products SET
          sku = COALESCE($3, sku),
          name = COALESCE($4, name),
          category = COALESCE($5, category),
          cost_price = COALESCE($6, cost_price),
          selling_price = COALESCE($7, selling_price),
          central_stock = COALESCE($8, central_stock),
          min_alert_qty = COALESCE($9, min_alert_qty)
        WHERE owner_email = $1 AND client_id = $2
      `, [
        ownerEmail, req.params.id, p.sku ?? null, p.name ?? null, p.category ?? null,
        p.hpp !== undefined ? Number(p.hpp) : null,
        p.price !== undefined ? Number(p.price) : null,
        p.centralStock !== undefined ? Number(p.centralStock) : null,
        p.minAlert !== undefined ? Number(p.minAlert) : null
      ])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  router.delete('/stock/products/:id', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    try {
      await pool.query('DELETE FROM products WHERE owner_email = $1 AND client_id = $2', [ownerEmail, req.params.id])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  router.post('/stock/adjust', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const { productId, location, balanceAfter, ledger } = req.body || {}
    const pFid = dbId(ownerEmail, productId)
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      if (location === 'central' || location === 'jogja-wh') {
        await client.query('UPDATE products SET central_stock = $1 WHERE id = $2', [Number(balanceAfter) || 0, pFid])
      } else if (location) {
        await client.query(`
          INSERT INTO branch_stocks (owner_email, branch_id, product_id, client_product_id, qty)
          VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (owner_email, branch_id, product_id) DO UPDATE SET qty = EXCLUDED.qty, updated_at = CURRENT_TIMESTAMP
        `, [ownerEmail, location, pFid, productId, Number(balanceAfter) || 0])
      }
      if (ledger) {
        await client.query(`
          INSERT INTO inventory_ledger (owner_email, ledger_id, product_id, client_product_id, product_name, sku, branch_id, location_name, action_type, qty, change_qty, reference_type, notes, actor_role, balance_after, event_timestamp)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
          ON CONFLICT (owner_email, ledger_id) WHERE owner_email IS NOT NULL AND ledger_id IS NOT NULL DO NOTHING
        `, [ownerEmail, ledger.id, pFid, productId, ledger.productName || '', ledger.sku || '', ledger.branchId || location, ledger.locationName || location, ledger.type || 'IN', Number(ledger.qty) || 0, ledger.type === 'OUT' ? -(Number(ledger.qty) || 0) : (Number(ledger.qty) || 0), ledger.type || 'IN', ledger.reason || '', ledger.actorRole || 'Owner', Number(ledger.balanceAfter) || 0, ledger.timestamp || ''])
      }
      await client.query('COMMIT')
      res.json({ success: true })
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  router.post('/stock/transfers', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const { transfer, ledgerEntries } = req.body || {}
    if (!transfer?.id) return res.status(400).json({ success: false, message: 'Transfer payload wajib valid' })
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(`
        INSERT INTO stock_transfers (id, owner_email, client_id, date_str, from_branch_id, to_branch_id, from_name, to_name, items, driver_name, status)
        VALUES ($1, $2, $3, $4, 'jogja-wh', $5, $6, $7, $8::jsonb, $9, $10)
        ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status
      `, [dbId(ownerEmail, transfer.id), ownerEmail, transfer.id, transfer.date || '', transfer.targetBranchId || 'jogja-1', transfer.from || 'Gudang Pusat Jogja (Hub Distribusi)', transfer.to || '', JSON.stringify(transfer.items || []), transfer.driver || 'Armada Logistik Pusat', transfer.status || 'IN_TRANSIT'])

      for (const item of (transfer.items || [])) {
        if (!item.productId) continue
        await client.query('UPDATE products SET central_stock = GREATEST(0, central_stock - $1) WHERE id = $2', [Number(item.qty) || 0, dbId(ownerEmail, item.productId)])
      }

      for (const l of (ledgerEntries || [])) {
        await client.query(`
          INSERT INTO inventory_ledger (owner_email, ledger_id, product_id, client_product_id, product_name, sku, branch_id, location_name, action_type, qty, change_qty, reference_type, reference_id, notes, actor_role, balance_after, event_timestamp)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'OUT', $9, $10, 'TRANSFER_OUT', $11, $12, $13, $14, $15)
          ON CONFLICT (owner_email, ledger_id) WHERE owner_email IS NOT NULL AND ledger_id IS NOT NULL DO NOTHING
        `, [ownerEmail, l.id, dbId(ownerEmail, l.productId), l.productId, l.productName || '', l.sku || '', l.branchId || 'central', l.locationName || '', Number(l.qty) || 0, -(Number(l.qty) || 0), transfer.id, l.reason || '', l.actorRole || 'Staff Gudang', Number(l.balanceAfter) || 0, l.timestamp || ''])
      }
      await client.query('COMMIT')
      res.json({ success: true })
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  router.post('/stock/transfers/:id/receive', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const { transfer, branchId, ledgerEntries } = req.body || {}
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query("UPDATE stock_transfers SET status = 'RECEIVED', received_at = CURRENT_TIMESTAMP WHERE owner_email = $1 AND client_id = $2", [ownerEmail, req.params.id])
      const targetBranch = branchId || transfer?.targetBranchId || 'jogja-1'
      for (const item of (transfer?.items || [])) {
        if (!item.productId) continue
        const pFid = dbId(ownerEmail, item.productId)
        await client.query(`
          INSERT INTO branch_stocks (owner_email, branch_id, product_id, client_product_id, qty)
          VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (owner_email, branch_id, product_id) DO UPDATE SET qty = branch_stocks.qty + EXCLUDED.qty, updated_at = CURRENT_TIMESTAMP
        `, [ownerEmail, targetBranch, pFid, item.productId, Number(item.qty) || 0])
      }
      for (const l of (ledgerEntries || [])) {
        await client.query(`
          INSERT INTO inventory_ledger (owner_email, ledger_id, product_id, client_product_id, product_name, sku, branch_id, location_name, action_type, qty, change_qty, reference_type, reference_id, notes, actor_role, balance_after, event_timestamp)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'IN', $9, $10, 'TRANSFER_IN', $11, $12, $13, $14, $15)
          ON CONFLICT (owner_email, ledger_id) WHERE owner_email IS NOT NULL AND ledger_id IS NOT NULL DO NOTHING
        `, [ownerEmail, l.id, dbId(ownerEmail, l.productId), l.productId, l.productName || '', l.sku || '', targetBranch, l.locationName || '', Number(l.qty) || 0, Number(l.qty) || 0, req.params.id, l.reason || '', l.actorRole || 'Manajer Cabang', Number(l.balanceAfter) || 0, l.timestamp || ''])
      }
      await client.query('COMMIT')
      res.json({ success: true })
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  // ASSETS CRUD + DEPRECIATION
  router.post('/stock/assets', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const a = req.body || {}
    try {
      await pool.query(`
        INSERT INTO assets (id, owner_email, client_id, name, category, branch, purchase_date, cost, useful_life_years, salvage_value, current_value, monthly_depreciation, accumulated_depreciation, notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        ON CONFLICT (owner_email, client_id) DO UPDATE SET
          name = EXCLUDED.name, category = EXCLUDED.category, branch = EXCLUDED.branch,
          cost = EXCLUDED.cost, useful_life_years = EXCLUDED.useful_life_years, salvage_value = EXCLUDED.salvage_value,
          current_value = EXCLUDED.current_value, monthly_depreciation = EXCLUDED.monthly_depreciation,
          accumulated_depreciation = EXCLUDED.accumulated_depreciation, notes = EXCLUDED.notes
      `, [dbId(ownerEmail, a.id), ownerEmail, a.id, a.name, a.category || 'Mesin & Peralatan', a.branch || '', a.purchaseDate || '', Number(a.cost) || 0, Number(a.usefulLifeYears) || 1, Number(a.salvageValue) || 0, Number(a.currentValue) || 0, Number(a.monthlyDepreciation) || 0, Number(a.accumulatedDepreciation) || 0, a.notes || ''])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  router.put('/stock/assets/:id', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const a = req.body || {}
    try {
      await pool.query(`
        UPDATE assets SET
          name = COALESCE($3, name), category = COALESCE($4, category), branch = COALESCE($5, branch),
          cost = COALESCE($6, cost), useful_life_years = COALESCE($7, useful_life_years),
          salvage_value = COALESCE($8, salvage_value), current_value = COALESCE($9, current_value),
          monthly_depreciation = COALESCE($10, monthly_depreciation),
          accumulated_depreciation = COALESCE($11, accumulated_depreciation), notes = COALESCE($12, notes)
        WHERE owner_email = $1 AND client_id = $2
      `, [ownerEmail, req.params.id, a.name ?? null, a.category ?? null, a.branch ?? null, a.cost !== undefined ? Number(a.cost) : null, a.usefulLifeYears !== undefined ? Number(a.usefulLifeYears) : null, a.salvageValue !== undefined ? Number(a.salvageValue) : null, a.currentValue !== undefined ? Number(a.currentValue) : null, a.monthlyDepreciation !== undefined ? Number(a.monthlyDepreciation) : null, a.accumulatedDepreciation !== undefined ? Number(a.accumulatedDepreciation) : null, a.notes ?? null])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  router.delete('/stock/assets/:id', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    try {
      await pool.query('DELETE FROM assets WHERE owner_email = $1 AND client_id = $2', [ownerEmail, req.params.id])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  // 8. BRANCHES CRUD (Strictly Tenant-Isolated unless Superadmin)
  router.post('/branches', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const isSuperadmin = req.user?.role === 'superadmin'
    const b = req.body || {}
    if (!b.id || !b.name) return res.status(400).json({ success: false, message: 'ID dan nama cabang wajib diisi' })
    try {
      const existing = await pool.query('SELECT owner_email FROM branches WHERE id = $1 LIMIT 1', [b.id])
      if (existing.rows.length > 0 && existing.rows[0].owner_email !== ownerEmail && !isSuperadmin) {
        return res.status(403).json({ success: false, message: 'Akses ditolak: Cabang ini bukan milik workspace Anda.' })
      }
      await pool.query(`
        INSERT INTO branches (id, owner_email, code, name, type, city, address, phone, status, manager_name, operating_hours)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name, code = EXCLUDED.code, city = EXCLUDED.city,
          address = EXCLUDED.address, phone = EXCLUDED.phone, status = EXCLUDED.status,
          manager_name = EXCLUDED.manager_name, operating_hours = EXCLUDED.operating_hours
      `, [b.id, ownerEmail, b.code || b.id.toUpperCase(), b.name, b.type || 'branch', b.city || '', b.address || '', b.phone || '', b.status || 'open', b.managerName || '', b.operatingHours || '08:00 - 22:00 WIB'])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  router.put('/branches/:id', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const isSuperadmin = req.user?.role === 'superadmin'
    const b = req.body || {}
    try {
      const upd = isSuperadmin
        ? await pool.query(`
            UPDATE branches SET
              name = COALESCE($2, name), code = COALESCE($3, code), city = COALESCE($4, city),
              address = COALESCE($5, address), phone = COALESCE($6, phone), status = COALESCE($7, status),
              manager_name = COALESCE($8, manager_name), operating_hours = COALESCE($9, operating_hours)
            WHERE id = $1
            RETURNING id
          `, [req.params.id, b.name ?? null, b.code ?? null, b.city ?? null, b.address ?? null, b.phone ?? null, b.status ?? null, b.managerName ?? null, b.operatingHours ?? null])
        : await pool.query(`
            UPDATE branches SET
              name = COALESCE($3, name), code = COALESCE($4, code), city = COALESCE($5, city),
              address = COALESCE($6, address), phone = COALESCE($7, phone), status = COALESCE($8, status),
              manager_name = COALESCE($9, manager_name), operating_hours = COALESCE($10, operating_hours)
            WHERE id = $1 AND owner_email = $2
            RETURNING id
          `, [req.params.id, ownerEmail, b.name ?? null, b.code ?? null, b.city ?? null, b.address ?? null, b.phone ?? null, b.status ?? null, b.managerName ?? null, b.operatingHours ?? null])
      if (upd.rows.length === 0) {
        return res.status(403).json({ success: false, message: 'Cabang tidak ditemukan atau bukan milik Anda.' })
      }
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  router.delete('/branches/:id', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const isSuperadmin = req.user?.role === 'superadmin'
    try {
      const del = isSuperadmin
        ? await pool.query('DELETE FROM branches WHERE id = $1 RETURNING id', [req.params.id])
        : await pool.query('DELETE FROM branches WHERE id = $1 AND owner_email = $2 RETURNING id', [req.params.id, ownerEmail])
      if (del.rows.length === 0) {
        return res.status(403).json({ success: false, message: 'Tidak dapat menghapus cabang yang tidak dimiliki workspace Anda.' })
      }
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  // 9. USER SETTINGS SYNC
  router.put('/settings', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const s = req.body || {}
    try {
      await pool.query(`
        INSERT INTO user_settings (owner_email, app_name, app_subtitle, app_logo, user_address, maps_coordinates, user_pin, receipt_settings, financial_settings, whatsapp_settings, staff_list, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb, CURRENT_TIMESTAMP)
        ON CONFLICT (owner_email) DO UPDATE SET
          app_name = COALESCE(EXCLUDED.app_name, user_settings.app_name),
          app_subtitle = COALESCE(EXCLUDED.app_subtitle, user_settings.app_subtitle),
          app_logo = COALESCE(EXCLUDED.app_logo, user_settings.app_logo),
          user_address = COALESCE(EXCLUDED.user_address, user_settings.user_address),
          maps_coordinates = COALESCE(EXCLUDED.maps_coordinates, user_settings.maps_coordinates),
          user_pin = COALESCE(EXCLUDED.user_pin, user_settings.user_pin),
          receipt_settings = COALESCE(EXCLUDED.receipt_settings, user_settings.receipt_settings),
          financial_settings = COALESCE(EXCLUDED.financial_settings, user_settings.financial_settings),
          whatsapp_settings = COALESCE(EXCLUDED.whatsapp_settings, user_settings.whatsapp_settings),
          staff_list = COALESCE(EXCLUDED.staff_list, user_settings.staff_list),
          updated_at = CURRENT_TIMESTAMP
      `, [
        ownerEmail, s.appName ?? null, s.appSubtitle ?? null, s.appLogo ?? null,
        s.userAddress ?? null, s.mapsCoordinates ?? null, s.userPin ?? null,
        s.receiptSettings ? JSON.stringify(s.receiptSettings) : null,
        s.financialSettings ? JSON.stringify(s.financialSettings) : null,
        s.whatsappSettings ? JSON.stringify(s.whatsappSettings) : null,
        s.staffList ? JSON.stringify(s.staffList) : null
      ])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  return router
}
