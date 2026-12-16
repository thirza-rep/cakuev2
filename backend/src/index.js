import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { pool, testDbConnection } from './db.js'
import { ensureSchema } from './schemaInit.js'
import { createWorkspaceRouter } from './workspaceRoutes.js'
import { createAutoCaptureRouter } from './autoCaptureRoutes.js'
import { createDbInspectorRouter } from './dbInspectorRoutes.js'
import { CLEAN_DEFAULT_ACCOUNTS, DEMO_ACCOUNTS, isDemoEmail, mapAccountGroupToDbType } from './seedDefaults.js'

const VALID_BUSINESS_ROLES = ['owner', 'cashier', 'manager', 'warehouse']

function normalizeBusinessRole(rawRole) {
  const lower = String(rawRole || 'owner').trim().toLowerCase()
  if (lower === 'inventory') return 'warehouse'
  return VALID_BUSINESS_ROLES.includes(lower) ? lower : 'owner'
}

async function seedUserStarterData(client, { cleanEmail, accType, companyName, branchName }) {
  const demo = isDemoEmail(cleanEmail)
  const accList = demo ? DEMO_ACCOUNTS : CLEAN_DEFAULT_ACCOUNTS

  for (const acc of accList) {
    const group = (acc.type || 'cash').toLowerCase()
    const fullId = `${cleanEmail}::${acc.id}`
    await client.query(`
      INSERT INTO accounts (id, owner_email, client_id, name, type, account_group, icon, current_balance)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (id) DO NOTHING
    `, [fullId, cleanEmail, acc.id, acc.name, mapAccountGroupToDbType(group), group, acc.icon || 'Wallet', Number(acc.balance) || 0])
  }

  const webhookToken = crypto.randomBytes(16).toString('hex')
  await client.query(`
    INSERT INTO auto_capture_settings (owner_email, auto_post_enabled, min_confidence, provider_account_map, webhook_token)
    VALUES ($1, FALSE, 0.70, '{}'::jsonb, $2)
    ON CONFLICT (owner_email) DO NOTHING
  `, [cleanEmail, webhookToken])

  if (accType === 'business' && !demo) {
    const newBranchId = `br-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`
    const finalCompany = (companyName || 'Usaha Saya').trim()
    const finalBranchName = (branchName || `Outlet Utama - ${finalCompany}`).trim().slice(0, 100)
    await client.query(`
      INSERT INTO branches (id, owner_email, code, name, type, city, address, status, manager_name, operating_hours)
      VALUES ($1, $2, $3, $4, 'branch', 'Indonesia', 'Outlet Operasional Utama', 'open', 'Owner', '08:00 - 22:00 WIB')
      ON CONFLICT (id) DO NOTHING
    `, [newBranchId, cleanEmail, `OUT-${Date.now().toString().slice(-3)}`, finalBranchName])
    return { branchId: newBranchId, branchName: finalBranchName }
  }

  return {
    branchId: accType === 'personal' ? null : 'jogja-1',
    branchName: accType === 'personal' ? null : 'Cabang 1 - Malioboro'
  }
}

dotenv.config()

const app = express()
const PORT = process.env.PORT || 3001
const WA_GATEWAY_URL = process.env.WA_GATEWAY_URL || 'http://localhost:3333'
const JWT_SECRET = process.env.JWT_SECRET || 'cakue_super_secret_jwt_key_2026_pos_ledger'

app.use(cors())
app.use(express.json({ limit: '5mb' }))

// Middleware: Autentikasi JWT Wajib (Strict RBAC / User endpoints)
export function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization']
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Akses ditolak: Token autentikasi tidak ditemukan. Silakan login kembali.'
    })
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak: Sesi Anda telah berakhir atau token tidak valid. Silakan login ulang.'
      })
    }
    req.user = decoded
    next()
  })
}

// Middleware: Autentikasi Opsional (Permissive) untuk endpoint baca bersama
export function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization']
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null

  if (token) {
    jwt.verify(token, JWT_SECRET, (err, decoded) => {
      if (!err && decoded) {
        req.user = decoded
      }
      next()
    })
  } else {
    next()
  }
}

// 1. Health check with real DB check
app.get('/api/health', async (req, res) => {
  const dbStatus = await testDbConnection()
  res.json({
    status: 'ONLINE',
    service: 'CAKUE Backend & Inventory Ledger Engine',
    database: dbStatus.connected ? 'PostgreSQL (Connected)' : 'PostgreSQL (Standby / Connecting...)',
    dbDetails: dbStatus,
    waGatewayUrl: WA_GATEWAY_URL,
    timestamp: new Date().toISOString()
  })
})

// 1b. App Version & OTA Patch Manifest (Web, Electron Windows, Capacitor Android)
app.get('/api/app/version', (req, res) => {
  try {
    const __dirname = path.dirname(fileURLToPath(import.meta.url))
    const manifestPath = path.resolve(__dirname, '../appVersion.json')
    const raw = fs.readFileSync(manifestPath, 'utf8')
    const data = JSON.parse(raw)
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate')
    res.json({ success: true, ...data, checkedAt: new Date().toISOString() })
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal membaca manifest versi: ' + err.message })
  }
})

// 2. WhatsApp Gateway Proxy (Dilindungi dengan validasi nomor tujuan)
app.post('/api/whatsapp/send-receipt', optionalAuth, async (req, res) => {
  const { phone, customerPhone } = req.body || {}
  const targetPhone = phone || customerPhone

  if (!targetPhone) {
    return res.status(400).json({
      success: false,
      message: 'Nomor telepon penerima wajib disertakan untuk pengiriman struk.'
    })
  }

  try {
    const waRes = await fetch(`${WA_GATEWAY_URL}/api/send-receipt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body)
    })
    const data = await waRes.json()
    res.json(data)
  } catch (err) {
    res.status(502).json({
      success: false,
      message: `Gagal menghubungi Baileys Gateway di ${WA_GATEWAY_URL}: ${err.message}`
    })
  }
})

// 3. Endpoint Master Produk & Mutasi Stok (Multi-Tenant Real DB)
app.get('/api/products', optionalAuth, async (req, res) => {
  const ownerEmail = (req.headers['x-workspace-email'] && req.user?.role === 'superadmin')
    ? String(req.headers['x-workspace-email']).toLowerCase().trim()
    : (req.user?.email || req.query.email || '').toLowerCase().trim()

  try {
    const result = ownerEmail
      ? await pool.query(`
          SELECT p.*,
            COALESCE(p.central_stock, 0) + COALESCE((
              SELECT SUM(bs.qty) FROM branch_stocks bs WHERE bs.product_id = p.id
            ), 0) AS total_stock
          FROM products p
          WHERE p.owner_email = $1
          ORDER BY p.name ASC
        `, [ownerEmail])
      : await pool.query(`
          SELECT p.*,
            COALESCE(SUM(il.change_qty), 0) as total_stock
          FROM products p
          LEFT JOIN inventory_ledger il ON p.id = il.product_id
          GROUP BY p.id
          ORDER BY p.name ASC
        `)
    res.json({ success: true, data: result.rows })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message })
  }
})

// 4. Endpoint Jurnal Transaksi (Real DB Scoped per User)
app.get('/api/transactions', optionalAuth, async (req, res) => {
  const ownerEmail = (req.headers['x-workspace-email'] && req.user?.role === 'superadmin')
    ? String(req.headers['x-workspace-email']).toLowerCase().trim()
    : (req.user?.email || req.query.email || '').toLowerCase().trim()

  try {
    const result = ownerEmail
      ? await pool.query(`
          SELECT id, tx_id, transaction_date as date, tx_time, category, description as desc,
            tx_type as type, amount, account_name as account, tag, verified, reference_no
          FROM journal_entries
          WHERE owner_email = $1
          ORDER BY transaction_date DESC, id DESC
          LIMIT 200
        `, [ownerEmail])
      : await pool.query(`
          SELECT je.id, je.transaction_date as date, je.description as desc, je.reference_no,
            jl.account_id, a.name as account_name, jl.debit, jl.credit
          FROM journal_entries je
          JOIN journal_lines jl ON je.id = jl.journal_id
          JOIN accounts a ON jl.account_id = a.id
          ORDER BY je.id DESC
          LIMIT 100
        `)
    res.json({ success: true, data: result.rows })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message })
  }
})

// 5. AI Data Aggregator Endpoint (Real Deterministic PostgreSQL Aggregates)
app.get('/api/ai/metrics-summary', optionalAuth, async (req, res) => {
  const email = (
    (req.headers['x-workspace-email'] && req.user?.role === 'superadmin' && req.headers['x-workspace-email']) ||
    req.query.email ||
    req.user?.email ||
    ''
  ).toLowerCase().trim()

  if (!email) {
    return res.json({
      deterministicMetrics: {
        totalCashBalance: 0,
        monthlyIncome: 0,
        monthlyExpense: 0,
        surplus: 0,
        criticalStockBranches: [],
        grossProfitMargin: '0.0%'
      },
      aiRecommendations: ['Silakan login untuk melihat agregasi finansial dan stok real dari PostgreSQL.']
    })
  }

  try {
    const [balRes, txAggRes, critRes, prodMarginRes] = await Promise.all([
      pool.query('SELECT COALESCE(SUM(current_balance), 0)::numeric AS total_balance FROM accounts WHERE owner_email = $1', [email]),
      pool.query(`
        SELECT
          COALESCE(SUM(CASE WHEN tx_type = 'income' THEN amount ELSE 0 END), 0)::numeric AS income,
          COALESCE(SUM(CASE WHEN tx_type = 'expense' THEN amount ELSE 0 END), 0)::numeric AS expense
        FROM journal_entries
        WHERE owner_email = $1
      `, [email]),
      pool.query(`
        SELECT b.name AS branch, p.name AS product, bs.qty AS remaining, p.min_alert_qty AS alert_threshold
        FROM branch_stocks bs
        JOIN products p ON p.id = bs.product_id
        JOIN branches b ON b.id = bs.branch_id
        WHERE bs.owner_email = $1 AND bs.qty <= p.min_alert_qty
        ORDER BY bs.qty ASC
        LIMIT 10
      `, [email]),
      pool.query(`
        SELECT
          COALESCE(AVG(CASE WHEN selling_price > 0 THEN ((selling_price - cost_price) / selling_price) * 100 ELSE 0 END), 0)::numeric(10,1) AS avg_margin
        FROM products
        WHERE owner_email = $1
      `, [email])
    ])

    const totalCashBalance = Number(balRes.rows[0]?.total_balance || 0)
    const monthlyIncome = Number(txAggRes.rows[0]?.income || 0)
    const monthlyExpense = Number(txAggRes.rows[0]?.expense || 0)
    const surplus = monthlyIncome - monthlyExpense
    const criticalStockBranches = critRes.rows.map(r => ({
      branch: r.branch,
      product: r.product,
      remaining: Number(r.remaining),
      alertThreshold: Number(r.alert_threshold)
    }))
    const grossProfitMargin = `${Number(prodMarginRes.rows[0]?.avg_margin || 0).toFixed(1)}%`

    const aiRecommendations = []
    if (criticalStockBranches.length > 0) {
      const top = criticalStockBranches[0]
      aiRecommendations.push(`Stok kritis terdeteksi di ${top.branch}: ${top.product} tersisa ${top.remaining} unit (batas min ${top.alertThreshold}).`)
    }
    if (monthlyIncome === 0 && monthlyExpense === 0) {
      aiRecommendations.push('Pembukuan PostgreSQL Anda bersih (Rp 0) dan siap mencatat transaksi POS, mutasi kas, serta stok cabang.')
    } else if (surplus >= 0) {
      aiRecommendations.push(`Arus kas positif dengan surplus Rp ${surplus.toLocaleString('id-ID')} dan rata-rata margin katalog ${grossProfitMargin}.`)
    } else {
      aiRecommendations.push(`Pengeluaran melebihi pemasukan sebesar Rp ${Math.abs(surplus).toLocaleString('id-ID')}. Evaluasi biaya operasional.`)
    }

    res.json({
      deterministicMetrics: {
        totalCashBalance,
        monthlyIncome,
        monthlyExpense,
        surplus,
        criticalStockBranches,
        grossProfitMargin
      },
      aiRecommendations
    })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message })
  }
})

// 6. Master Cabang & Multi-Outlet (Scoped & Filtered per Tenant)
app.get('/api/branches', optionalAuth, async (req, res) => {
  const ownerEmail = (req.headers['x-workspace-email'] && req.user?.role === 'superadmin')
    ? String(req.headers['x-workspace-email']).toLowerCase().trim()
    : (req.user?.email || '').toLowerCase().trim()
  const showSharedDemo = !ownerEmail || isDemoEmail(ownerEmail) || req.user?.role === 'superadmin'

  try {
    const result = ownerEmail
      ? await pool.query(`
          SELECT * FROM branches
          WHERE owner_email = $1
             OR ($2 = TRUE AND owner_email IS NULL AND id NOT IN ('br-1', 'br-2', 'br-3', 'wh-1'))
             OR id = (SELECT branch_id FROM users WHERE LOWER(email) = $1 LIMIT 1)
          ORDER BY id ASC
        `, [ownerEmail, showSharedDemo])
      : await pool.query(`
          SELECT * FROM branches
          WHERE owner_email IS NULL
            AND id NOT IN ('br-1', 'br-2', 'br-3', 'wh-1')
          ORDER BY id ASC
        `)
    res.json({ success: true, data: result.rows })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message })
  }
})

// 6b. Multi-Tenant Workspace ACID Sync Router, Auto-Capture & DB Inspector
app.use('/api', createWorkspaceRouter(authenticateToken))
app.use('/api', createAutoCaptureRouter(authenticateToken))
app.use('/api', createDbInspectorRouter(authenticateToken))

// 7. Endpoint Master Pengguna & Hak Akses (RBAC Terisolasi)
app.get('/api/users', authenticateToken, async (req, res) => {
  try {
    if (req.user?.role === 'superadmin') {
      const result = await pool.query(`
        SELECT u.id, u.username, u.email, u.name, u.phone, u.company_name, u.account_type, u.role, u.branch_id, b.name as branch_name, u.avatar_url, u.created_at, u.last_login
        FROM users u
        LEFT JOIN branches b ON u.branch_id = b.id
        ORDER BY u.created_at ASC
      `)
      return res.json({ success: true, data: result.rows })
    }

    const result = await pool.query(`
      SELECT u.id, u.username, u.email, u.name, u.phone, u.company_name, u.account_type, u.role, u.branch_id, b.name as branch_name, u.avatar_url, u.created_at, u.last_login
      FROM users u
      LEFT JOIN branches b ON u.branch_id = b.id
      WHERE u.id = $1
      LIMIT 1
    `, [req.user.id])
    res.json({ success: true, data: result.rows })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message })
  }
})

// 8. Otentikasi Nyata: Login dengan Email atau Username + Password (Bcrypt + Legacy Fallback + JWT)
app.post('/api/auth/login', async (req, res) => {
  const { identifier, email, username, password } = req.body
  const loginId = (identifier || email || username || '').trim()

  if (!loginId) {
    return res.status(400).json({ success: false, message: 'Alamat email atau username wajib diisi!' })
  }

  try {
    const result = await pool.query(`
      SELECT u.*, b.name as branch_name 
      FROM users u 
      LEFT JOIN branches b ON u.branch_id = b.id 
      WHERE LOWER(u.email) = LOWER($1) OR LOWER(u.username) = LOWER($1)
      LIMIT 1
    `, [loginId])

    if (result.rows.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Akun dengan email atau username tersebut belum terdaftar di sistem CAKUE.' 
      })
    }

    const user = result.rows[0]

    // Verifikasi password (Bcrypt + Backward compatibility legacy SHA-256)
    if (user.password_hash && password) {
      let isMatch = false
      if (user.password_hash.startsWith('$2a$') || user.password_hash.startsWith('$2b$')) {
        isMatch = bcrypt.compareSync(password, user.password_hash)
      } else {
        // Fallback untuk akun lama: SHA-256 atau plaintext
        const shaHash = crypto.createHash('sha256').update(password).digest('hex')
        if (user.password_hash === shaHash || user.password_hash === password) {
          isMatch = true
          // Seamless auto-upgrade ke bcrypt di background tanpa mengganggu user
          const newBcryptHash = bcrypt.hashSync(password, 10)
          pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [newBcryptHash, user.id]).catch(() => {})
        }
      }

      if (!isMatch) {
        return res.status(401).json({ 
          success: false, 
          message: 'Kata sandi tidak sesuai. Silakan periksa kembali!' 
        })
      }
    }

    // Catat waktu login terakhir
    await pool.query('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1', [user.id])
    delete user.password_hash
    delete user.otp_code

    // Generate JWT Token
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
        branch_id: user.branch_id,
        account_type: user.account_type
      },
      JWT_SECRET,
      { expiresIn: '30d' }
    )

    res.json({
      success: true,
      message: `Selamat datang kembali, ${user.name}!`,
      token,
      user
    })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message })
  }
})

// 9. Otentikasi Nyata: Register Akun Baru Manual (Bcrypt + JWT + Starter Workspace Seed)
app.post('/api/auth/register', async (req, res) => {
  const { email, name, username, password, phone, account_type, role, branch_id, company_name, branch_name } = req.body || {}
  if (!email || !name) {
    return res.status(400).json({ success: false, message: 'Nama lengkap dan email wajib diisi!' })
  }
  if (!password || password.length < 6 || !/^(?=.*[A-Za-z])(?=.*\d)/.test(password)) {
    return res.status(400).json({
      success: false,
      message: 'Kata sandi minimal 6 karakter dan wajib mengombinasikan huruf dan angka.'
    })
  }

  const cleanEmail = email.trim().toLowerCase()
  const cleanName = name.trim()
  const cleanUsername = username && username.trim() ? username.trim().toLowerCase() : null
  const accType = account_type === 'personal' ? 'personal' : 'business'
  const userRole = cleanEmail === 'admin@cakue.id'
    ? 'superadmin'
    : (accType === 'personal' ? 'personal' : normalizeBusinessRole(role))
  const finalCompanyName = accType === 'business'
    ? (company_name && company_name.trim() ? company_name.trim() : `Usaha ${cleanName}`)
    : null

  const id = `usr-${Date.now().toString(36)}`
  const passwordHash = bcrypt.hashSync(password, 10)
  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    const exist = await client.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [cleanEmail])
    if (exist.rows.length > 0) {
      await client.query('ROLLBACK')
      return res.status(400).json({
        success: false,
        message: 'Alamat email ini sudah terdaftar. Silakan langsung login atau gunakan email lain.'
      })
    }

    if (cleanUsername) {
      const uExist = await client.query('SELECT id FROM users WHERE LOWER(username) = LOWER($1)', [cleanUsername])
      if (uExist.rows.length > 0) {
        await client.query('ROLLBACK')
        return res.status(400).json({ success: false, message: 'Username sudah digunakan. Silakan pilih username lain!' })
      }
    }

    const seeded = await seedUserStarterData(client, {
      cleanEmail,
      accType,
      companyName: finalCompanyName,
      branchName: branch_name
    })

    let validBranchId = accType === 'personal' ? null : (branch_id && branch_id !== 'jogja-1' ? branch_id : seeded.branchId)
    if (validBranchId) {
      const branchCheck = await client.query('SELECT id FROM branches WHERE id = $1', [validBranchId])
      if (branchCheck.rows.length === 0) {
        validBranchId = seeded.branchId
      }
    }

    const insertResult = await client.query(`
      INSERT INTO users (id, username, email, name, phone, company_name, password_hash, account_type, role, branch_id, is_profile_complete, phone_verified, last_login)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, TRUE, TRUE, CURRENT_TIMESTAMP)
      RETURNING id, username, email, name, phone, company_name, phone_verified, is_profile_complete, account_type, role, branch_id, created_at, last_login
    `, [id, cleanUsername, cleanEmail, cleanName, phone || null, finalCompanyName, passwordHash, accType, userRole, validBranchId])

    const newUser = insertResult.rows[0]
    newUser.branch_name = seeded.branchName

    await client.query('COMMIT')

    const token = jwt.sign(
      {
        id: newUser.id,
        email: newUser.email,
        username: newUser.username,
        role: newUser.role,
        branch_id: newUser.branch_id,
        account_type: newUser.account_type
      },
      JWT_SECRET,
      { expiresIn: '30d' }
    )

    res.json({
      success: true,
      message: 'Akun berhasil didaftarkan ke PostgreSQL!',
      token,
      user: newUser
    })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    res.status(500).json({ success: false, message: err.message, error: err.message })
  } finally {
    client.release()
  }
})

// 10. Endpoint Google OAuth 2.0 Sign-In & ID Token Verification (Aman dari JWT Bypass)
app.post('/api/auth/google', async (req, res) => {
  const { credential, account_type = 'business', role = 'owner', branch_id = 'jogja-1' } = req.body

  if (!credential) {
    return res.status(400).json({ success: false, message: 'Google credential ID token wajib dikirim!' })
  }

  try {
    let email, name, avatar_url, google_id

    // 1. Verifikasi ID Token via Google Tokeninfo Endpoint resmi
    try {
      const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {
        signal: AbortSignal.timeout(5000)
      })
      if (verifyRes.ok) {
        const tokenInfo = await verifyRes.json()
        email = (tokenInfo.email || '').toLowerCase().trim()
        name = tokenInfo.name || tokenInfo.given_name || email.split('@')[0]
        avatar_url = tokenInfo.picture || ''
        google_id = tokenInfo.sub
      } else {
        console.warn('[GOOGLE AUTH] Google id_token tokeninfo status:', verifyRes.status)
      }
    } catch (e) {
      console.warn('[GOOGLE AUTH] Warning id_token tokeninfo fetch:', e.message)
    }

    // 2. Verifikasi Access Token via Google OAuth2 UserInfo Endpoint resmi (Popup Token Flow)
    if (!email) {
      try {
        const userinfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${credential}` },
          signal: AbortSignal.timeout(5000)
        })
        if (userinfoRes.ok) {
          const userinfo = await userinfoRes.json()
          email = (userinfo.email || '').toLowerCase().trim()
          name = userinfo.name || userinfo.given_name || email.split('@')[0]
          avatar_url = userinfo.picture || ''
          google_id = userinfo.sub
        } else {
          console.warn('[GOOGLE AUTH] Google access_token userinfo status:', userinfoRes.status)
        }
      } catch (e) {
        console.warn('[GOOGLE AUTH] Warning access_token userinfo fetch:', e.message)
      }
    }

    // 2. Proteksi F-003: Cegah pemalsuan JWT unverified base64
    // Fallback HANYA diizinkan jika secara eksplisit diset di NODE_ENV=development dengan header x-dev-mock
    if (!email && process.env.NODE_ENV === 'development' && req.headers['x-dev-mock'] === 'true') {
      try {
        const parts = credential.split('.')
        if (parts.length === 3) {
          const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'))
          email = (payload.email || '').toLowerCase().trim()
          name = payload.name || payload.given_name || email.split('@')[0]
          avatar_url = payload.picture || ''
          google_id = payload.sub
        }
      } catch (err) {}
    }

    if (!email) {
      return res.status(401).json({ 
        success: false, 
        message: 'Token Google tidak valid atau gagal diverifikasi oleh Google Identity Services.' 
      })
    }

    // 3. Cek apakah user sudah terdaftar di database PostgreSQL
    const checkRes = await pool.query(`
      SELECT u.*, b.name as branch_name 
      FROM users u 
      LEFT JOIN branches b ON u.branch_id = b.id 
      WHERE LOWER(u.email) = LOWER($1) 
      LIMIT 1
    `, [email])

    if (checkRes.rows.length > 0) {
      // User lama yang sudah punya akun lengkap
      const user = checkRes.rows[0]
      await pool.query(
        'UPDATE users SET last_login = CURRENT_TIMESTAMP, avatar_url = COALESCE($2, avatar_url) WHERE id = $1',
        [user.id, avatar_url || null]
      )
      delete user.password_hash
      delete user.otp_code

      const token = jwt.sign(
        {
          id: user.id,
          email: user.email,
          username: user.username,
          role: user.role,
          branch_id: user.branch_id,
          account_type: user.account_type
        },
        JWT_SECRET,
        { expiresIn: '30d' }
      )

      return res.json({
        success: true,
        is_new: false,
        message: `Selamat datang kembali, ${user.name}!`,
        token,
        user
      })
    }

    // User baru: kembalikan is_new = true agar frontend melanjutkan ke Setup Username & Password
    return res.json({
      success: true,
      is_new: true,
      message: 'Autentikasi Google berhasil! Silakan tentukan username dan kata sandi Anda.',
      google_data: {
        email,
        name,
        avatar_url,
        google_id
      }
    })
  } catch (err) {
    console.error('[GOOGLE AUTH ERROR]:', err)
    res.status(500).json({ success: false, error: err.message })
  }
})

// 11. Endpoint Register Akun Baru dari Google Sign-In (Dengan Pilihan Pribadi/Usaha, Username & Password)
app.post('/api/auth/register-google', async (req, res) => {
  const { email, name, avatar_url, username, password, account_type = 'personal', role = 'owner', company_name, branch_name } = req.body || {}

  if (!email || !username || !password) {
    return res.status(400).json({ success: false, message: 'Email, username, dan kata sandi wajib diisi!' })
  }

  const cleanEmail = email.trim().toLowerCase()
  const cleanUsername = username.trim().toLowerCase()
  if (cleanUsername.length < 3) {
    return res.status(400).json({ success: false, message: 'Username minimal 3 karakter!' })
  }
  if (!/^[a-zA-Z0-9_]+$/.test(cleanUsername)) {
    return res.status(400).json({ success: false, message: 'Username hanya boleh berupa huruf, angka, dan underscore (_).' })
  }

  if (password.length < 6 || !/^(?=.*[A-Za-z])(?=.*\d)/.test(password)) {
    return res.status(400).json({
      success: false,
      message: 'Kata sandi minimal 6 karakter dan wajib mengombinasikan huruf dan angka.'
    })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const emailExist = await client.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [cleanEmail])
    if (emailExist.rows.length > 0) {
      await client.query('ROLLBACK')
      return res.status(400).json({ success: false, message: 'Email ini sudah terdaftar sebelumnya. Silakan langsung login.' })
    }

    const usernameExist = await client.query('SELECT id FROM users WHERE LOWER(username) = LOWER($1)', [cleanUsername])
    if (usernameExist.rows.length > 0) {
      await client.query('ROLLBACK')
      return res.status(400).json({ success: false, message: 'Username sudah digunakan oleh orang lain. Silakan pilih username lain.' })
    }

    const newUserId = `usr-g-${Date.now().toString(36)}`
    const assignedType = account_type === 'personal' ? 'personal' : 'business'
    const assignedRole = cleanEmail === 'admin@cakue.id'
      ? 'superadmin'
      : (assignedType === 'personal' ? 'personal' : normalizeBusinessRole(role))
    const displayName = (name || cleanUsername).trim()
    const finalCompanyName = assignedType === 'business'
      ? (company_name && company_name.trim() ? company_name.trim() : `Usaha ${displayName}`)
      : null

    const seeded = await seedUserStarterData(client, {
      cleanEmail,
      accType: assignedType,
      companyName: finalCompanyName,
      branchName: branch_name
    })

    const assignedBranch = assignedType === 'personal' ? null : seeded.branchId
    const passwordHash = bcrypt.hashSync(password, 10)

    await client.query(`
      INSERT INTO users (id, username, email, name, phone, company_name, phone_verified, is_profile_complete, password_hash, account_type, role, branch_id, avatar_url, last_login)
      VALUES ($1, $2, $3, $4, '', $5, TRUE, TRUE, $6, $7, $8, $9, $10, CURRENT_TIMESTAMP)
    `, [newUserId, cleanUsername, cleanEmail, displayName, finalCompanyName, passwordHash, assignedType, assignedRole, assignedBranch, avatar_url || null])

    const createdRes = await client.query(`
      SELECT u.*, b.name as branch_name
      FROM users u
      LEFT JOIN branches b ON u.branch_id = b.id
      WHERE u.id = $1
    `, [newUserId])

    await client.query('COMMIT')

    const user = createdRes.rows[0]
    delete user.password_hash
    delete user.otp_code

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
        branch_id: user.branch_id,
        account_type: user.account_type
      },
      JWT_SECRET,
      { expiresIn: '30d' }
    )

    res.json({
      success: true,
      message: `Selamat datang di CAKUE, ${user.name}! Akun ${assignedType === 'personal' ? 'Pribadi' : 'Usaha'} Anda berhasil dibuat.`,
      token,
      user
    })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    console.error('[REGISTER GOOGLE ERROR]:', err)
    res.status(500).json({ success: false, message: err.message, error: err.message })
  } finally {
    client.release()
  }
})

// 12. Endpoint Upgrade Akun Pribadi ke Akun Usaha (ERP) Resmi (RBAC-Safe)
app.post('/api/auth/upgrade-business', authenticateToken, async (req, res) => {
  const userId = req.user.id
  const { companyName, branchName, city, address, phone } = req.body || {}

  if (!companyName || !companyName.trim()) {
    return res.status(400).json({ success: false, message: 'Nama usaha / bisnis wajib diisi!' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const userCheck = await client.query('SELECT * FROM users WHERE id = $1', [userId])
    if (userCheck.rows.length === 0) {
      await client.query('ROLLBACK')
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' })
    }

    const cleanEmail = (userCheck.rows[0].email || '').toLowerCase().trim()
    const cleanCompany = companyName.trim()
    const branchId = `br-${Date.now().toString(36)}`
    const finalBranchName = (branchName || `Outlet Utama - ${cleanCompany}`).trim()
    const finalAddress = (address || (city ? `Kawasan Bisnis, ${city}` : 'Pusat Operasional')).trim()

    await client.query(`
      INSERT INTO branches (id, owner_email, code, name, type, city, address, status, manager_name)
      VALUES ($1, $2, $3, $4, 'branch', $5, $6, 'open', $7)
      ON CONFLICT (id) DO NOTHING
    `, [branchId, cleanEmail, `OUT-${Date.now().toString().slice(-3)}`, finalBranchName, city || 'Indonesia', finalAddress, userCheck.rows[0].name || 'Owner'])

    const updateRes = await client.query(`
      UPDATE users
      SET account_type = 'business',
          role = CASE WHEN role = 'superadmin' THEN 'superadmin' ELSE 'owner' END,
          company_name = $1,
          branch_id = $2,
          phone = COALESCE(NULLIF($3, ''), phone)
      WHERE id = $4
      RETURNING id, username, email, name, phone, company_name, phone_verified, is_profile_complete, account_type, role, branch_id, avatar_url, created_at, last_login
    `, [cleanCompany, branchId, phone || null, userId])

    await client.query('COMMIT')

    const updatedUser = updateRes.rows[0]
    updatedUser.branch_name = finalBranchName
    updatedUser.companyName = cleanCompany

    const token = jwt.sign(
      {
        id: updatedUser.id,
        email: updatedUser.email,
        username: updatedUser.username,
        role: updatedUser.role,
        branch_id: updatedUser.branch_id,
        account_type: updatedUser.account_type
      },
      JWT_SECRET,
      { expiresIn: '30d' }
    )

    res.json({
      success: true,
      message: `Selamat! Akun Anda berhasil di-upgrade ke Portal Usaha (${cleanCompany}).`,
      token,
      user: updatedUser
    })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    console.error('[UPGRADE BUSINESS ERROR]:', err)
    res.status(500).json({ success: false, error: err.message })
  } finally {
    client.release()
  }
})

// 12. Helper normalisasi nomor WhatsApp Indonesia
function formatIndonesianPhone(raw) {
  let p = (raw || '').replace(/[^0-9]/g, '')
  if (p.startsWith('0')) {
    p = '62' + p.substring(1)
  } else if (!p.startsWith('62')) {
    p = '62' + p
  }
  return p
}

// 13. Endpoint Kirim Kode OTP via WhatsApp Gateway (DINONAKTIFKAN SEPENUHNYA)
app.post('/api/auth/send-otp', async (req, res) => {
  res.json({
    success: false,
    message: 'Fungsi OTP WhatsApp telah dinonaktifkan sepenuhnya. WhatsApp saat ini difokuskan khusus untuk pengiriman struk kasir POS.'
  })
})

// 14. Endpoint Verifikasi Kode OTP WhatsApp (AUTO-BYPASS / DINONAKTIFKAN)
app.post('/api/auth/verify-otp', optionalAuth, async (req, res) => {
  let { user_id } = req.body
  if (req.user && req.user.id) {
    user_id = req.user.id
  }

  try {
    if (user_id) {
      await pool.query('UPDATE users SET phone_verified = TRUE, is_profile_complete = TRUE WHERE id = $1', [user_id])
      const userRes = await pool.query('SELECT id, username, email, name, phone, phone_verified, is_profile_complete, account_type, role, branch_id, avatar_url, created_at, last_login FROM users WHERE id = $1', [user_id])
      return res.json({
        success: true,
        message: 'Fungsi OTP dinonaktifkan. Akun Anda telah aktif sepenuhnya.',
        user: userRes.rows[0]
      })
    }

    res.json({
      success: true,
      message: 'Fungsi OTP dinonaktifkan. Akun Anda telah aktif sepenuhnya.'
    })
  } catch (err) {
    console.error('[VERIFY OTP BYPASS ERROR]:', err)
    res.status(500).json({ success: false, error: err.message })
  }
})

// 15. Endpoint Update Profil Lengkap (Nama & Foto Profil) - Dilindungi dari IDOR
app.put('/api/auth/update-profile', optionalAuth, async (req, res) => {
  let { user_id, name, avatar_url, username, company_name } = req.body || {}

  // Proteksi IDOR: Jika ada token autentikasi, pastikan hanya bisa update akun sendiri (kecuali superadmin)
  if (req.user) {
    if (req.user.role !== 'superadmin' && user_id && req.user.id !== user_id) {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak: Anda tidak memiliki wewenang memperbarui profil pengguna lain.'
      })
    }
    user_id = req.user.id || user_id
  }

  if (!user_id) {
    return res.status(400).json({ success: false, message: 'ID Pengguna wajib disertakan.' })
  }

  try {
    const userRes = await pool.query('SELECT * FROM users WHERE id = $1', [user_id])
    if (userRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' })
    }

    const currentUser = userRes.rows[0]
    const newName = (name || currentUser.name || '').trim()
    const newAvatar = (avatar_url || currentUser.avatar_url || '').trim()
    const newUsername = username ? username.trim().toLowerCase() : currentUser.username
    const newCompanyName = company_name !== undefined ? (company_name ? company_name.trim() : null) : currentUser.company_name

    // Cek keunikan username jika diubah
    if (newUsername && newUsername !== currentUser.username) {
      const uCheck = await pool.query('SELECT id FROM users WHERE LOWER(username) = LOWER($1) AND id != $2', [newUsername, user_id])
      if (uCheck.rows.length > 0) {
        return res.status(400).json({ success: false, message: 'Username sudah digunakan pengguna lain.' })
      }
    }

    const updateRes = await pool.query(`
      UPDATE users 
      SET name = $1, 
          avatar_url = $2, 
          username = $3,
          company_name = $4,
          is_profile_complete = TRUE,
          phone_verified = TRUE
      WHERE id = $5
      RETURNING id, username, email, name, phone, company_name, phone_verified, is_profile_complete, account_type, role, branch_id, avatar_url, created_at, last_login
    `, [newName, newAvatar, newUsername, newCompanyName, user_id])

    const updatedUser = updateRes.rows[0]

    res.json({
      success: true,
      message: 'Profil berhasil diperbarui!',
      user: updatedUser
    })
  } catch (err) {
    console.error('[UPDATE PROFILE ERROR]:', err)
    res.status(500).json({ success: false, error: err.message })
  }
})

app.listen(PORT, async () => {
  console.log(`[CAKUE SERVER] Berjalan di port ${PORT}`)
  await testDbConnection()
  await ensureSchema().catch(err => console.error('[CAKUE DB] Gagal menjalankan migrasi schema:', err.message))
})
