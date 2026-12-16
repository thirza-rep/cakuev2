import express from 'express'
import crypto from 'crypto'
import { pool } from './db.js'
import { parseBankNotification } from './bankNotifParser.js'
import { isDemoEmail } from './seedDefaults.js'

const DEMO_PROVIDER_MAP = {
  BCA: 'BCA Prioritas',
  Mandiri: 'Bank Mandiri Bisnis',
  BRI: 'Bank Operasional',
  BNI: 'Bank Operasional',
  SeaBank: 'Bank Operasional',
  'Bank Jago': 'Bank Operasional',
  GoPay: 'GoPay & OVO E-Wallet',
  OVO: 'GoPay & OVO E-Wallet',
  DANA: 'QRIS & E-Wallet',
  ShopeePay: 'QRIS & E-Wallet',
  QRIS: 'QRIS & E-Wallet'
}

const EWALLET_PROVIDERS = new Set([
  'GoPay', 'OVO', 'DANA', 'ShopeePay', 'LinkAja', 'QRIS', 'GoBiz', 'GrabMerchant', 'Flip'
])

export function createAutoCaptureRouter(authenticateToken) {
  const router = express.Router()

  function resolveOwnerEmail(req) {
    const tokenEmail = (req.user?.email || '').toLowerCase().trim()
    const requested = (req.headers['x-workspace-email'] || req.query?.owner_email || '').toLowerCase().trim()
    if (requested && req.user?.role === 'superadmin') return requested
    return tokenEmail
  }

  async function getOrCreateSettings(client, ownerEmail) {
    const res = await client.query('SELECT * FROM auto_capture_settings WHERE owner_email = $1', [ownerEmail])
    if (res.rows.length > 0) return res.rows[0]

    const webhookToken = crypto.randomBytes(16).toString('hex')
    const defaultMap = isDemoEmail(ownerEmail) ? DEMO_PROVIDER_MAP : {}
    const ins = await client.query(`
      INSERT INTO auto_capture_settings (owner_email, auto_post_enabled, min_confidence, provider_account_map, webhook_token)
      VALUES ($1, FALSE, 0.70, $2::jsonb, $3)
      RETURNING *
    `, [ownerEmail, JSON.stringify(defaultMap), webhookToken])
    return ins.rows[0]
  }

  async function resolveTargetAccount(client, ownerEmail, provider, providerMap = {}) {
    const fallbackMap = isDemoEmail(ownerEmail) ? DEMO_PROVIDER_MAP : {}
    const preferredName = providerMap?.[provider] || fallbackMap[provider]
    if (preferredName) {
      const exact = await client.query(
        'SELECT id, client_id, name, account_group FROM accounts WHERE owner_email = $1 AND LOWER(name) = LOWER($2) LIMIT 1',
        [ownerEmail, preferredName]
      )
      if (exact.rows.length > 0) return exact.rows[0]
    }

    // Check if account name directly mentions provider (e.g. user added "Rekening BCA")
    if (provider && provider !== 'Lainnya') {
      const byName = await client.query(
        'SELECT id, client_id, name, account_group FROM accounts WHERE owner_email = $1 AND LOWER(name) LIKE $2 ORDER BY created_at ASC LIMIT 1',
        [ownerEmail, `%${provider.toLowerCase()}%`]
      )
      if (byName.rows.length > 0) return byName.rows[0]
    }

    // Fallback by provider type (ewallet vs bank)
    const isEwallet = EWALLET_PROVIDERS.has(provider)
    const groupRes = await client.query(
      'SELECT id, client_id, name, account_group FROM accounts WHERE owner_email = $1 AND LOWER(account_group) = $2 ORDER BY created_at ASC LIMIT 1',
      [ownerEmail, isEwallet ? 'ewallet' : 'bank']
    )
    if (groupRes.rows.length > 0) return groupRes.rows[0]

    const anyRes = await client.query(
      'SELECT id, client_id, name, account_group FROM accounts WHERE owner_email = $1 ORDER BY created_at ASC LIMIT 1',
      [ownerEmail]
    )
    return anyRes.rows[0] || null
  }

  async function postToJournalAndAccount(client, ownerEmail, { txId, txType, amount, accountName, category, desc, tag, dateStr }) {
    const accRes = await client.query(
      'SELECT id, name FROM accounts WHERE owner_email = $1 AND LOWER(name) = LOWER($2) LIMIT 1',
      [ownerEmail, accountName]
    )
    const acc = accRes.rows[0]
    if (acc && amount > 0) {
      if (txType === 'income') {
        await client.query('UPDATE accounts SET current_balance = current_balance + $1 WHERE id = $2', [amount, acc.id])
      } else {
        await client.query('UPDATE accounts SET current_balance = GREATEST(0, current_balance - $1) WHERE id = $2', [amount, acc.id])
      }
    }

    const jRes = await client.query(`
      INSERT INTO journal_entries (
        owner_email, tx_id, transaction_date, category, description, tx_type, amount, account_name, tag, verified, reference_no
      )
      VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, $9, TRUE, $2)
      ON CONFLICT (owner_email, tx_id) WHERE owner_email IS NOT NULL AND tx_id IS NOT NULL DO NOTHING
      RETURNING id
    `, [
      ownerEmail,
      txId,
      dateStr || new Date().toISOString().slice(0, 10),
      category || 'Auto-Rekap',
      desc,
      txType,
      amount,
      acc?.name || accountName,
      tag || 'Auto-Notif'
    ])

    if (jRes.rows[0]?.id && acc?.id) {
      await client.query(
        'INSERT INTO journal_lines (journal_id, account_id, debit, credit) VALUES ($1, $2, $3, $4)',
        [jRes.rows[0].id, acc.id, txType === 'income' ? amount : 0, txType === 'expense' ? amount : 0]
      )
    }
    return txId
  }

  // 1. Get captured notifications + settings + stats
  router.get('/finance/auto-capture', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const client = await pool.connect()
    try {
      const settings = await getOrCreateSettings(client, ownerEmail)
      const capRes = await client.query(
        'SELECT * FROM captured_notifications WHERE owner_email = $1 ORDER BY created_at DESC LIMIT 100',
        [ownerEmail]
      )
      const statsRes = await client.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'pending_review')::int AS pending_count,
          COUNT(*) FILTER (WHERE status IN ('auto_posted', 'approved'))::int AS posted_count,
          COALESCE(SUM(amount) FILTER (WHERE status IN ('auto_posted', 'approved') AND tx_type = 'income'), 0)::numeric AS auto_income,
          COALESCE(SUM(amount) FILTER (WHERE status IN ('auto_posted', 'approved') AND tx_type = 'expense'), 0)::numeric AS auto_expense
        FROM captured_notifications
        WHERE owner_email = $1
      `, [ownerEmail])

      res.json({
        success: true,
        settings: {
          autoPostEnabled: Boolean(settings.auto_post_enabled),
          minConfidence: Number(settings.min_confidence || 0.7),
          providerAccountMap: settings.provider_account_map || (isDemoEmail(ownerEmail) ? DEMO_PROVIDER_MAP : {}),
          webhookToken: settings.webhook_token
        },
        stats: statsRes.rows[0] || { pending_count: 0, posted_count: 0, auto_income: 0, auto_expense: 0 },
        captures: capRes.rows.map(r => ({
          id: r.id,
          source: r.source,
          packageName: r.package_name,
          provider: r.provider,
          rawTitle: r.raw_title,
          rawText: r.raw_text,
          txType: r.tx_type,
          amount: Number(r.amount) || 0,
          accountName: r.account_name,
          category: r.category,
          merchantOrSender: r.merchant_or_sender,
          confidence: Number(r.confidence) || 0,
          status: r.status,
          journalTxId: r.journal_tx_id,
          capturedAt: r.captured_at
        }))
      })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  // 2. Update auto-capture settings
  router.put('/finance/auto-capture/settings', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const { autoPostEnabled, minConfidence, providerAccountMap } = req.body || {}
    const client = await pool.connect()
    try {
      await getOrCreateSettings(client, ownerEmail)
      await client.query(`
        UPDATE auto_capture_settings SET
          auto_post_enabled = COALESCE($2, auto_post_enabled),
          min_confidence = COALESCE($3, min_confidence),
          provider_account_map = COALESCE($4::jsonb, provider_account_map),
          updated_at = CURRENT_TIMESTAMP
        WHERE owner_email = $1
      `, [
        ownerEmail,
        typeof autoPostEnabled === 'boolean' ? autoPostEnabled : null,
        minConfidence !== undefined ? Number(minConfidence) : null,
        providerAccountMap ? JSON.stringify(providerAccountMap) : null
      ])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  // 3. Ingest notification (Android NotificationListenerService or Web Simulator)
  router.post('/finance/auto-capture', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const { packageName = '', title = '', text = '', source = 'android_notif', timestampMs, forceIgnoreDuplicate = false } = req.body || {}
    if (!text && !title) {
      return res.status(400).json({ success: false, message: 'Teks notifikasi wajib disertakan.' })
    }

    const parsed = parseBankNotification({
      packageName,
      title,
      text,
      ownerEmail,
      timestampMs: Number(timestampMs) || Date.now()
    })

    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const settings = await getOrCreateSettings(client, ownerEmail)
      const targetAcc = await resolveTargetAccount(client, ownerEmail, parsed.provider, settings.provider_account_map)
      const accountName = targetAcc?.name || 'Dompet Tunai (Kas Utama)'

      const effectiveDedup = forceIgnoreDuplicate
        ? `${parsed.dedupHash}-${Date.now()}`
        : parsed.dedupHash

      const dupCheck = await client.query(
        'SELECT id, status, amount, provider FROM captured_notifications WHERE owner_email = $1 AND dedup_hash = $2 LIMIT 1',
        [ownerEmail, effectiveDedup]
      )
      if (dupCheck.rows.length > 0) {
        await client.query('COMMIT')
        return res.json({
          success: true,
          duplicate: true,
          message: 'Notifikasi duplikat dalam jendela 5 menit diabaikan (anti double-counting).',
          capture: dupCheck.rows[0]
        })
      }

      const captureId = `CAP-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`
      let status = 'pending_review'
      let journalTxId = null

      if (parsed.ignored) {
        status = parsed.reason === 'OTP_OR_PROMO_FILTERED' ? 'ignored_promo' : 'pending_review'
      } else if (settings.auto_post_enabled && parsed.confidence >= Number(settings.min_confidence || 0.7)) {
        status = 'auto_posted'
        journalTxId = `AUTO-${Date.now().toString().slice(-6)}`
        await postToJournalAndAccount(client, ownerEmail, {
          txId: journalTxId,
          txType: parsed.txType,
          amount: parsed.amount,
          accountName,
          category: parsed.category,
          desc: `[${parsed.provider}] ${parsed.merchantOrSender ? parsed.merchantOrSender + ' — ' : ''}${text.slice(0, 90)}`,
          tag: 'Auto-Notif'
        })
      }

      await client.query(`
        INSERT INTO captured_notifications (
          id, owner_email, dedup_hash, source, package_name, provider, raw_title, raw_text,
          tx_type, amount, account_name, category, merchant_or_sender, confidence, status, journal_tx_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      `, [
        captureId, ownerEmail, effectiveDedup, source, packageName, parsed.provider, title, text,
        parsed.txType, parsed.amount, accountName, parsed.category, parsed.merchantOrSender,
        parsed.confidence, status, journalTxId
      ])

      await client.query('COMMIT')
      res.json({
        success: true,
        duplicate: false,
        parsed,
        status,
        journalTxId,
        capture: {
          id: captureId,
          provider: parsed.provider,
          txType: parsed.txType,
          amount: parsed.amount,
          accountName,
          category: parsed.category,
          merchantOrSender: parsed.merchantOrSender,
          confidence: parsed.confidence,
          status,
          journalTxId
        }
      })
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  // 4. Approve pending capture -> post to journal & account balance
  router.post('/finance/auto-capture/:id/approve', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    const { txType, amount, accountName, category, desc } = req.body || {}
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const capRes = await client.query(
        'SELECT * FROM captured_notifications WHERE id = $1 AND owner_email = $2 LIMIT 1',
        [req.params.id, ownerEmail]
      )
      if (capRes.rows.length === 0) {
        await client.query('ROLLBACK')
        return res.status(404).json({ success: false, message: 'Data notifikasi tidak ditemukan' })
      }
      const cap = capRes.rows[0]
      if (cap.status === 'auto_posted' || cap.status === 'approved') {
        await client.query('COMMIT')
        return res.json({ success: true, alreadyPosted: true, journalTxId: cap.journal_tx_id })
      }

      const finalType = txType || cap.tx_type || 'expense'
      const finalAmt = Number(amount !== undefined ? amount : cap.amount) || 0
      const finalAcc = accountName || cap.account_name || 'Dompet Tunai (Kas Utama)'
      const finalCat = category || cap.category || 'Auto-Rekap'
      const finalDesc = desc || `[${cap.provider}] ${cap.merchant_or_sender || ''} — ${cap.raw_text.slice(0, 90)}`
      const journalTxId = `AUTO-${Date.now().toString().slice(-6)}`

      if (finalAmt <= 0) {
        await client.query('ROLLBACK')
        return res.status(400).json({ success: false, message: 'Nominal harus lebih besar dari Rp 0 untuk disetujui' })
      }

      await postToJournalAndAccount(client, ownerEmail, {
        txId: journalTxId,
        txType: finalType,
        amount: finalAmt,
        accountName: finalAcc,
        category: finalCat,
        desc: finalDesc,
        tag: 'Auto-Notif'
      })

      await client.query(`
        UPDATE captured_notifications
        SET status = 'approved', tx_type = $3, amount = $4, account_name = $5, category = $6, journal_tx_id = $7
        WHERE id = $1 AND owner_email = $2
      `, [cap.id, ownerEmail, finalType, finalAmt, finalAcc, finalCat, journalTxId])

      await client.query('COMMIT')
      res.json({ success: true, journalTxId })
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      res.status(500).json({ success: false, error: err.message })
    } finally {
      client.release()
    }
  })

  // 5. Reject / ignore capture
  router.post('/finance/auto-capture/:id/reject', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    try {
      await pool.query(
        "UPDATE captured_notifications SET status = 'rejected' WHERE id = $1 AND owner_email = $2",
        [req.params.id, ownerEmail]
      )
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  // 6. Delete capture log
  router.delete('/finance/auto-capture/:id', authenticateToken, async (req, res) => {
    const ownerEmail = resolveOwnerEmail(req)
    try {
      await pool.query(
        'DELETE FROM captured_notifications WHERE id = $1 AND owner_email = $2',
        [req.params.id, ownerEmail]
      )
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  return router
}
