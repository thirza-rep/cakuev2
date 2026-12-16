import express from 'express'
import { pool } from './db.js'

const GLOBAL_TABLES = [
  'users',
  'branches',
  'accounts',
  'journal_entries',
  'journal_lines',
  'products',
  'branch_stocks',
  'inventory_ledger',
  'stock_transfers',
  'pos_orders',
  'debts',
  'assets',
  'user_settings',
  'captured_notifications',
  'auto_capture_settings'
]

export function createDbInspectorRouter(authenticateToken) {
  const router = express.Router()

  router.get('/system/db-inspector', authenticateToken, async (req, res) => {
    const tokenEmail = (req.user?.email || '').toLowerCase().trim()
    const isSuperadmin = req.user?.role === 'superadmin'
    const requested = (req.headers['x-workspace-email'] || req.query?.owner_email || '').toLowerCase().trim()
    const ownerEmail = (isSuperadmin && requested) ? requested : tokenEmail

    const t0 = Date.now()
    try {
      const [
        healthRes,
        userRes,
        branchesRes,
        accountsRes,
        journalRes,
        productsRes,
        ordersRes,
        debtsRes,
        assetsRes,
        capturesRes,
        countSummaryRes
      ] = await Promise.all([
        pool.query('SELECT NOW() AS server_time, current_database() AS db_name, version() AS pg_version'),
        isSuperadmin && !requested
          ? pool.query(`
              SELECT u.id, u.email, u.username, u.name, u.company_name, u.account_type, u.role, u.branch_id, b.name AS branch_name, u.created_at, u.last_login
              FROM users u
              LEFT JOIN branches b ON u.branch_id = b.id
              ORDER BY u.created_at DESC
              LIMIT 25
            `)
          : pool.query(`
              SELECT u.id, u.email, u.username, u.name, u.company_name, u.account_type, u.role, u.branch_id, b.name AS branch_name, u.created_at, u.last_login
              FROM users u
              LEFT JOIN branches b ON u.branch_id = b.id
              WHERE LOWER(u.email) = $1
              LIMIT 1
            `, [ownerEmail]),
        pool.query(`
          SELECT id, code, name, type, city, status, created_at
          FROM branches
          WHERE owner_email = $1 OR id = (SELECT branch_id FROM users WHERE LOWER(email) = $1 LIMIT 1)
          ORDER BY created_at DESC
          LIMIT 15
        `, [ownerEmail]),
        pool.query(`
          SELECT id, client_id, name, type, account_group, current_balance, created_at
          FROM accounts
          WHERE owner_email = $1
          ORDER BY created_at ASC
          LIMIT 20
        `, [ownerEmail]),
        pool.query(`
          SELECT id, tx_id, transaction_date, category, description, tx_type, amount, account_name, tag, created_at
          FROM journal_entries
          WHERE owner_email = $1
          ORDER BY id DESC
          LIMIT 15
        `, [ownerEmail]),
        pool.query(`
          SELECT p.client_id, p.sku, p.name, p.category, p.cost_price, p.selling_price, p.central_stock,
                 COALESCE((SELECT SUM(bs.qty) FROM branch_stocks bs WHERE bs.product_id = p.id), 0)::int AS branch_total_stock
          FROM products p
          WHERE p.owner_email = $1
          ORDER BY p.created_at DESC
          LIMIT 15
        `, [ownerEmail]),
        pool.query(`
          SELECT client_id, order_date, branch_name, customer, total, payment_method, status, created_at
          FROM pos_orders
          WHERE owner_email = $1
          ORDER BY created_at DESC
          LIMIT 12
        `, [ownerEmail]),
        pool.query(`
          SELECT client_id, contact, debt_type, total, paid, due_date, status
          FROM debts
          WHERE owner_email = $1
          ORDER BY created_at DESC
          LIMIT 12
        `, [ownerEmail]),
        pool.query(`
          SELECT client_id, name, category, branch, cost, current_value
          FROM assets
          WHERE owner_email = $1
          ORDER BY created_at DESC
          LIMIT 12
        `, [ownerEmail]),
        pool.query(`
          SELECT id, source, provider, package_name, raw_title, raw_text, tx_type, amount, account_name, status, confidence, journal_tx_id, captured_at
          FROM captured_notifications
          WHERE owner_email = $1
          ORDER BY created_at DESC
          LIMIT 15
        `, [ownerEmail]),
        pool.query(`
          SELECT
            (SELECT COUNT(*)::int FROM branches WHERE owner_email = $1) AS branches,
            (SELECT COUNT(*)::int FROM accounts WHERE owner_email = $1) AS accounts,
            (SELECT COUNT(*)::int FROM journal_entries WHERE owner_email = $1) AS journal_entries,
            (SELECT COUNT(*)::int FROM products WHERE owner_email = $1) AS products,
            (SELECT COUNT(*)::int FROM branch_stocks WHERE owner_email = $1) AS branch_stocks,
            (SELECT COUNT(*)::int FROM pos_orders WHERE owner_email = $1) AS pos_orders,
            (SELECT COUNT(*)::int FROM debts WHERE owner_email = $1) AS debts,
            (SELECT COUNT(*)::int FROM assets WHERE owner_email = $1) AS assets,
            (SELECT COUNT(*)::int FROM captured_notifications WHERE owner_email = $1) AS captured_notifications
        `, [ownerEmail])
      ])

      let globalTableStats = null
      if (isSuperadmin) {
        const tableQueries = GLOBAL_TABLES.map(tbl =>
          pool.query(`SELECT '${tbl}' AS table_name, COUNT(*)::int AS row_count FROM ${tbl}`)
        )
        const tableResults = await Promise.all(tableQueries)
        globalTableStats = tableResults.map(r => r.rows[0])
      }

      const latencyMs = Date.now() - t0
      const meta = healthRes.rows[0] || {}

      res.json({
        success: true,
        scope: isSuperadmin ? 'superadmin' : 'tenant',
        ownerEmail,
        engine: {
          database: meta.db_name || 'cakue_db',
          version: meta.pg_version || 'PostgreSQL 16',
          serverTime: meta.server_time,
          latencyMs,
          miniPcHost: '192.168.1.13',
          tailscaleHost: '100.88.200.16',
          postgresPort: 5433,
          adminerLanUrl: 'http://192.168.1.13:8088',
          adminerTailscaleUrl: 'http://100.88.200.16:8088'
        },
        tenantCounts: countSummaryRes.rows[0] || {},
        globalTableStats,
        rows: {
          users: userRes.rows,
          branches: branchesRes.rows,
          accounts: accountsRes.rows,
          journal_entries: journalRes.rows,
          products: productsRes.rows,
          pos_orders: ordersRes.rows,
          debts: debtsRes.rows,
          assets: assetsRes.rows,
          captured_notifications: capturesRes.rows
        }
      })
    } catch (err) {
      res.status(500).json({ success: false, message: 'Gagal memeriksa PostgreSQL', error: err.message })
    }
  })

  return router
}
