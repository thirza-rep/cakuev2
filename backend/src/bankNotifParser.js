import crypto from 'crypto'

const PACKAGE_PROVIDER_MAP = [
  { match: 'com.bca', provider: 'BCA' },
  { match: 'mybca', provider: 'BCA' },
  { match: 'mandiri', provider: 'Mandiri' },
  { match: 'livin', provider: 'Mandiri' },
  { match: 'bri', provider: 'BRI' },
  { match: 'brimo', provider: 'BRI' },
  { match: 'bni', provider: 'BNI' },
  { match: 'wondr', provider: 'BNI' },
  { match: 'seabank', provider: 'SeaBank' },
  { match: 'bankbk', provider: 'SeaBank' },
  { match: 'jago', provider: 'Bank Jago' },
  { match: 'gopay', provider: 'GoPay' },
  { match: 'gojek', provider: 'GoPay' },
  { match: 'ovo', provider: 'OVO' },
  { match: 'dana', provider: 'DANA' },
  { match: 'shopee', provider: 'ShopeePay' },
  { match: 'linkaja', provider: 'LinkAja' }
]

const TEXT_PROVIDER_RULES = [
  { regex: /\b(mybca|m-bca|klikbca|bca)\b/i, provider: 'BCA' },
  { regex: /\b(livin|mandiri)\b/i, provider: 'Mandiri' },
  { regex: /\b(brimo|bri)\b/i, provider: 'BRI' },
  { regex: /\b(wondr|bni)\b/i, provider: 'BNI' },
  { regex: /\bseabank\b/i, provider: 'SeaBank' },
  { regex: /\bjago\b/i, provider: 'Bank Jago' },
  { regex: /\bgopay\b/i, provider: 'GoPay' },
  { regex: /\bovo\b/i, provider: 'OVO' },
  { regex: /\bdana\b/i, provider: 'DANA' },
  { regex: /\bshopeepay\b/i, provider: 'ShopeePay' },
  { regex: /\blinkaja\b/i, provider: 'LinkAja' },
  { regex: /\bqris\b/i, provider: 'QRIS' }
]

const BLOCKED_OTP_OR_PROMO = [
  /\botp\b/i,
  /\bkode\s*(verifikasi|akses|keamanan|aktivasi|rahasi[a]?)\b/i,
  /\bjangan\s*(berikan|bagikan|sebarkan|kasih)\b/i,
  /\bverification\s*code\b/i,
  /\b(cashback\s*hingga|diskon\s*(s\.?d|hingga)|promo\s*spesial|klaim\s*voucher|gratis\s*ongkir|menangkan\s*hadiah|cicilan\s*0%|penawaran\s*terbatas)\b/i
]

const INCOME_PATTERNS = [
  /\bcr\b/i,
  /\b(dana\s*masuk|uang\s*masuk|transfer\s*masuk|mutasi\s*masuk|pembayaran\s*masuk|saldo\s*masuk|berhasil\s*masuk|masuk\s*ke\s*(rekening|saldo|ovo|gopay|dana|shopeepay))\b/i,
  /\b(berhasil\s*menerima|kamu\s*menerima|anda\s*menerima|telah\s*menerima|menerima\s*(dana|uang|transfer|pembayaran|saldo|rp))\b/i,
  /\b(qris\s*(masuk|diterima)|pembayaran\s*qris\s*diterima|top\s*up.*?(berhasil|masuk|sukses)|refund|pencairan\s*dana)\b/i
]

const EXPENSE_PATTERNS = [
  /\bdb\b/i,
  /\b(pembayaran\s*(qris|tagihan|va|virtual\s*account|berhasil|sukses|ke|di)|pembayaran\b.*?\b(berhasil|sukses))\b/i,
  /\b(transaksi\s*(berhasil|sukses|qris)|berhasil\s*(bayar|membayar|kirim|transfer)|bayar\s*(ke|di|qris|tagihan|rp|idr))\b/i,
  /\b(transfer\s*(ke|keluar|berhasil\s*ke)|kirim\s*uang|tarik\s*tunai|top\s*up\s*(ke|saldo)|pengeluaran|debit)\b/i
]

export function normalizeIndonesianAmount(rawStr) {
  if (!rawStr) return 0
  let s = String(rawStr).trim().replace(/[^\d.,]/g, '')
  if (!s) return 0

  // Format: 25,000.00 (US/BCA CR) or 1,250,000.00
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) {
    s = s.replace(/,/g, '')
    return Math.round(parseFloat(s) || 0)
  }

  // Format: 25.000,00 or 1.250.000,00 (Standard ID)
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.')
    return Math.round(parseFloat(s) || 0)
  }

  // Format: 25000,00 or 25000.00
  if (/^\d+[.,]\d{2}$/.test(s)) {
    s = s.replace(',', '.')
    return Math.round(parseFloat(s) || 0)
  }

  // Format: 150.000 or 150,000 without decimals
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) {
    s = s.replace(/[.,]/g, '')
    return Math.round(parseFloat(s) || 0)
  }

  // Plain digits
  return Math.round(parseFloat(s.replace(/[^\d]/g, '')) || 0)
}

export function extractAmount(text) {
  const patterns = [
    /(?:rp\.?|idr)\s*([\d.,]+)/gi,
    /(?:sebesar|nominal|senilai|jumlah|total|cr|db)\s*(?:rp\.?|idr)?\s*([\d.,]+)/gi
  ]
  for (const re of patterns) {
    let m
    while ((m = re.exec(text)) !== null) {
      const val = normalizeIndonesianAmount(m[1])
      if (val >= 100 && val <= 10000000000) {
        return val
      }
    }
  }
  return 0
}

export function detectProvider(packageName = '', title = '', text = '') {
  const pkg = String(packageName || '').toLowerCase()
  for (const item of PACKAGE_PROVIDER_MAP) {
    if (pkg.includes(item.match)) return item.provider
  }
  const combined = `${title} ${text}`
  for (const rule of TEXT_PROVIDER_RULES) {
    if (rule.regex.test(combined)) return rule.provider
  }
  return 'Lainnya'
}

export function inferCategory(text, txType, provider) {
  const lower = text.toLowerCase()
  if (txType === 'income') {
    if (/qris|penjualan|omset|kasir|merchant|settlement/i.test(lower)) return 'Penjualan / Omset'
    if (/top\s*up|refund/i.test(lower)) return 'Top Up / Refund'
    return 'Pemasukan Otomatis'
  }
  if (/pln|token|listrik|pdam|wifi|indihome|telkom|pulsa|paket\s*data/i.test(lower)) return 'Operasional'
  if (/pertamina|shell|spbu|bbm|bensin|tol|grab|gojek|maxim|parkir/i.test(lower)) return 'Transportasi'
  if (/kopi|cafe|resto|warung|makan|gofood|shopeefood|grabfood|alfamart|indomaret|minimarket/i.test(lower)) return 'Makan & Minum'
  if (/bahan|supplier|grosir|tokopedia|shopee|lazada/i.test(lower)) return 'Bahan Baku'
  if (provider === 'QRIS' || /qris/i.test(lower)) return 'Pembayaran QRIS'
  return 'Pengeluaran Otomatis'
}

export function extractCounterparty(text) {
  const clean = (s) => s
    .split(/\b(?:sebesar|nominal|senilai|rp\.?|idr|berhasil|sukses|pada|a\/c|dengan)\b/i)[0]
    .trim()
    .replace(/[.,-]+$/, '')

  const keMatch = text.match(/\b(?:ke|di|merchant|kepada)\s+([A-Za-z0-9 .,'&/-]{3,50})/i)
  if (keMatch) {
    const c = clean(keMatch[1])
    if (c.length >= 2) return c
  }
  const dariMatch = text.match(/\b(?:dari|oleh)\s+([A-Za-z0-9 .,'&/-]{3,50})/i)
  if (dariMatch) {
    const c = clean(dariMatch[1])
    if (c.length >= 2) return c
  }
  return ''
}

export function buildDedupHash({ ownerEmail, provider, txType, amount, timestampMs = Date.now() }) {
  const bucket5Min = Math.floor(timestampMs / (5 * 60 * 1000))
  const raw = `${(ownerEmail || '').toLowerCase()}|${provider}|${txType || 'unknown'}|${Math.round(amount || 0)}|${bucket5Min}`
  return crypto.createHash('sha256').update(raw).digest('hex')
}

export function parseBankNotification({ packageName = '', title = '', text = '', ownerEmail = '', timestampMs = Date.now() }) {
  const fullText = `${title ? title + ' ' : ''}${text || ''}`.trim()
  const provider = detectProvider(packageName, title, text)

  for (const blocked of BLOCKED_OTP_OR_PROMO) {
    if (blocked.test(fullText)) {
      return {
        ignored: true,
        reason: 'OTP_OR_PROMO_FILTERED',
        provider,
        txType: null,
        amount: 0,
        confidence: 0,
        dedupHash: crypto.createHash('sha256').update(`ignored|${ownerEmail}|${fullText}|${Math.floor(timestampMs / 60000)}`).digest('hex')
      }
    }
  }

  const amount = extractAmount(fullText)
  let txType = null
  let confidence = 0.2

  const isIncome = INCOME_PATTERNS.some(re => re.test(fullText))
  const isExpense = EXPENSE_PATTERNS.some(re => re.test(fullText))

  if (isIncome && !isExpense) {
    txType = 'income'
    confidence = 0.85
  } else if (isExpense && !isIncome) {
    txType = 'expense'
    confidence = 0.85
  } else if (isIncome && isExpense) {
    // Disambiguate common "Pembayaran QRIS diterima" vs "Transfer berhasil ke"
    if (/\b(diterima|masuk|menerima|cr)\b/i.test(fullText)) {
      txType = 'income'
      confidence = 0.78
    } else {
      txType = 'expense'
      confidence = 0.75
    }
  }

  if (provider !== 'Lainnya') confidence = Math.min(0.99, confidence + 0.1)
  if (amount <= 0) {
    confidence = Math.min(confidence, 0.3)
  }

  const counterparty = extractCounterparty(fullText)
  const category = inferCategory(fullText, txType || 'expense', provider)
  const dedupHash = buildDedupHash({ ownerEmail, provider, txType, amount, timestampMs })

  return {
    ignored: amount <= 0 || !txType,
    reason: amount <= 0 ? 'NO_AMOUNT_FOUND' : (!txType ? 'DIRECTION_UNCLEAR' : 'PARSED_OK'),
    provider,
    txType,
    amount,
    category,
    merchantOrSender: counterparty || provider,
    confidence: Number(confidence.toFixed(2)),
    dedupHash
  }
}
