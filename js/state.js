function normalisasiNamaAkunKey(namaAkun) {
    return String(namaAkun || '').trim().toLowerCase();
}

function ambilKeyAntreanAkun(namaAkun) {
    const keyAkun = normalisasiNamaAkunKey(namaAkun);
    if (!keyAkun) return ANTREAN_GAGAL_TANPA_AKUN_KEY;
    return `${ANTREAN_GAGAL_PREFIX}${keyAkun}`;
}

function bacaArrayAntreanDariKey(storageKey) {
    try {
        const raw = localStorage.getItem(storageKey);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

function tulisArrayAntreanKeKey(storageKey, list) {
    try {
        if (Array.isArray(list) && list.length > 0) {
            localStorage.setItem(storageKey, JSON.stringify(list));
        } else {
            localStorage.removeItem(storageKey);
        }
    } catch (e) {}
}

function migrasikanAntreanLama() {
    try {
        const rawLama = localStorage.getItem(ANTREAN_GAGAL_STORAGE_KEY);
        if (!rawLama) return;
        const parsedLama = JSON.parse(rawLama);
        if (!Array.isArray(parsedLama)) {
            localStorage.removeItem(ANTREAN_GAGAL_STORAGE_KEY);
            return;
        }
        parsedLama.forEach(item => {
            if (!item || typeof item !== 'object') return;
            const pemilik = normalisasiNamaAkunKey(item.payload && item.payload.akun);
            const targetKey = pemilik ? `${ANTREAN_GAGAL_PREFIX}${pemilik}` : ANTREAN_GAGAL_TANPA_AKUN_KEY;
            const listTujuan = bacaArrayAntreanDariKey(targetKey);
            const sudahAda = item.idAntrean && listTujuan.some(x => x && x.idAntrean === item.idAntrean);
            if (!sudahAda) {
                listTujuan.push(item);
                tulisArrayAntreanKeKey(targetKey, listTujuan);
            }
        });
        localStorage.removeItem(ANTREAN_GAGAL_STORAGE_KEY);
    } catch (e) {}
}

function muatAntreanGagalDariStorage(namaAkun) {
    migrasikanAntreanLama();
    const targetAkun = namaAkun !== undefined
        ? namaAkun
        : ((sesiLoginAktif && sesiLoginAktif.akun) ? sesiLoginAktif.akun : '');
    const keyAkun = normalisasiNamaAkunKey(targetAkun);
    if (!keyAkun) return [];
    return bacaArrayAntreanDariKey(ambilKeyAntreanAkun(keyAkun));
}

function simpanAntreanGagalKeStorage(namaAkun, listCustom) {
    const targetAkun = namaAkun !== undefined
        ? namaAkun
        : ((sesiLoginAktif && sesiLoginAktif.akun) ? sesiLoginAktif.akun : '');
    const keyAkun = normalisasiNamaAkunKey(targetAkun);
    if (!keyAkun) return;
    const dataSimpan = Array.isArray(listCustom) ? listCustom : antreanGagalSimpan;
    tulisArrayAntreanKeKey(ambilKeyAntreanAkun(keyAkun), dataSimpan);
}

function muatSesiLoginDariStorage() {
    try {
        const raw = localStorage.getItem('sesi_login_piutang') || sessionStorage.getItem('sesi_login_piutang');
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed && parsed.akun && parsed.token) {
            return {
                akun: String(parsed.akun).trim(),
                token: parsed.token,
                loginPada: parsed.loginPada || new Date().toISOString()
            };
        }
    } catch (e) {}

    return null;
}

function simpanSesiLoginKeStorage(sesi, ingatSaya = true) {
    try {
        localStorage.removeItem('sesi_login_piutang');
        sessionStorage.removeItem('sesi_login_piutang');
        if (sesi && sesi.akun) {
            const dataSesi = {
                akun: String(sesi.akun).trim(),
                token: sesi.token,
                loginPada: sesi.loginPada || new Date().toISOString()
            };
            const targetStorage = ingatSaya ? localStorage : sessionStorage;
            targetStorage.setItem('sesi_login_piutang', JSON.stringify(dataSesi));
            if (ingatSaya) {
                localStorage.setItem(AKUN_STORAGE_KEY, dataSesi.akun);
            }
        }
    } catch (e) {}
}

let seluruhTransaksi = [];
let seluruhStok = [];
let seluruhRiwayatStok = [];
let riwayatCicilanServer = {};
let sudahSinkronServer = false;
let gagalMuatData = false;
let statusPinAkun = {};
let sesiLoginAktif = muatSesiLoginDariStorage();
let akunAktif = (sesiLoginAktif && sesiLoginAktif.akun)
    ? sesiLoginAktif.akun
    : (localStorage.getItem(AKUN_STORAGE_KEY) || DEFAULT_AKUN);
let statusFilter = 'Semua';
let kataKunciTabel = '';
let kataKunciStok = '';
let kataKunciDirektori = '';
let kataKunciDirektoriBarang = '';
let currentSort = localStorage.getItem('sort_setting_piutang') || 'date-desc';
let idTrxDetailAktif = null;
let itemTerpilihSet = new Set();
let isModeEditSemua = false;
let pendingPinCallback = null;
let targetAkunVerifikasi = null;
let antreanMutasiAktif = 0;
let resolverDialogKustom = null;
let antreanGagalSimpan = muatAntreanGagalDariStorage(sesiLoginAktif ? sesiLoginAktif.akun : '');
let sedangRetryAntrean = false;
let daftarSumberAlihAktif = [];
let dataOtpMenunggu = null;

function ambilSnapshotState() {
    const riwayatSnapshot = {};
    Object.keys(riwayatCicilanServer).forEach(k => {
        riwayatSnapshot[k] = riwayatCicilanServer[k].map(item => ({ ...item }));
    });
    return {
        transaksi: seluruhTransaksi.map(item => ({ ...item })),
        stok: seluruhStok.map(item => ({ ...item })),
        riwayatStok: seluruhRiwayatStok.map(item => ({ ...item })),
        riwayat: riwayatSnapshot,
        terpilih: Array.from(itemTerpilihSet)
    };
}

function pulihkanSnapshotState(snap) {
    if (!snap) return;
    seluruhTransaksi = snap.transaksi || [];
    seluruhStok = snap.stok || [];
    seluruhRiwayatStok = snap.riwayatStok || [];
    riwayatCicilanServer = snap.riwayat || {};
    itemTerpilihSet = new Set(snap.terpilih || []);
    renderApp();
}
