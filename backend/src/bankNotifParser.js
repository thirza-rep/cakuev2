import crypto from 'crypto'

const PACKAGE_PROVIDER_MAP = [
  { match: 'bcadigital', provider: 'Blu BCA' },
  { match: 'digital.bca', provider: 'Blu BCA' },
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
  { match: 'jenius', provider: 'Jenius' },
  { match: 'btpn', provider: 'Jenius' },
  { match: 'bsi', provider: 'BSI' },
  { match: 'byond', provider: 'BSI' },
  { match: 'cimb', provider: 'CIMB Niaga' },
  { match: 'octo', provider: 'CIMB Niaga' },
  { match: 'permata', provider: 'Permata' },
  { match: 'danamon', provider: 'Danamon' },
  { match: 'allo', provider: 'Allo Bank' },
  { match: 'krom', provider: 'Krom Bank' },
  { match: 'superbank', provider: 'Superbank' },
  { match: 'neobank', provider: 'Neobank' },
  { match: 'bankneo', provider: 'Neobank' },
  { match: 'bnc', provider: 'Neobank' },
  { match: 'gobiz', provider: 'GoBiz' },
  { match: 'grab', provider: 'GrabMerchant' },
  { match: 'gopay', provider: 'GoPay' },
  { match: 'gojek', provider: 'GoPay' },
  { match: 'ovo', provider: 'OVO' },
  { match: 'danabisnis', provider: 'DANA' },
  { match: 'dana', provider: 'DANA' },
  { match: 'shopee', provider: 'ShopeePay' },
  { match: 'linkaja', provider: 'LinkAja' },
  { match: 'flip', provider: 'Flip' },
  { match: 'midtrans', provider: 'QRIS' }
]

const TEXT_PROVIDER_RULES = [
  { regex: /\b(blu\s*by\s*bca|bca\s*digital|\bblu\b)\b/i, provider: 'Blu BCA' },
  { regex: /\b(mybca|m-bca|klikbca|bca)\b/i, provider: 'BCA' },
  { regex: /\b(livin|mandiri)\b/i, provider: 'Mandiri' },
  { regex: /\b(brimo|bri)\b/i, provider: 'BRI' },
  { regex: /\b(wondr|bni)\b/i, provider: 'BNI' },
  { regex: /\bseabank\b/i, provider: 'SeaBank' },
  { regex: /\bjago\b/i, provider: 'Bank Jago' },
  { regex: /\b(jenius|btpn)\b/i, provider: 'Jenius' },
  { regex: /\b(bsi|byond)\b/i, provider: 'BSI' },
  { regex: /\b(cimb|octo)\b/i, provider: 'CIMB Niaga' },
  { regex: /\bpermata\b/i, provider: 'Permata' },
  { regex: /\bdanamon\b/i, provider: 'Danamon' },
  { regex: /\ballo\s*bank\b/i, provider: 'Allo Bank' },
  { regex: /\bkrom\b/i, provider: 'Krom Bank' },
  { regex: /\bsuperbank\b/i, provider: 'Superbank' },
  { regex: /\b(neobank|bank\s*neo|bnc)\b/i, provider: 'Neobank' },
  { regex: /\bgobiz\b/i, provider: 'GoBiz' },
  { regex: /\b(grabmerchant|grab\s*merchant|ovo\s*merchant)\b/i, provider: 'GrabMerchant' },
  { regex: /\bgopay\b/i, provider: 'GoPay' },
  { regex: /\bovo\b/i, provider: 'OVO' },
  { regex: /\bdana\b/i, provider: 'DANA' },
  { regex: /\bshopeepay\b/i, provider: 'ShopeePay' },
  { regex: /\blinkaja\b/i, provider: 'LinkAja' },
  { regex: /\bflip\b/i, provider: 'Flip' },
  { regex: /\bqris\b/i, provider: 'QRIS' }
]

const BLOCKED_OTP_OR_PROMO = [
  /\botp\b/i,
  /\bkode\s*(verifikasi|akses|keamanan|aktivasi|rahasi[a]?)\b/i,
  /\bjangan\s*(berikan|bagikan|sebarkan|kasih)\b/i,
  /\bverification\s*code\b/i,
  /\b(cashback\s*hingga|diskon\s*(s\.?d|hingga)|promo\s*spesial|klaim\s*voucher|gratis\s*ongkir|menangkan\s*hadiah|cicilan\s*0%|penawaran\s*terbatas|voucher\s*rp)\b/i
]

const INCOME_PATTERNS = [
  /\b(cr|kredit|mutasi\s*kredit|credit)\b/i,
  /\b(dana\s*masuk|uang\s*masuk|transfer\s*masuk|mutasi\s*masuk|pembayaran\s*masuk|saldo\s*masuk|saldo\s*bertambah|berhasil\s*masuk|masuk\s*ke\s*(rekening|saldo|ovo|gopay|dana|shopeepay|blu|jago|seabank))\b/i,
  /\b(berhasil\s*menerima|kamu\s*menerima|anda\s*menerima|telah\s*menerima|menerima\s*(dana|uang|transfer|pembayaran|saldo|rp))\b/i,
  /\b(pembayaran\b.{0,40}\bditerima|qris\b.{0,30}\b(masuk|diterima)|pembayaran\s*dari\s*pelanggan|diterima\s*(sebesar|rp|idr|dari)|settlement\s*(qris|berhasil)|top\s*up.*?(berhasil|masuk|sukses)|refund)\b/i
]

const EXPENSE_PATTERNS = [
  /\b(db|debet|mutasi\s*debet|debit)\b/i,
  /\b(pembayaran\s*(?:qris|tagihan|va|virtual\s*account|merchant|ke|di)(?!.{0,40}\bditerima)(?!\s*dari\s+pelanggan)|pembayaran\b(?!.{0,40}\bditerima).*?\b(berhasil|sukses))\b/i,
  /\b(transaksi\s*(berhasil|sukses|qris|kartu)(?!.{0,40}\bditerima)|berhasil\s*(bayar|membayar|kirim|transfer|beli)|bayar\s*(ke|di|qris|tagihan|merchant|rp|idr))\b/i,
  /\b(transfer\s*(ke|keluar|berhasil\s*ke)|kirim\s*(uang|dana)|tarik\s*tunai|penarikan\s*dana|pencairan\s*ke\s*rekening|top\s*up\s*(ke|saldo)|pengeluaran)\b/i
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
