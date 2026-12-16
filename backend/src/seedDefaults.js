export const CLEAN_DEFAULT_ACCOUNTS = [
  { id: 'acc-1', name: 'Dompet Tunai (Kas Utama)', balance: 0, type: 'cash', icon: 'Wallet' },
  { id: 'acc-2', name: 'Bank Operasional', balance: 0, type: 'bank', icon: 'Building' },
  { id: 'acc-3', name: 'QRIS & E-Wallet', balance: 0, type: 'ewallet', icon: 'Smartphone' }
]

export const DEMO_ACCOUNTS = [
  { id: 'acc-1', name: 'Dompet Tunai (Cash)', balance: 1850000, type: 'cash', icon: 'Wallet' },
  { id: 'acc-2', name: 'BCA Prioritas', balance: 24500000, type: 'bank', icon: 'Building' },
  { id: 'acc-3', name: 'Bank Mandiri Bisnis', balance: 48900000, type: 'bank', icon: 'Building2' },
  { id: 'acc-4', name: 'GoPay & OVO E-Wallet', balance: 920000, type: 'ewallet', icon: 'Smartphone' }
]

export const DEMO_TRANSACTIONS = [
  { id: 'TRX-1007', date: '2026-10-16', time: '08:30', category: 'Penjualan / Omset', desc: 'Pendapatan Kasir & QRIS Pagi', type: 'income', amount: 4250000, account: 'BCA Prioritas', tag: 'Bisnis', verified: true },
  { id: 'TRX-1008', date: '2026-10-16', time: '11:15', category: 'Bahan Baku', desc: 'Pembelian Kopi & Bahan Pokok', type: 'expense', amount: 950000, account: 'Bank Mandiri Bisnis', tag: 'HPP', verified: true },
  { id: 'TRX-1009', date: '2026-10-16', time: '13:45', category: 'Makan & Minum', desc: 'Makan Siang & Snack Tim', type: 'expense', amount: 125000, account: 'GoPay & OVO E-Wallet', tag: 'Operasional', verified: true },
  { id: 'TRX-1010', date: '2026-10-15', time: '10:00', category: 'Jasa & Konsultasi', desc: 'Pelunasan Desain Digital Klien', type: 'income', amount: 2800000, account: 'BCA Prioritas', tag: 'Project', verified: true },
  { id: 'TRX-1011', date: '2026-10-15', time: '16:30', category: 'Transportasi', desc: 'Bahan Bakar & Tol Operasional', type: 'expense', amount: 320000, account: 'Dompet Tunai (Cash)', tag: 'Kendaraan', verified: true },
  { id: 'TRX-1001', date: '2026-10-14', time: '09:00', category: 'Penjualan / Omset', desc: 'Pendapatan Kasir Shift Pagi', type: 'income', amount: 3850000, account: 'BCA Prioritas', tag: 'Bisnis', verified: true },
  { id: 'TRX-1002', date: '2026-10-14', time: '14:20', category: 'Bahan Baku', desc: 'Restock Kopi & Susu UHT', type: 'expense', amount: 1450000, account: 'Bank Mandiri Bisnis', tag: 'HPP', verified: true },
  { id: 'TRX-1003', date: '2026-10-13', time: '10:15', category: 'Operasional', desc: 'Listrik & Wifi Cabang Jakarta', type: 'expense', amount: 650000, account: 'BCA Prioritas', tag: 'Utilitas', verified: true },
  { id: 'TRX-1004', date: '2026-10-13', time: '17:00', category: 'Gaji & Upah', desc: 'Uang Makan Karyawan Part-time', type: 'expense', amount: 200000, account: 'Dompet Tunai (Cash)', tag: 'Payroll', verified: true },
  { id: 'TRX-1005', date: '2026-10-12', time: '11:40', category: 'Investasi Pribadi', desc: 'Dividen Reksadana Pasar Uang', type: 'income', amount: 780000, account: 'BCA Prioritas', tag: 'Passive', verified: true },
  { id: 'TRX-1006', date: '2026-10-11', time: '15:10', category: 'Belanja Dapur', desc: 'Kebutuhan Mingguan Rumah', type: 'expense', amount: 480000, account: 'GoPay & OVO E-Wallet', tag: 'Pribadi', verified: true }
]

export const DEMO_DEBTS = [
  {
    id: 'DBT-01',
    contact: 'PT Sumber Pangan Abadi',
    type: 'utang',
    total: 5000000,
    paid: 2000000,
    dueDate: '2026-10-25',
    status: 'Sebagian',
    accountName: 'BCA Prioritas',
    note: 'Pinjaman bahan baku awal',
    payments: [{ id: 'PAY-1', date: '2026-10-05', amount: 2000000, account: 'BCA Prioritas', note: 'Cicilan tahap 1' }]
  },
  {
    id: 'DBT-02',
    contact: 'Toko Berkah Mitra',
    type: 'piutang',
    total: 3200000,
    paid: 0,
    dueDate: '2026-10-20',
    status: 'Belum Lunas',
    accountName: 'Bank Mandiri Bisnis',
    note: 'Konsinyasi produk cake',
    payments: []
  },
  {
    id: 'DBT-03',
    contact: 'Reza Teman Kampus',
    type: 'piutang',
    total: 500000,
    paid: 500000,
    dueDate: '2026-10-10',
    status: 'Lunas',
    accountName: 'Dompet Tunai (Cash)',
    note: 'Talangan beli tiket event',
    payments: [{ id: 'PAY-2', date: '2026-10-10', amount: 500000, account: 'Dompet Tunai (Cash)', note: 'Pelunasan transfer penuh' }]
  }
]

export const DEMO_PRODUCTS = [
  { id: 'PRD-01', sku: 'CKU-KOP-01', name: 'Biji Kopi Arabika Gayo 1kg', category: 'Bahan Baku', hpp: 110000, price: 165000, centralStock: 250, minAlert: 50 },
  { id: 'PRD-02', sku: 'CKU-SSU-02', name: 'Susu UHT Plain 1 Liter', category: 'Bahan Baku', hpp: 16500, price: 24000, centralStock: 480, minAlert: 100 },
  { id: 'PRD-03', sku: 'CKU-SIR-03', name: 'Sirup Karamel Monin 750ml', category: 'Sirup', hpp: 145000, price: 195000, centralStock: 35, minAlert: 15 },
  { id: 'PRD-04', sku: 'CKU-CUP-04', name: 'Paper Cup Hot 8oz (Slop/50pcs)', category: 'Packaging', hpp: 28000, price: 45000, centralStock: 120, minAlert: 30 },
  { id: 'PRD-05', sku: 'CKU-CKU-05', name: 'Cakue Crispy Original (Pack 10)', category: 'Makanan Jadi', hpp: 18000, price: 30000, centralStock: 80, minAlert: 20 },
  { id: 'PRD-06', sku: 'CKU-CKU-06', name: 'Cakue Keju Mozzarella (Pack 10)', category: 'Makanan Jadi', hpp: 24000, price: 40000, centralStock: 65, minAlert: 20 }
]

export const DEMO_BRANCH_STOCKS = {
  'jogja-1': { 'PRD-01': 32, 'PRD-02': 64, 'PRD-03': 8, 'PRD-04': 25, 'PRD-05': 18, 'PRD-06': 15 },
  'jogja-2': { 'PRD-01': 14, 'PRD-02': 28, 'PRD-03': 4, 'PRD-04': 10, 'PRD-05': 8, 'PRD-06': 5 },
  'jogja-3': { 'PRD-01': 5, 'PRD-02': 12, 'PRD-03': 2, 'PRD-04': 6, 'PRD-05': 4, 'PRD-06': 2 },
  'jogja-4': { 'PRD-01': 20, 'PRD-02': 30, 'PRD-03': 6, 'PRD-04': 15, 'PRD-05': 10, 'PRD-06': 8 },
  'jogja-5': { 'PRD-01': 12, 'PRD-02': 24, 'PRD-03': 3, 'PRD-04': 8, 'PRD-05': 6, 'PRD-06': 4 },
  'jogja-6': { 'PRD-01': 15, 'PRD-02': 25, 'PRD-03': 5, 'PRD-04': 10, 'PRD-05': 8, 'PRD-06': 6 }
}

export const DEMO_STOCK_TRANSFERS = [
  {
    id: 'SJ-2026-008',
    date: '2026-10-14 01:15',
    from: 'Gudang Pusat Jogja (Hub Distribusi)',
    to: 'Cabang 3 - Kaliurang',
    targetBranchId: 'jogja-3',
    items: [
      { productName: 'Biji Kopi Arabika Gayo 1kg', qty: 25, productId: 'PRD-01' },
      { productName: 'Sirup Karamel Monin 750ml', qty: 10, productId: 'PRD-03' }
    ],
    driver: 'Ekspedisi Logistik Truk 03',
    status: 'IN_TRANSIT'
  },
  {
    id: 'SJ-2026-007',
    date: '2026-10-12 09:30',
    from: 'Gudang Pusat Jogja (Hub Distribusi)',
    to: 'Cabang 1 - Malioboro',
    targetBranchId: 'jogja-1',
    items: [
      { productName: 'Susu UHT Plain 1 Liter', qty: 40, productId: 'PRD-02' },
      { productName: 'Cakue Crispy Original (Pack 10)', qty: 20, productId: 'PRD-05' }
    ],
    driver: 'Kurir Internal Pak Joko',
    status: 'RECEIVED'
  }
]

export const DEMO_ASSETS = [
  {
    id: 'AST-01',
    name: 'Mesin Espresso La Marzocco 2 Group',
    category: 'Mesin & Peralatan',
    branch: 'Cabang 1 - Malioboro',
    purchaseDate: '2025-01-15',
    cost: 125000000,
    usefulLifeYears: 5,
    salvageValue: 20000000,
    currentValue: 97000000,
    monthlyDepreciation: 1750000,
    accumulatedDepreciation: 28000000,
    notes: 'Unit operasional bar kopi utama'
  },
  {
    id: 'AST-02',
    name: 'Deep Fryer Komersial 20 Liter (Penggoreng Cakue)',
    category: 'Mesin & Peralatan',
    branch: 'Cabang 2 - Gejayan',
    purchaseDate: '2025-06-10',
    cost: 18500000,
    usefulLifeYears: 4,
    salvageValue: 2500000,
    currentValue: 14500000,
    monthlyDepreciation: 333333,
    accumulatedDepreciation: 4000000,
    notes: 'Penggoreng otomatis suhu presisi'
  }
]

export const DEMO_STOCK_LEDGER = [
  {
    id: 'LED-001',
    timestamp: '2026-10-14 08:30',
    productId: 'PRD-01',
    productName: 'Biji Kopi Arabika Gayo 1kg',
    sku: 'CKU-KOP-01',
    locationName: 'Cabang 1 - Malioboro',
    branchId: 'jogja-1',
    type: 'IN',
    qty: 25,
    reason: 'Penerimaan Surat Jalan SJ-2026-007',
    actorRole: 'Manajer Cabang',
    balanceAfter: 32
  }
]

export const DEMO_ORDERS = [
  {
    id: 'ORD-20261014-001',
    date: '2026-10-14 02:40',
    branch: 'Cabang 1 - Malioboro',
    customer: 'Dimas Wicaksono',
    phone: '081234567890',
    items: [
      { name: 'Cakue Crispy Original (Pack 10)', price: 30000, qty: 2 },
      { name: 'Kopi Susu Gula Aren 250ml', price: 22000, qty: 2 }
    ],
    total: 115440,
    paymentMethod: 'QRIS',
    status: 'PAID'
  }
]

export function isDemoEmail(email) {
  const e = (email || '').toLowerCase().trim()
  return e === 'budi.santoso@cakue.id' || e === 'demo@cakue.id'
}

export function mapAccountGroupToDbType(group) {
  const g = (group || 'cash').toLowerCase()
  if (g === 'bank') return 'BANK'
  if (g === 'ewallet') return 'EWALLET'
  return 'CASH'
}
