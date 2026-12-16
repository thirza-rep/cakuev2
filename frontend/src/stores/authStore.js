import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { Capacitor } from '@capacitor/core'
import { api, apiFetch } from '../api/client.js'
import { useFinanceStore } from './financeStore'
import { useStockStore } from './stockStore'
import { usePosStore } from './posStore'
import { useSettingsStore } from './settingsStore'
import { useSyncStore } from './syncStore'
import { useAutoCaptureStore } from './autoCaptureStore'

// 1. DEFINISI ROLE & MATRIX HAK AKSES (RBAC) ENTERPRISE
export const ROLES = {
  SUPERADMIN: {
    id: 'superadmin',
    title: 'Super Admin (Root Platform)',
    badge: 'Super Admin (Root)',
    color: 'bg-indigo-100 text-indigo-900 border-indigo-300 font-extrabold',
    allowedModules: ['dashboard', 'analytics', 'pos', 'inventory', 'assets', 'journal', 'auto-recap', 'db-inspector', 'branches', 'owners', 'settings', 'profile'],
    defaultModule: 'dashboard',
    canSwitchBranch: true,
    canExportReports: true,
    canViewFinancialAudit: true,
    canManageStock: true,
    canAddProduct: true,
    canEditProductPrice: true,
    canSyncStockToFinance: true,
    canDeleteProduct: true,
    canManageStaff: true,
    canManageBranches: true,
    canDeleteBranch: true,
    canEditAppBranding: true,
    canEditFinancialSettings: true,
    canManageAssets: true,
    canDeleteAsset: true,
    canRunDepreciation: true,
    canManageOwners: true,
    canSuperviseTenant: true,
    description: 'Otoritas tertinggi platform: kelola akun owner mitra/tenant, audit data tanpa tumpang tindih, operasional cabang dan POS mandiri'
  },
  OWNER: {
    id: 'owner',
    title: 'Owner & Direktur Bisnis',
    badge: 'Owner (Tenant)',
    color: 'bg-purple-100 text-purple-800 border-purple-200',
    allowedModules: ['dashboard', 'analytics', 'pos', 'inventory', 'assets', 'journal', 'auto-recap', 'db-inspector', 'branches', 'settings', 'profile'],
    defaultModule: 'dashboard',
    canSwitchBranch: true,
    canExportReports: true,
    canViewFinancialAudit: true,
    canManageStock: true,
    canAddProduct: true,
    canEditProductPrice: true,
    canSyncStockToFinance: true,
    canDeleteProduct: true,
    canManageStaff: true,
    canManageBranches: true,
    canDeleteBranch: true,
    canEditAppBranding: true,
    canEditFinancialSettings: true,
    canManageAssets: true,
    canDeleteAsset: true,
    canRunDepreciation: true,
    canManageOwners: false,
    canSuperviseTenant: false,
    description: 'Akses penuh operasional pada cabang milik sendiri, kasir POS & pembukuan'
  },
  MANAGER: {
    id: 'manager',
    title: 'Manajer Cabang',
    badge: 'Manajer Cabang',
    color: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    allowedModules: ['dashboard', 'analytics', 'pos', 'inventory', 'journal', 'auto-recap', 'db-inspector', 'branches', 'settings', 'profile'],
    defaultModule: 'dashboard',
    canSwitchBranch: true,
    canExportReports: true,
    canViewFinancialAudit: true,
    canManageStock: true,
    canAddProduct: true,
    canEditProductPrice: false,
    canSyncStockToFinance: true,
    canDeleteProduct: false,
    canManageStaff: true,
    canManageBranches: true,
    canDeleteBranch: false,
    canEditAppBranding: false,
    canEditFinancialSettings: false,
    canManageAssets: false,
    canDeleteAsset: false,
    canRunDepreciation: false,
    description: 'Akses operasional, kasir POS, buka/tutup toko cabang, staf cabang, dan pengaturan cabang toko'
  },
  CASHIER: {
    id: 'cashier',
    title: 'Kasir POS Toko',
    badge: 'Kasir Toko',
    color: 'bg-blue-100 text-blue-800 border-blue-200',
    allowedModules: ['pos', 'profile'],
    defaultModule: 'pos',
    canSwitchBranch: false,
    canExportReports: false,
    canViewFinancialAudit: false,
    canManageStock: false,
    canAddProduct: false,
    canEditProductPrice: false,
    canSyncStockToFinance: false,
    canDeleteProduct: false,
    canManageStaff: false,
    canManageBranches: false,
    canDeleteBranch: false,
    canEditAppBranding: false,
    canEditFinancialSettings: false,
    canManageAssets: false,
    canDeleteAsset: false,
    canRunDepreciation: false,
    assignedBranch: 'Cabang 1 - Malioboro',
    description: 'Akses terbatas khusus modul Kasir POS dan profil akun pada cabang penugasan'
  },
  WAREHOUSE: {
    id: 'warehouse',
    title: 'Staff Gudang & Logistik',
    badge: 'Staff Gudang',
    color: 'bg-amber-100 text-amber-800 border-amber-200',
    allowedModules: ['inventory', 'profile'],
    defaultModule: 'inventory',
    canSwitchBranch: false,
    canExportReports: false,
    canViewFinancialAudit: false,
    canManageStock: true,
    canAddProduct: false,
    canEditProductPrice: false,
    canSyncStockToFinance: false,
    canDeleteProduct: false,
    canManageStaff: false,
    canManageBranches: false,
    canDeleteBranch: false,
    canEditAppBranding: false,
    canEditFinancialSettings: false,
    canManageAssets: false,
    canDeleteAsset: false,
    canRunDepreciation: false,
    assignedBranch: 'Gudang Pusat Jogja (Hub Distribusi)',
    description: 'Akses terbatas khusus modul Inventaris Stok, Surat Jalan dan profil akun'
  }
}

export const useAuthStore = defineStore('auth', () => {
  // 1. Membaca Data Pengguna Aktif dari Sesi LocalStorage terlebih dahulu
  const savedUserJson = localStorage.getItem('cakue_current_user')
  let parsedUser = null
  if (savedUserJson) {
    try {
      parsedUser = JSON.parse(savedUserJson)
    } catch (e) {}
  }

  const currentUser = ref(parsedUser)
  const pendingGoogleData = ref(null)

  // Status Verifikasi Profil & WhatsApp OTP (OTP dinonaktifkan sepenuhnya, selalu true)
  const isPhoneVerified = computed(() => true)
  const isProfileComplete = computed(() => true)

  // 2. Session Persistence via LocalStorage (Hanya aktif jika sesi tersimpan riil dan parsedUser ada)
  const savedAuth = localStorage.getItem('cakue_is_authenticated')
  const isAuthenticated = ref(savedAuth === 'true' && Boolean(parsedUser))
  const showOnboarding = ref(false)

  // 3. Jenis akun terpisah mutlak (Opsi B): 'personal' atau 'business'
  const savedAccountType = localStorage.getItem('cakue_account_type')
  const accountType = ref(savedAccountType || parsedUser?.account_type || 'business')

  // 4. Peran Bisnis Aktif (RBAC)
  const savedRole = localStorage.getItem('cakue_business_role')
  const defaultInitialRole = parsedUser?.role || (parsedUser?.email === 'admin@cakue.id' ? 'superadmin' : 'owner')
  const activeBusinessRole = ref(savedRole || defaultInitialRole)

  const appMode = computed({
    get: () => accountType.value,
    set: (val) => { 
      accountType.value = val 
      localStorage.setItem('cakue_account_type', val)
    }
  })

  function isDemoOrAdminEmail(email) {
    const lower = String(email || '').toLowerCase().trim()
    return lower === 'budi.santoso@cakue.id' || lower === 'demo@cakue.id' || lower === 'admin@cakue.id'
  }

  function formatJoinedDate(u) {
    const ts = u?.created_at || u?.joinedDate
    if (ts) {
      const d = new Date(ts)
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
      }
    }
    return new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  }

  // Helper ID akun personal / rekening nasabah unik (Cegah kebocoran dummy rekening)
  function formatAccountNumber(u) {
    if (u?.phone && String(u.phone).trim().length > 4) {
      return String(u.phone).trim()
    }
    if (u?.id) {
      const cleanId = String(u.id).replace(/^usr(-g)?-/, '').toUpperCase().slice(0, 8)
      return `CKP-${cleanId}`
    }
    return 'CKP-PRIBADI'
  }

  // Data Pengguna Sesuai Jenis Akun
  const personalUser = ref({
    name: parsedUser?.account_type === 'personal' ? parsedUser.name : 'Pengguna Personal',
    email: parsedUser?.account_type === 'personal' ? parsedUser.email : '',
    accountNumber: formatAccountNumber(parsedUser),
    role: 'Akun Pribadi',
    joinedDate: formatJoinedDate(parsedUser)
  })

  let initialBranch = localStorage.getItem('cakue_current_branch') || parsedUser?.branch_name || ''
  if (!isDemoOrAdminEmail(parsedUser?.email) && (initialBranch.includes('Jakarta') || initialBranch.includes('Bandung') || initialBranch.includes('Surabaya') || initialBranch.includes('Central Hub'))) {
    initialBranch = parsedUser?.branch_name || 'Outlet Utama'
    localStorage.setItem('cakue_current_branch', initialBranch)
  } else if (!initialBranch) {
    initialBranch = isDemoOrAdminEmail(parsedUser?.email) ? 'Cabang 1 - Malioboro' : 'Outlet Utama'
  }

  const businessUser = ref({
    name: parsedUser?.name || 'Pengguna Bisnis',
    email: parsedUser?.email || '',
    companyName: parsedUser?.company_name || parsedUser?.companyName || (isDemoOrAdminEmail(parsedUser?.email) ? 'PT CAKUE Nusantara Berkah (Jogja)' : 'Usaha Saya'),
    role: ROLES[(parsedUser?.role || activeBusinessRole.value).toUpperCase()]?.title || 'Owner & Direktur',
    currentBranch: initialBranch
  })

  const user = computed(() => {
    return accountType.value === 'personal' ? personalUser.value : businessUser.value
  })

  // Master 6 Cabang Wilayah Jogja + Gudang Pusat Jogja
  const defaultBranches = [
    {
      id: 'jogja-wh',
      code: 'WH-JOG',
      name: 'Gudang Pusat Jogja (Hub Distribusi)',
      type: 'warehouse',
      city: 'Sleman, DIY',
      address: 'Kawasan Pergudangan Maguwoharjo, Sleman, D.I. Yogyakarta',
      phone: '0811-2233-4455',
      status: 'open',
      managerName: 'Hendra Wijaya',
      operatingHours: '24 Jam Operasional',
      createdAt: '2026-10-21'
    },
    {
      id: 'jogja-1',
      code: 'JOG-01',
      name: 'Cabang 1 - Malioboro',
      type: 'branch',
      city: 'Kota Yogyakarta',
      address: 'Jl. Malioboro No. 12, Danurejan, Kota Yogyakarta',
      phone: '0812-9988-7711',
      status: 'open',
      managerName: 'Ahmad Fauzi',
      operatingHours: '08:00 - 23:00 WIB',
      createdAt: '2026-10-21'
    },
    {
      id: 'jogja-2',
      code: 'JOG-02',
      name: 'Cabang 2 - Gejayan',
      type: 'branch',
      city: 'Sleman, DIY',
      address: 'Jl. Affandi (Gejayan) No. 45, Caturtunggal, Sleman',
      phone: '0813-7766-5544',
      status: 'open',
      managerName: 'Siti Rahmawati',
      operatingHours: '08:00 - 22:30 WIB',
      createdAt: '2026-10-21'
    },
    {
      id: 'jogja-3',
      code: 'JOG-03',
      name: 'Cabang 3 - Kaliurang',
      type: 'branch',
      city: 'Sleman, DIY',
      address: 'Jl. Kaliurang KM 5.2 No. 8, Sinduadi, Mlati, Sleman',
      phone: '0815-4433-2211',
      status: 'open',
      managerName: 'Rian Santoso',
      operatingHours: '07:30 - 23:00 WIB',
      createdAt: '2026-10-21'
    },
    {
      id: 'jogja-4',
      code: 'JOG-04',
      name: 'Cabang 4 - Seturan',
      type: 'branch',
      city: 'Sleman, DIY',
      address: 'Jl. Seturan Raya No. 23, Kledokan, Caturtunggal, Sleman',
      phone: '0816-1234-5678',
      status: 'open',
      managerName: 'Dimas Kurniawan',
      operatingHours: '09:00 - 24:00 WIB',
      createdAt: '2026-10-21'
    },
    {
      id: 'jogja-5',
      code: 'JOG-05',
      name: 'Cabang 5 - Kotagede',
      type: 'branch',
      city: 'Kota Yogyakarta',
      address: 'Jl. Mondorakan No. 17, Kotagede, Kota Yogyakarta',
      phone: '0817-9876-5432',
      status: 'open',
      managerName: 'Tri Haryanto',
      operatingHours: '08:00 - 21:30 WIB',
      createdAt: '2026-10-21'
    },
    {
      id: 'jogja-6',
      code: 'JOG-06',
      name: 'Cabang 6 - Bantul',
      type: 'branch',
      city: 'Bantul, DIY',
      address: 'Jl. Jend. Sudirman No. 88, Nyeparan, Bantul',
      phone: '0818-5544-3322',
      status: 'open',
      managerName: 'Bambang Sutrisno',
      operatingHours: '08:00 - 22:00 WIB',
      createdAt: '2026-10-21'
    }
  ]

  const isDemoSession = isDemoOrAdminEmail(parsedUser?.email)
  const savedBranches = localStorage.getItem('cakue_branches')
  let initialBranches = isDemoSession ? defaultBranches : []
  if (savedBranches) {
    try {
      const parsed = JSON.parse(savedBranches)
      if (Array.isArray(parsed) && parsed.length > 0) {
        if (isDemoSession) {
          const cleanJogja = parsed
            .filter(b => !['br-1', 'br-2', 'br-3', 'wh-1'].includes(b.id) && !b.name?.includes('Jakarta') && !b.name?.includes('Bandung') && !b.name?.includes('Surabaya') && !b.name?.includes('Central Hub'))
            .map(b => {
              const def = defaultBranches.find(d => d.id === b.id)
              return {
                status: 'open',
                code: b.code || (def ? def.code : 'JOG-01'),
                city: b.city || (def ? def.city : 'D.I. Yogyakarta'),
                address: b.address || (def ? def.address : 'Alamat Cabang'),
                phone: b.phone || (def ? def.phone : '0812-0000-0000'),
                managerName: b.managerName || (def ? def.managerName : 'Manajer Cabang'),
                operatingHours: b.operatingHours || (def ? def.operatingHours : '08:00 - 22:00 WIB'),
                createdAt: b.createdAt || (def ? def.createdAt : '2026-10-21'),
                ...b
              }
            })
          initialBranches = cleanJogja.length >= 6 ? cleanJogja : defaultBranches
        } else {
          // Jangan bocorkan daftar cabang demo Jogja ke tenant non-demo
          initialBranches = parsed.filter(b => !String(b.id || '').startsWith('jogja-'))
        }
      }
    } catch (e) {
      initialBranches = isDemoSession ? defaultBranches : []
    }
  }
  localStorage.setItem('cakue_branches', JSON.stringify(initialBranches))

  const branches = ref(initialBranches)
  loadBranchesFromServer()
  watch(branches, (val) => localStorage.setItem('cakue_branches', JSON.stringify(val)), { deep: true })

  // RBAC Helpers & Getters
  const isPersonalUser = computed(() => {
    return accountType.value === 'personal' || currentUser.value?.account_type === 'personal'
  })

  const currentRoleConfig = computed(() => {
    if (isPersonalUser.value) {
      return {
        id: 'personal',
        title: 'Akun Pribadi',
        badge: 'Personal',
        color: 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold',
        allowedModules: ['overview', 'quick-record', 'analytics', 'mutations', 'excel-report', 'pockets', 'debts', 'auto-recap', 'db-inspector', 'profile', 'settings'],
        defaultModule: 'overview',
        canSwitchBranch: false,
        canExportReports: false,
        canViewFinancialAudit: false,
        canManageStock: false,
        canAddProduct: false,
        canEditProductPrice: false,
        canSyncStockToFinance: false,
        canDeleteProduct: false,
        canManageStaff: false,
        canManageBranches: false,
        canDeleteBranch: false,
        canEditAppBranding: false,
        canEditFinancialSettings: false,
        canManageAssets: false,
        canDeleteAsset: false,
        canRunDepreciation: false,
        canManageOwners: false,
        canSuperviseTenant: false,
        description: 'Pengguna catatan keuangan dompet pribadi'
      }
    }
    const roleKey = (activeBusinessRole.value || '').toUpperCase()
    return ROLES[roleKey] || ROLES.CASHIER
  })

  const isSuperAdmin = computed(() => {
    if (isPersonalUser.value) return false
    return activeBusinessRole.value === 'superadmin' || 
           businessUser.value?.email === 'admin@cakue.id' ||
           currentUser.value?.email === 'admin@cakue.id' ||
           currentUser.value?.role === 'superadmin'
  })
  const isOwner = computed(() => {
    if (isPersonalUser.value) return false
    return activeBusinessRole.value === 'owner' || currentUser.value?.role === 'owner' || isSuperAdmin.value
  })
  const isManager = computed(() => !isPersonalUser.value && (activeBusinessRole.value === 'manager' || currentUser.value?.role === 'manager'))
  const isCashier = computed(() => !isPersonalUser.value && (activeBusinessRole.value === 'cashier' || currentUser.value?.role === 'cashier'))
  const isWarehouse = computed(() => !isPersonalUser.value && (activeBusinessRole.value === 'warehouse' || currentUser.value?.role === 'warehouse'))

  const canExportReports = computed(() => Boolean(currentRoleConfig.value.canExportReports))
  const canViewFinancialAudit = computed(() => Boolean(currentRoleConfig.value.canViewFinancialAudit))

  const canManageStock = computed(() => Boolean(currentRoleConfig.value.canManageStock))
  const canAddProduct = computed(() => Boolean(currentRoleConfig.value.canAddProduct))
  const canEditProductPrice = computed(() => Boolean(currentRoleConfig.value.canEditProductPrice))
  const canSyncStockToFinance = computed(() => Boolean(currentRoleConfig.value.canSyncStockToFinance))
  const canDeleteProduct = computed(() => Boolean(currentRoleConfig.value.canDeleteProduct))
  const canManageStaff = computed(() => Boolean(currentRoleConfig.value.canManageStaff))
  const canManageBranches = computed(() => Boolean(currentRoleConfig.value.canManageBranches))
  const canDeleteBranch = computed(() => Boolean(currentRoleConfig.value.canDeleteBranch))
  const canEditAppBranding = computed(() => Boolean(currentRoleConfig.value.canEditAppBranding))
  const canEditFinancialSettings = computed(() => Boolean(currentRoleConfig.value.canEditFinancialSettings))
  const canManageAssets = computed(() => Boolean(currentRoleConfig.value.canManageAssets))
  const canDeleteAsset = computed(() => Boolean(currentRoleConfig.value.canDeleteAsset))
  const canRunDepreciation = computed(() => Boolean(currentRoleConfig.value.canRunDepreciation))
  const canManageOwners = computed(() => isSuperAdmin.value || Boolean(currentRoleConfig.value?.canManageOwners))
  const canSuperviseTenant = computed(() => isSuperAdmin.value || Boolean(currentRoleConfig.value?.canSuperviseTenant))

  function canAccess(moduleId) {
    if (moduleId === 'profile') return true
    if (moduleId === 'owners') return canManageOwners.value
    return currentRoleConfig.value.allowedModules.includes(moduleId)
  }

  // --- MANAJEMEN OWNER & TENANT PLATFORM (Khusus Super Admin) ---
  const defaultOwners = [
    {
      id: 'own-budi-01',
      name: 'Budi Santoso',
      email: 'budi.santoso@cakue.id',
      companyName: 'CV Cakue Nusantara (Mitra)',
      phone: '0812-3456-7890',
      branchAssigned: 'Cabang 1 - Malioboro',
      totalBranches: 1,
      status: 'active', // 'active' | 'suspended'
      joinedDate: '2026-09-15',
      storagePrefix: 'cakue_demo',
      type: 'Mitra Usaha / Tenant',
      notes: 'Kemitraan Usaha Cabang Malioboro'
    }
  ]

  const savedOwners = localStorage.getItem('cakue_owners_list')
  let initialOwners = defaultOwners
  if (savedOwners) {
    try {
      const parsed = JSON.parse(savedOwners)
      if (Array.isArray(parsed) && parsed.length > 0) {
        initialOwners = parsed
      }
    } catch (e) {}
  }
  const ownersList = ref(initialOwners)
  watch(ownersList, (val) => localStorage.setItem('cakue_owners_list', JSON.stringify(val)), { deep: true })

  // State Supervisi / Audit Sesi Mitra oleh Super Admin
  const isSupervising = ref(false)
  const supervisingOwner = ref(null)

  function addOwner({ name, email, companyName, phone, branchAssigned = 'Cabang 1 - Malioboro', notes = '' }) {
    if (!name || !email) return { success: false, message: 'Nama dan email owner wajib diisi!' }
    
    if (ownersList.value.some(o => o.email.toLowerCase() === email.trim().toLowerCase())) {
      return { success: false, message: 'Email owner sudah terdaftar!' }
    }

    const newOwner = {
      id: `own-${Date.now().toString(36)}`,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      companyName: companyName?.trim() || `Mitra ${name.trim()}`,
      phone: phone?.trim() || '0812-0000-0000',
      branchAssigned: branchAssigned || 'Cabang 1 - Malioboro',
      totalBranches: 1,
      status: 'active',
      joinedDate: new Date().toISOString().split('T')[0],
      storagePrefix: `cakue_tenant_${email.trim().toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      type: 'Mitra Usaha / Tenant',
      notes: notes?.trim() || 'Owner Cabang Mitra'
    }
    ownersList.value.push(newOwner)
    return { success: true, owner: newOwner, message: 'Akun owner mitra berhasil didaftarkan' }
  }

  function toggleOwnerStatus(ownerId) {
    const owner = ownersList.value.find(o => o.id === ownerId)
    if (owner) {
      owner.status = owner.status === 'active' ? 'suspended' : 'active'
      return owner.status
    }
    return null
  }

  function startSupervision(owner) {
    if (!isSuperAdmin.value) return { success: false, message: 'Hanya Super Admin yang berhak melakukan supervisi tenant!' }
    isSupervising.value = true
    supervisingOwner.value = owner
    syncAllStores({ email: owner.email, name: owner.name })
    return { success: true, message: `Masuk ke Mode Supervisi: ${owner.name}` }
  }

  function exitSupervision() {
    isSupervising.value = false
    supervisingOwner.value = null
    syncAllStores(businessUser.value)
    return { success: true, message: 'Keluar dari Mode Supervisi. Kembali ke sesi Master Administrator.' }
  }

  // Aksi CRUD Cabang (Buka Cabang Baru, Tutup Toko, Hapus Cabang)
  function addBranch({ name, code, type = 'branch', city = '', address = '', phone = '', managerName = '', operatingHours = '08:00 - 22:00 WIB' }) {
    const newId = `br-${Date.now().toString(36)}`
    const newBranch = {
      id: newId,
      code: code ? code.trim().toUpperCase() : `CBG-${branches.value.length + 1}`,
      name: name.trim(),
      type: type || 'branch',
      city: city.trim() || 'Kota Baru',
      address: address.trim() || 'Alamat Toko Cabang',
      phone: phone.trim() || '0812-0000-0000',
      status: 'open', // 'open' | 'closed'
      managerName: managerName.trim() || 'Manajer Baru',
      operatingHours: operatingHours.trim() || '08:00 - 22:00 WIB',
      createdAt: new Date().toISOString().split('T')[0]
    }
    branches.value.push(newBranch)
    useSyncStore().enqueueAndSend(currentUser.value?.email, 'POST', '/api/branches', newBranch)
    return newBranch
  }

  function toggleBranchStatus(branchId) {
    const b = branches.value.find(item => item.id === branchId)
    if (b) {
      b.status = b.status === 'open' ? 'closed' : 'open'
      useSyncStore().enqueueAndSend(currentUser.value?.email, 'PUT', `/api/branches/${encodeURIComponent(branchId)}`, { status: b.status })
      return b.status
    }
    return null
  }

  function updateBranch(branchId, updatedFields) {
    const idx = branches.value.findIndex(item => item.id === branchId)
    if (idx !== -1) {
      branches.value[idx] = { ...branches.value[idx], ...updatedFields }
      useSyncStore().enqueueAndSend(currentUser.value?.email, 'PUT', `/api/branches/${encodeURIComponent(branchId)}`, branches.value[idx])
      return true
    }
    return false
  }

  function deleteBranch(branchId) {
    // Larang menghapus Gudang Pusat
    if (branchId === 'wh-1' || branchId === 'jogja-wh') {
      return { success: false, message: 'Gudang Pusat tidak dapat dihapus!' }
    }
    const idx = branches.value.findIndex(item => item.id === branchId)
    if (idx !== -1) {
      const removed = branches.value.splice(idx, 1)[0]
      useSyncStore().enqueueAndSend(currentUser.value?.email, 'DELETE', `/api/branches/${encodeURIComponent(branchId)}`)
      // Jika cabang yang dihapus adalah cabang aktif saat ini, kembalikan ke cabang pertama
      if (businessUser.value.currentBranch === removed.name) {
        const nextBranchName = branches.value[0]?.name || 'Outlet Utama'
        businessUser.value.currentBranch = nextBranchName
        localStorage.setItem('cakue_current_branch', nextBranchName)
      }
      return { success: true, removed }
    }
    return { success: false, message: 'Cabang tidak ditemukan' }
  }

  // Ganti Peran Bisnis (Live Role Switcher untuk simulasi dev)
  function setBusinessRole(roleKey) {
    const normalized = (roleKey || '').toLowerCase()
    if (['superadmin', 'owner', 'manager', 'cashier', 'warehouse'].includes(normalized)) {
      activeBusinessRole.value = normalized
      localStorage.setItem('cakue_business_role', normalized)

      const roleDef = ROLES[normalized.toUpperCase()] || ROLES.SUPERADMIN
      businessUser.value.role = roleDef.title
      
      // Jika peran terkunci pada cabang tertentu, sesuaikan cabang aktif
      if (!roleDef.canSwitchBranch && roleDef.assignedBranch) {
        businessUser.value.currentBranch = roleDef.assignedBranch
        localStorage.setItem('cakue_current_branch', roleDef.assignedBranch)
      }
    }
  }

  function setBranch(branchName) {
    if (currentRoleConfig.value.canSwitchBranch) {
      businessUser.value.currentBranch = branchName
      localStorage.setItem('cakue_current_branch', branchName)
    }
  }

  function setAppMode(type) {
    if (type === 'business' && currentUser.value?.account_type === 'personal') {
      return { allowed: false, message: 'Akun Anda adalah Akun Pribadi. Gunakan formulir Daftarkan Usaha untuk upgrade resmi.' }
    }
    if (type === 'personal' && currentUser.value?.account_type === 'business' && !isSuperAdmin.value && !isDemoOrAdminEmail(currentUser.value?.email)) {
      return { allowed: false, message: 'Akun Usaha tetap beroperasi pada Portal Usaha (ERP) agar pembukuan tidak tercampur.' }
    }
    accountType.value = type
    localStorage.setItem('cakue_account_type', type)
    return { allowed: true }
  }

  async function loadBranchesFromServer() {
    try {
      const res = await api.get('/api/branches')
      if (res.success && Array.isArray(res.data)) {
        const filtered = (res.data.length > 0 && isDemoOrAdminEmail(currentUser.value?.email))
          ? res.data
          : res.data.filter(b => b.owner_email || b.id === currentUser.value?.branch_id)
        branches.value = filtered.map(b => ({
          id: b.id,
          code: b.code || b.id.toUpperCase(),
          name: b.name,
          type: b.type,
          city: b.city || (b.address ? b.address.split(',').pop().trim() : 'Indonesia'),
          address: b.address,
          phone: b.phone || '0812-0000-0000',
          status: b.status || 'open',
          managerName: b.manager_name || 'Kepala Cabang',
          operatingHours: b.operating_hours || '08:00 - 22:00 WIB',
          createdAt: b.created_at ? new Date(b.created_at).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]
        }))
        localStorage.setItem('cakue_branches', JSON.stringify(branches.value))
        if (branches.value.length > 0 && !branches.value.some(x => x.name === businessUser.value.currentBranch)) {
          businessUser.value.currentBranch = branches.value[0].name
          localStorage.setItem('cakue_current_branch', branches.value[0].name)
        }
      }
    } catch (e) {
      console.warn('Gagal memuat cabang dari server:', e)
    }
  }

  async function login(email, password) {
    if (!email) {
      return { success: false, message: 'Alamat email wajib diisi!' }
    }

    try {
      // 1. Coba koneksi ke backend API riil
      const res = await api.post('/api/auth/login', { email: email.trim(), password })
      if (res.success && res.user) {
        const u = res.user
        if (res.token) {
          localStorage.setItem('cakue_auth_token', res.token)
        }
        currentUser.value = u
        isAuthenticated.value = true
        accountType.value = u.account_type || 'business'
        localStorage.setItem('cakue_is_authenticated', 'true')
        localStorage.setItem('cakue_account_type', accountType.value)
        localStorage.setItem('cakue_current_user', JSON.stringify(u))

        if (u.account_type === 'personal') {
          personalUser.value = {
            id: u.id,
            name: u.name,
            email: u.email,
            accountNumber: formatAccountNumber(u),
            role: 'Akun Pribadi',
            joinedDate: formatJoinedDate(u)
          }
        } else {
          businessUser.value = {
            id: u.id,
            name: u.name,
            email: u.email,
            companyName: u.company_name || u.companyName || (isDemoOrAdminEmail(u.email) ? 'PT CAKUE Nusantara Berkah (Jogja)' : `Usaha ${u.name}`),
            role: ROLES[(u.role || 'owner').toUpperCase()]?.title || u.role,
            currentBranch: u.branch_name || 'Outlet Utama'
          }
          setBusinessRole(u.role || 'owner')
        }

        // Muat cabang terbaru jika terhubung
        loadBranchesFromServer()
        syncAllStores(u)
        return { success: true, message: res.message || 'Login berhasil', user: u }
      }

      // Jika server mengembalikan error (kata sandi salah / belum terdaftar)
      if (res.status === 401 || res.status === 404) {
        return { success: false, message: res.message }
      }
    } catch (err) {
      console.warn('Backend server offline, beralih ke simulasi lokal:', err)
    }

    // 2. Fallback cerdas jika server offline / standby
    const lower = (email || '').toLowerCase().trim()
    if (lower === 'admin@cakue.id' || lower.includes('admin') || lower.includes('master')) {
      const u = {
        id: 'usr-master-admin',
        name: 'Master Administrator',
        email: 'admin@cakue.id',
        account_type: 'business',
        role: 'superadmin',
        branch_name: 'Cabang 1 - Malioboro'
      }
      isAuthenticated.value = true
      accountType.value = 'business'
      businessUser.value = { ...businessUser.value, ...u }
      setBusinessRole('superadmin')
      localStorage.setItem('cakue_current_user', JSON.stringify(u))
      localStorage.setItem('cakue_is_authenticated', 'true')
      syncAllStores(u)
      return { success: true, message: 'Masuk sebagai Master Administrator (Super Admin)', user: u }
    }

    if (lower === 'budi.santoso@cakue.id' || lower === 'owner@cakuenusantara.com') {
      const u = {
        id: 'usr-budi',
        name: 'Budi Santoso',
        email: 'budi.santoso@cakue.id',
        account_type: 'business',
        role: 'owner',
        branch_name: 'Cabang 1 - Malioboro'
      }
      isAuthenticated.value = true
      accountType.value = 'business'
      businessUser.value = { ...businessUser.value, ...u }
      setBusinessRole('owner')
      localStorage.setItem('cakue_current_user', JSON.stringify(u))
      localStorage.setItem('cakue_is_authenticated', 'true')
      syncAllStores(u)
      return { success: true, message: 'Masuk sebagai Budi Santoso (Mitra Usaha)', user: u }
    }

    return { 
      success: false, 
      message: 'Gagal terhubung ke database server atau akun tidak ditemukan. Pastikan email & password benar.' 
    }
  }

  async function loginWithGoogle(rawCredential = null, options = {}) {
    const { accountTypeTarget = 'business', roleTarget = 'owner', branchIdTarget = 'jogja-1' } = options

    // Jika sudah ada credential token dari Google Identity Services callback
    if (rawCredential) {
      try {
        const res = await api.post('/api/auth/google', {
          credential: rawCredential,
          account_type: accountTypeTarget,
          role: roleTarget,
          branch_id: branchIdTarget
        })

        if (res.success && res.is_new) {
          pendingGoogleData.value = {
            ...res.google_data,
            account_type: accountTypeTarget,
            role: roleTarget,
            branch_id: branchIdTarget
          }
          return {
            success: true,
            is_new: true,
            google_data: pendingGoogleData.value,
            message: res.message || 'Google terhubung! Silakan tentukan username dan kata sandi Anda.'
          }
        }

        if (res.success && res.user) {
          const u = res.user
          currentUser.value = u
          isAuthenticated.value = true
          accountType.value = u.account_type || accountTypeTarget
          
          if (accountType.value === 'business') {
            const roleKey = u.role || (u.email === 'admin@cakue.id' ? 'superadmin' : (roleTarget || 'owner'))
            setBusinessRole(roleKey)
            businessUser.value = {
              id: u.id,
              name: u.name,
              email: u.email,
              username: u.username,
              companyName: u.company_name || u.companyName || (isDemoOrAdminEmail(u.email) ? 'PT CAKUE Nusantara Berkah (Jogja)' : `Usaha ${u.name}`),
              role: ROLES[roleKey.toUpperCase()]?.title || 'Owner & Direktur Bisnis',
              currentBranch: u.branch_name || 'Outlet Utama'
            }
          } else {
            personalUser.value = {
              id: u.id,
              name: u.name,
              email: u.email,
              username: u.username,
              accountNumber: formatAccountNumber(u),
              role: 'Akun Pribadi',
              joinedDate: formatJoinedDate(u)
            }
          }

          if (res.token) {
            localStorage.setItem('cakue_auth_token', res.token)
          }
          localStorage.setItem('cakue_current_user', JSON.stringify(u))
          localStorage.setItem('cakue_is_authenticated', 'true')
          localStorage.setItem('cakue_account_type', accountType.value)
          localStorage.setItem('cakue_user_name', u.name)
          localStorage.setItem('cakue_user_email', u.email)
          if (u.branch_name) {
            localStorage.setItem('cakue_current_branch', u.branch_name)
          }

          syncAllStores(u)
          return { success: true, is_new: false, user: u, message: res.message || 'Berhasil masuk dengan akun Google' }
        } else {
          return { success: false, message: res.message || 'Autentikasi Google gagal di server.' }
        }
      } catch (err) {
        return { success: false, message: `Gagal verifikasi Google: ${err.message}` }
      }
    }

    // Jika dipanggil dari tombol tanpa token: inisialisasi GSI dan panggil prompt
    const settingsStore = useSettingsStore()
    const clientId = settingsStore.googleClientId || '889806958266-7vki80et2obrnsp8ke79c24fd32ur99m.apps.googleusercontent.com'

    return new Promise((resolve) => {
      const handleGsiCallback = async (response) => {
        if (response && response.credential) {
          const result = await loginWithGoogle(response.credential, options)
          resolve(result)
        } else {
          resolve({ success: false, message: 'Google tidak mengembalikan credential login.' })
        }
      }

      if (typeof window === 'undefined') {
        resolve({ success: false, message: 'Environment browser tidak terdeteksi.' })
        return
      }

      const launchGsi = () => {
        // PRIORITAS 1: Google OAuth2 Token Client Popup Resmi
        // Langsung membuka popup akun Google resmi tanpa terblokir FedCM atau passive One-Tap suppression
        if (window.google?.accounts?.oauth2?.initTokenClient) {
          try {
            const tokenClient = window.google.accounts.oauth2.initTokenClient({
              client_id: clientId,
              scope: 'openid email profile',
              callback: async (tokenResponse) => {
                if (tokenResponse && tokenResponse.access_token) {
                  const result = await loginWithGoogle(tokenResponse.access_token, options)
                  resolve(result)
                } else if (tokenResponse?.error) {
                  resolve({ success: false, message: `Otorisasi Google gagal: ${tokenResponse.error}` })
                } else {
                  resolve({ success: false, message: 'Google tidak mengembalikan token otorisasi.' })
                }
              },
              error_callback: (err) => {
                console.warn('[GSI OAuth2 Error]', err)
                resolve({ 
                  success: false, 
                  message: `Login Google dibatalkan atau ditutup: ${err.message || err.type || 'Akses ditutup'}` 
                })
              }
            })

            tokenClient.requestAccessToken({ prompt: 'select_account' })
            return
          } catch (e) {
            console.warn('[GSI] initTokenClient gagal, fallback ke id.prompt:', e)
          }
        }

        // PRIORITAS 2 (Fallback): Google One Tap prompt
        if (window.google?.accounts?.id) {
          try {
            window.google.accounts.id.initialize({
              client_id: clientId,
              callback: handleGsiCallback,
              auto_select: false,
              cancel_on_tap_outside: true
            })

            window.google.accounts.id.prompt((notification) => {
              if (notification.isNotDisplayed()) {
                const reason = notification.getNotDisplayedReason()
                console.warn('[GSI] Prompt not displayed:', reason)

                const isNative = Capacitor.isNativePlatform()
                const currentOrigin = isNative ? 'https://cakue.codevits.site' : (window.location.origin || 'https://cakue.codevits.site')

                if (isNative || reason === 'browser_not_supported') {
                  resolve({
                    success: false,
                    isNativeWebView: true,
                    origin: currentOrigin,
                    message: 'Google Sign-In One-Tap dibatasi di WebView Android oleh Google. Silakan masuk menggunakan Email & Kata Sandi, atau buka cakue.codevits.site di browser Chrome.'
                  })
                  return
                }

                resolve({ 
                  success: false, 
                  needsOriginWhitelist: true,
                  origin: currentOrigin,
                  message: `Origin ${currentOrigin} belum didaftarkan di Authorized JavaScript origins Google Cloud Console (Client ID: ${clientId}).` 
                })
              } else if (notification.isSkippedMoment()) {
                resolve({ success: false, message: 'Login Google dibatalkan oleh pengguna.' })
              }
            })
          } catch (e) {
            resolve({ success: false, message: `Inisialisasi Google Auth gagal: ${e.message}` })
          }
        } else {
          resolve({ success: false, message: 'Library Google Sign-In belum siap.' })
        }
      }

      if (window.google?.accounts?.id) {
        launchGsi()
      } else {
        const scriptId = 'google-gsi-client'
        let script = document.getElementById(scriptId)
        if (!script) {
          script = document.createElement('script')
          script.id = scriptId
          script.src = 'https://accounts.google.com/gsi/client'
          script.async = true
          script.defer = true
          script.onload = launchGsi
          script.onerror = () => resolve({ success: false, message: 'Gagal mengunduh script Google Sign-In.' })
          document.head.appendChild(script)
        } else {
          script.onload = launchGsi
        }
      }
    })
  }

  // 11. Register Akun Baru dari Google Sign-In (Dengan Pilihan Pribadi/Usaha, Username & Password)
  async function registerWithGoogle({ username, password, accountType: targetAccountType = null, companyName = null, branchName = null }) {
    if (!pendingGoogleData.value) {
      return { success: false, message: 'Data pendaftaran Google tidak ditemukan. Silakan ulangi autentikasi Google.' }
    }

    try {
      const chosenType = targetAccountType || pendingGoogleData.value.account_type || 'personal'
      const payload = {
        ...pendingGoogleData.value,
        username,
        password,
        account_type: chosenType,
        role: chosenType === 'personal' ? 'personal' : 'owner',
        company_name: chosenType === 'business' ? (companyName || pendingGoogleData.value.company_name || `Usaha ${pendingGoogleData.value.name || username}`) : null,
        branch_name: chosenType === 'business' ? branchName : null
      }

      const res = await api.post('/api/auth/register-google', payload)

      if (res.success && res.user) {
        const u = res.user
        currentUser.value = u
        isAuthenticated.value = true
        accountType.value = u.account_type || chosenType

        if (accountType.value === 'business') {
          const roleKey = u.role || 'owner'
          setBusinessRole(roleKey)
          businessUser.value = {
            id: u.id,
            name: u.name,
            email: u.email,
            username: u.username,
            companyName: u.company_name || payload.company_name || 'Usaha Saya',
            role: ROLES[roleKey.toUpperCase()]?.title || 'Owner & Direktur Bisnis',
            currentBranch: u.branch_name || 'Outlet Utama'
          }
        } else {
          personalUser.value = {
            id: u.id,
            name: u.name,
            email: u.email,
            username: u.username,
            accountNumber: formatAccountNumber(u),
            role: 'Akun Pribadi',
            joinedDate: formatJoinedDate(u)
          }
        }

        if (res.token) {
          localStorage.setItem('cakue_auth_token', res.token)
        }
        localStorage.setItem('cakue_current_user', JSON.stringify(u))
        localStorage.setItem('cakue_is_authenticated', 'true')
        localStorage.setItem('cakue_account_type', accountType.value)
        localStorage.setItem('cakue_user_name', u.name)
        localStorage.setItem('cakue_user_email', u.email)
        if (u.branch_name) {
          localStorage.setItem('cakue_current_branch', u.branch_name)
        }

        syncAllStores(u)
        pendingGoogleData.value = null
        return { success: true, user: u, message: res.message }
      } else {
        return { success: false, message: res.message || 'Gagal mendaftar akun.' }
      }
    } catch (err) {
      return { success: false, message: `Gagal pendaftaran Google: ${err.message}` }
    }
  }

  // 12. Kirim Kode OTP via WhatsApp Gateway (DINONAKTIFKAN SEPENUHNYA)
  async function sendOtp(phone) {
    return { 
      success: false, 
      message: 'Fungsi OTP telah dinonaktifkan sepenuhnya. WhatsApp saat ini khusus dialokasikan untuk pengiriman struk kasir.' 
    }
  }

  // 13. Verifikasi Kode OTP WhatsApp (AUTO-BYPASS / DINONAKTIFKAN)
  async function verifyOtp(otp) {
    if (currentUser.value) {
      currentUser.value = { ...currentUser.value, phone_verified: true, is_profile_complete: true }
      localStorage.setItem('cakue_current_user', JSON.stringify(currentUser.value))
    }
    return { 
      success: true, 
      user: currentUser.value, 
      message: 'Fungsi OTP dinonaktifkan. Akun Anda aktif sepenuhnya.' 
    }
  }

  // 14. Update Foto Profil & Nama Lengkap
  async function updateProfile({ name, avatar_url, username }) {
    const uid = currentUser.value?.id || parsedUser?.id
    if (!uid) {
      return { success: false, message: 'Sesi akun tidak valid.' }
    }
    try {
      const res = await api.put('/api/auth/update-profile', {
        user_id: uid,
        name,
        avatar_url,
        username
      })
      if (res.success && res.user) {
        currentUser.value = { ...currentUser.value, ...res.user }
        if (accountType.value === 'personal') {
          personalUser.value.name = res.user.name
        } else {
          businessUser.value.name = res.user.name
        }
        localStorage.setItem('cakue_current_user', JSON.stringify(currentUser.value))
        localStorage.setItem('cakue_user_name', res.user.name)
        return { success: true, user: currentUser.value, message: res.message }
      }
      return res
    } catch (err) {
      return { success: false, message: `Gagal memperbarui profil: ${err.message}` }
    }
  }

  function loginAs(type) {
    if (type === 'personal') {
      login('budi.santoso@cakue.id', 'password123')
    } else {
      login('admin@cakue.id', 'admin123')
    }
  }

  async function register(name, email, password, type = 'business', role = 'owner', branchId = null, companyName = null) {
    if (!name || !email) {
      return { success: false, message: 'Nama dan email wajib diisi!' }
    }

    try {
      const res = await api.post('/api/auth/register', {
        name: name.trim(),
        email: email.trim(),
        password,
        account_type: type,
        role: type === 'personal' ? 'personal' : role,
        branch_id: branchId,
        company_name: type === 'business' ? (companyName || `Usaha ${name.trim()}`) : null
      })

      if (res.success && res.user) {
        const u = res.user
        if (res.token) {
          localStorage.setItem('cakue_auth_token', res.token)
        }
        currentUser.value = u
        isAuthenticated.value = true
        accountType.value = u.account_type || type
        localStorage.setItem('cakue_is_authenticated', 'true')
        localStorage.setItem('cakue_account_type', accountType.value)
        localStorage.setItem('cakue_current_user', JSON.stringify(u))

        if (accountType.value === 'personal') {
          personalUser.value = {
            id: u.id,
            name: u.name,
            email: u.email,
            accountNumber: formatAccountNumber(u),
            role: 'Akun Pribadi',
            joinedDate: formatJoinedDate(u)
          }
          branches.value = []
        } else {
          businessUser.value = {
            id: u.id,
            name: u.name,
            email: u.email,
            companyName: u.company_name || companyName || `Usaha ${u.name}`,
            role: ROLES[(u.role || 'owner').toUpperCase()]?.title || u.role,
            currentBranch: u.branch_name || 'Outlet Utama'
          }
          if (u.branch_name) {
            localStorage.setItem('cakue_current_branch', u.branch_name)
          }
          setBusinessRole(u.role || 'owner')
        }
        syncAllStores(u)
        return { success: true, message: res.message || 'Pendaftaran berhasil!', user: u }
      }

      return { success: false, message: res.message || 'Pendaftaran gagal' }
    } catch (err) {
      return { success: false, message: `Gagal mendaftar: ${err.message}` }
    }
  }

  async function bootstrapFromServer(userObj = currentUser.value) {
    const email = (userObj?.email || currentUser.value?.email || '').toLowerCase().trim()
    const token = localStorage.getItem('cakue_auth_token')
    if (!email || !token) return { success: false, offline: true }

    const syncStore = useSyncStore()
    const fStore = useFinanceStore()
    const sStore = useStockStore()
    const pStore = usePosStore()
    const setStore = useSettingsStore()

    syncStore.status = 'syncing'
    try {
      await syncStore.flushQueue(email)

      const res = await apiFetch('/api/workspace/bootstrap', {
        method: 'GET',
        headers: { 'X-Workspace-Email': email }
      })

      if (!res.success || !res.data) {
        syncStore.status = res.status ? 'error' : 'offline'
        return res
      }

      const srv = res.data
      const serverHasContent =
        (srv.transactions?.length || 0) > 0 ||
        (srv.products?.length || 0) > 0 ||
        (srv.posOrders?.length || 0) > 0 ||
        (srv.assets?.length || 0) > 0

      const localHasContent =
        fStore.transactions.length > 0 ||
        sStore.products.length > 0 ||
        pStore.recentOrders.length > 0 ||
        sStore.assets.length > 0

      // Jika DB server baru kosong/fresh sementara perangkat sudah punya data lokal, migrasi otomatis ke PostgreSQL
      if (!serverHasContent && localHasContent) {
        const importRes = await apiFetch('/api/workspace/import-local', {
          method: 'POST',
          headers: { 'X-Workspace-Email': email },
          body: JSON.stringify({
            accounts: fStore.accounts,
            transactions: fStore.transactions,
            debts: fStore.debts,
            products: sStore.products,
            branchStocks: sStore.branchStocks,
            stockTransfers: sStore.stockTransfers,
            stockLedger: sStore.stockLedger,
            assets: sStore.assets,
            posOrders: pStore.recentOrders
          })
        })
        if (importRes.success && importRes.data) {
          fStore.applyServerData(importRes.data)
          sStore.applyServerData(importRes.data)
          pStore.applyServerData(importRes.data.posOrders)
        }
      } else {
        fStore.applyServerData(srv)
        sStore.applyServerData(srv)
        pStore.applyServerData(srv.posOrders)
        if (Array.isArray(srv.branches)) {
          branches.value = srv.branches
          if (srv.branches.length > 0 && !srv.branches.some(b => b.name === businessUser.value.currentBranch)) {
            businessUser.value.currentBranch = srv.branches[0].name
            localStorage.setItem('cakue_current_branch', srv.branches[0].name)
          }
        }
        if (srv.settings) {
          setStore.applyServerSettings(srv.settings)
        }
      }

      syncStore.status = 'synced'
      syncStore.lastSyncedAt = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      syncStore.refreshPendingCount(email)
      return { success: true }
    } catch (e) {
      syncStore.status = 'offline'
      syncStore.lastError = e.message
      return { success: false, message: e.message }
    }
  }

  function syncAllStores(userObj) {
    try {
      const fStore = useFinanceStore()
      const sStore = useStockStore()
      const pStore = usePosStore()
      const setStore = useSettingsStore()
      fStore.syncUserData(userObj)
      sStore.syncUserData(userObj)
      pStore.syncUserData(userObj)
      setStore.syncUser(userObj)
      if (userObj?.email && localStorage.getItem('cakue_auth_token')) {
        bootstrapFromServer(userObj)
        useAutoCaptureStore().syncNativeConfig()
      }
    } catch (e) {
      console.warn('[AUTH] Could not sync stores:', e)
    }
  }

  async function switchToAccount(target) {
    if (isSupervising.value) {
      exitSupervision()
    }

    const isMaster = target === 'master' || target === 'admin' || target === 'admin@cakue.id'
    
    if (isMaster) {
      const u = {
        id: 'usr-master-admin',
        name: 'Master Administrator',
        email: 'admin@cakue.id',
        phone: '0812-0000-0001',
        account_type: 'business',
        role: 'superadmin',
        branch_id: 'jogja-1',
        branch_name: 'Cabang 1 - Malioboro'
      }
      isAuthenticated.value = true
      accountType.value = 'business'
      businessUser.value = {
        id: u.id,
        name: u.name,
        email: u.email,
        companyName: 'PT CAKUE Nusantara Berkah (Jogja)',
        role: 'Super Admin (Root Platform)',
        currentBranch: 'Cabang 1 - Malioboro'
      }
      setBusinessRole('superadmin')
      localStorage.setItem('cakue_active_account_mode', 'master')
      localStorage.setItem('cakue_current_user', JSON.stringify(u))
      localStorage.setItem('cakue_is_authenticated', 'true')
      localStorage.setItem('cakue_account_type', 'business')
      localStorage.setItem('cakue_current_branch', 'Cabang 1 - Malioboro')
      syncAllStores(u)
      return { success: true, user: u, message: 'Berhasil beralih ke Master Administrator (Akses Penuh Super Admin)' }
    } else {
      const u = {
        id: 'usr-personal',
        name: 'Budi Santoso',
        email: 'budi.santoso@cakue.id',
        phone: '0812-3456-7890',
        account_type: 'business',
        role: 'owner',
        branch_id: 'jogja-1',
        branch_name: 'Cabang 1 - Malioboro'
      }
      isAuthenticated.value = true
      accountType.value = 'business'
      businessUser.value = {
        id: u.id,
        name: u.name,
        email: u.email,
        companyName: 'CV Cakue Nusantara (Mitra)',
        role: 'Owner & Direktur Bisnis',
        currentBranch: 'Cabang 1 - Malioboro'
      }
      setBusinessRole('owner')
      localStorage.setItem('cakue_active_account_mode', 'dummy')
      localStorage.setItem('cakue_current_user', JSON.stringify(u))
      localStorage.setItem('cakue_is_authenticated', 'true')
      localStorage.setItem('cakue_account_type', 'business')
      syncAllStores(u)
      return { success: true, user: u, message: 'Berhasil beralih ke Akun Mitra Owner Budi Santoso (Data Sub-Tenant)' }
    }
  }

  function logout() {
    isAuthenticated.value = false
    showOnboarding.value = false
    if (isSupervising.value) {
      exitSupervision()
    }
    localStorage.removeItem('cakue_is_authenticated')
    localStorage.removeItem('cakue_current_user')
    localStorage.removeItem('cakue_auth_token')
    localStorage.removeItem('cakue_branches')
    localStorage.removeItem('cakue_current_branch')
    branches.value = []
    syncAllStores(null)
  }

  async function upgradeToBusiness({ companyName, branchName, city, address, phone }) {
    try {
      const res = await api.post('/api/auth/upgrade-business', {
        companyName,
        branchName,
        city,
        address,
        phone
      })

      if (res.success && res.user) {
        const u = res.user
        currentUser.value = u
        accountType.value = 'business'
        setBusinessRole('owner')
        businessUser.value = {
          id: u.id,
          name: u.name,
          email: u.email,
          username: u.username,
          companyName: u.companyName || companyName,
          role: 'Owner & Direktur Bisnis',
          currentBranch: u.branch_name || 'Cabang Utama'
        }

        if (res.token) {
          localStorage.setItem('cakue_auth_token', res.token)
        }
        localStorage.setItem('cakue_current_user', JSON.stringify(u))
        localStorage.setItem('cakue_account_type', 'business')
        localStorage.setItem('cakue_current_branch', u.branch_name || 'Cabang Utama')

        syncAllStores(u)
        return { success: true, message: res.message, user: u }
      } else {
        return { success: false, message: res.message || 'Gagal upgrade ke akun bisnis.' }
      }
    } catch (err) {
      return { success: false, message: `Gagal upgrade ke akun bisnis: ${err.message}` }
    }
  }

  return {
    currentUser,
    pendingGoogleData,
    isPhoneVerified,
    isProfileComplete,
    isAuthenticated,
    showOnboarding,
    accountType,
    appMode,
    activeBusinessRole,
    currentRoleConfig,
    isSuperAdmin,
    isOwner,
    isManager,
    isCashier,
    isWarehouse,
    canExportReports,
    canViewFinancialAudit,
    canManageStock,
    canAddProduct,
    canEditProductPrice,
    canSyncStockToFinance,
    canDeleteProduct,
    canManageStaff,
    canManageBranches,
    canDeleteBranch,
    canEditAppBranding,
    canEditFinancialSettings,
    canManageAssets,
    canDeleteAsset,
    canRunDepreciation,
    canManageOwners,
    canSuperviseTenant,
    ownersList,
    isSupervising,
    supervisingOwner,
    addOwner,
    toggleOwnerStatus,
    startSupervision,
    exitSupervision,
    user,
    personalUser,
    businessUser,
    branches,
    canAccess,
    addBranch,
    toggleBranchStatus,
    updateBranch,
    deleteBranch,
    setBusinessRole,
    setBranch,
    setAppMode,
    login,
    loginWithGoogle,
    registerWithGoogle,
    sendOtp,
    verifyOtp,
    updateProfile,
    loginAs,
    switchToAccount,
    register,
    logout,
    loadBranchesFromServer,
    bootstrapFromServer,
    upgradeToBusiness,
    formatAccountNumber
  }
})
