let tabMobileAktif = 'home';
let tabMobileSebelumnya = 'home';

const BATAS_RIWAYAT_BERANDA = 5;

function modeBerandaHP() {
    return window.innerWidth < 640 && document.body.dataset.tab !== 'transaksi' && document.body.dataset.tab !== 'stok';
}

function bukaTabMobile(tab) {
    navigasiMobile(tab);
}

function perbaruiTombolLihatSemua(id, total, label) {
    const btn = document.getElementById(id);
    if (!btn) return;
    const perlu = total > BATAS_RIWAYAT_BERANDA;
    btn.classList.toggle('hidden', !perlu);
    if (perlu) btn.innerText = `Lihat semua ${total} ${label}`;
}

function setNavMobileAktif(tab) {
    if (tab === 'home' || tab === 'transaksi' || tab === 'stok') {
        document.body.dataset.tab = tab;
    }
    const navItems = document.querySelectorAll('#mobileBottomNav .mobile-nav-item');
    navItems.forEach(item => {
        item.classList.toggle('active', item.getAttribute('data-nav') === tab);
    });
}

function resetNavMobileKeHome() {
    tabMobileAktif = 'home';
    tabMobileSebelumnya = 'home';
    setNavMobileAktif('home');

    const sheetProfil = document.getElementById('mobileProfilSheet');
    if (sheetProfil) sheetProfil.classList.add('hidden');

    const modalWA = document.getElementById('modalLaporanWA');
    if (modalWA) modalWA.style.display = 'none';
}

function tutupSheetProfilMobile(kembalikanNav = false) {
    const sheet = document.getElementById('mobileProfilSheet');
    if (sheet) sheet.classList.add('hidden');
    if (kembalikanNav) {
        kembalikanNavMobileSebelumnya();
    }
}

function bukaSheetProfilMobile() {
    const sheet = document.getElementById('mobileProfilSheet');
    if (!sheet) return;
    const labelAkun = document.getElementById('labelAkunSheetProfil');
    if (labelAkun) labelAkun.innerText = akunAktif;
    sheet.classList.remove('hidden');
}

function kembalikanNavMobileSebelumnya() {
    if (tabMobileAktif === 'laporan' || tabMobileAktif === 'profil') {
        tabMobileAktif = tabMobileSebelumnya || 'home';
        setNavMobileAktif(tabMobileAktif);
    }
}

function navigasiMobile(tab, el) {
    const modalWA = document.getElementById('modalLaporanWA');
    const sheetProfil = document.getElementById('mobileProfilSheet');

    if (tab === 'home' || tab === 'transaksi' || tab === 'stok') {
        tabMobileSebelumnya = tab;
        tabMobileAktif = tab;
        setNavMobileAktif(tab);
        tutupForm();
        renderApp();

        if (modalWA) modalWA.style.display = 'none';
        if (sheetProfil) sheetProfil.classList.add('hidden');

        window.scrollTo({ top: 0 });
        return;
    }

    tutupForm();

    if (tab === 'laporan') {
        if (tabMobileAktif !== 'laporan' && tabMobileAktif !== 'profil') {
            tabMobileSebelumnya = tabMobileAktif;
        }
        tabMobileAktif = 'laporan';
        setNavMobileAktif('laporan');
        if (sheetProfil) sheetProfil.classList.add('hidden');
        if (typeof bukaModalLaporanWA === 'function') bukaModalLaporanWA();
        return;
    }

    if (tab === 'profil') {
        if (tabMobileAktif !== 'laporan' && tabMobileAktif !== 'profil') {
            tabMobileSebelumnya = tabMobileAktif;
        }
        tabMobileAktif = 'profil';
        setNavMobileAktif('profil');
        if (modalWA) modalWA.style.display = 'none';
        bukaSheetProfilMobile();
        return;
    }
}

function setelTipeSandi(inputId, btnId, terlihat = false) {
    const input = document.getElementById(inputId);
    const btn = document.getElementById(btnId);
    if (input) {
        input.type = terlihat ? 'text' : 'password';
    }
    if (btn) {
        btn.innerText = terlihat ? '🙈' : '👁️';
        btn.title = terlihat ? 'Sembunyikan kata sandi' : 'Lihat kata sandi';
    }
}

function toggleVisibilitasSandi(inputId, btnId) {
    const input = document.getElementById(inputId);
    if (!input) return;
    setelTipeSandi(inputId, btnId, input.type === 'password');
}

function resetTampilanSandiAuth() {
    setelTipeSandi('loginSandi', 'btnToggleLoginSandi', false);
    setelTipeSandi('daftarSandi', 'btnToggleDaftarSandi', false);
    setelTipeSandi('daftarKonfirmasiSandi', 'btnToggleKonfirmasiSandi', false);
}

function tampilkanPesanAuth(pesan, tipe = 'info') {
    const el = document.getElementById('pesanStatusAuth');
    if (!el) return;
    if (!pesan) {
        el.className = 'hidden text-xs px-3.5 py-2.5 rounded-xl border leading-relaxed';
        el.innerText = '';
        return;
    }

    const gaya = tipe === 'error'
        ? 'bg-rose-50 text-rose-700 border-rose-200 font-medium'
        : (tipe === 'success'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 font-medium'
            : 'bg-blue-50 text-blue-800 border-blue-200');

    el.className = `text-xs px-3.5 py-2.5 rounded-xl border leading-relaxed ${gaya}`;
    el.innerText = pesan;
}

function perbaruiVisibilitasGerbangAuth() {
    const gerbang = document.getElementById('gerbangAutentikasi');
    const shellUtama = document.getElementById('shellAplikasiUtama');
    const bottomNav = document.getElementById('mobileBottomNav');
    const sudahLogin = Boolean(sesiLoginAktif && sesiLoginAktif.akun);

    if (sudahLogin) {
        if (gerbang) gerbang.classList.add('hidden');
        if (shellUtama) shellUtama.classList.remove('hidden');
        if (bottomNav) bottomNav.classList.remove('hidden');
        document.documentElement.classList.toggle('desktop-split-scroll', window.innerWidth >= 1024);
    } else {
        resetNavMobileKeHome();
        document.documentElement.classList.remove('desktop-split-scroll');
        if (shellUtama) shellUtama.classList.add('hidden');
        if (bottomNav) bottomNav.classList.add('hidden');
        if (gerbang) gerbang.classList.remove('hidden');
    }
}

function gantiModeAuth(mode = 'masuk', opsi = {}) {
    const formLogin = document.getElementById('formLoginAkun');
    const formDaftar = document.getElementById('formDaftarAkun');
    const tabMasuk = document.getElementById('tabBtnMasuk');
    const tabDaftar = document.getElementById('tabBtnDaftar');

    resetTampilanSandiAuth();

    if (!opsi.keepMessage) {
        tampilkanPesanAuth('');
    }

    if (mode === 'daftar') {
        formLogin.classList.add('hidden');
        formDaftar.classList.remove('hidden');
        tabDaftar.className = 'py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer bg-white text-slate-900 shadow-2xs';
        tabMasuk.className = 'py-2 px-3 rounded-lg text-xs font-semibold transition cursor-pointer text-slate-600 hover:text-slate-900';
    } else {
        formDaftar.classList.add('hidden');
        formLogin.classList.remove('hidden');
        tabMasuk.className = 'py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer bg-white text-slate-900 shadow-2xs';
        tabDaftar.className = 'py-2 px-3 rounded-lg text-xs font-semibold transition cursor-pointer text-slate-600 hover:text-slate-900';
    }
}

function selesaikanLoginSukses(akun, token, ingatSaya = true) {
    const namaBersih = String(akun || '').trim() || DEFAULT_AKUN;

    resetTampilanSandiAuth();
    sesiLoginAktif = {
        akun: namaBersih,
        token: token,
        loginPada: new Date().toISOString()
    };
    simpanSesiLoginKeStorage(sesiLoginAktif, ingatSaya);

    akunAktif = namaBersih;
    localStorage.setItem(AKUN_STORAGE_KEY, akunAktif);
    simpanDaftarAkunKeLocalStorage(ambilDaftarAkunTersimpan());

    antreanGagalSimpan = muatAntreanGagalDariStorage(akunAktif);
    perbaruiIndikatorGagalSimpan();

    statusFilter = 'Semua';
    itemTerpilihSet.clear();
    resetNavMobileKeHome();

    perbaruiVisibilitasGerbangAuth();
    renderApp();
    muatDataDariServer();

    if (navigator.onLine && antreanGagalSimpan.length > 0) {
        setTimeout(() => cobaSimpanUlangSemua({ otomatis: true }), 800);
    }
}

async function prosesLoginAkun(event) {
    event.preventDefault();
    const namaAkun = document.getElementById('loginIdentifier').value.trim();
    const sandi = document.getElementById('loginSandi').value;
    const ingatSaya = Boolean(document.getElementById('loginIngatSaya').checked);
    const btn = document.getElementById('btnSubmitLogin');

    btn.disabled = true;
    btn.innerText = 'Memeriksa akun...';
    tampilkanPesanAuth('');

    try {
        const res = await masukAkunPengguna(namaAkun, sandi);
        if (!res || res.status !== 'success') {
            tampilkanPesanAuth((res && res.message) || 'Gagal masuk ke akun.', 'error');
            return;
        }

        selesaikanLoginSukses(res.akun || namaAkun, res.token, ingatSaya);
    } catch (err) {
        tampilkanPesanAuth('Gagal terhubung ke server: ' + (err && err.message ? err.message : 'Periksa koneksi internet.'), 'error');
    } finally {
        btn.disabled = false;
        btn.innerText = 'Masuk ke Aplikasi';
    }
}

async function prosesDaftarAkunBaru(event) {
    event.preventDefault();
    const namaAkun = document.getElementById('daftarNamaAkun').value.trim();
    const sandi = document.getElementById('daftarSandi').value;
    const konfirmasi = document.getElementById('daftarKonfirmasiSandi').value;
    const btn = document.getElementById('btnSubmitDaftar');

    if (/^\s*[=+\-@]/.test(namaAkun)) {
        tampilkanPesanAuth('Nama akun tidak boleh diawali karakter =, +, -, atau @.', 'error');
        return;
    }
    if (sandi.length < 8) {
        tampilkanPesanAuth('Kata sandi minimal 8 karakter.', 'error');
        return;
    }
    if (sandi !== konfirmasi) {
        tampilkanPesanAuth('Konfirmasi kata sandi tidak cocok.', 'error');
        return;
    }

    btn.disabled = true;
    btn.innerText = 'Mendaftarkan akun...';
    tampilkanPesanAuth('');

    try {
        const res = await daftarAkunSandi(namaAkun, sandi);
        if (!res || res.status !== 'success') {
            tampilkanPesanAuth((res && res.message) || 'Gagal mendaftarkan akun baru.', 'error');
            return;
        }

        selesaikanLoginSukses(res.akun || namaAkun, res.token, true);
    } catch (err) {
        tampilkanPesanAuth('Gagal mendaftarkan akun: ' + (err && err.message ? err.message : 'Periksa koneksi internet.'), 'error');
    } finally {
        btn.disabled = false;
        btn.innerText = 'Daftar & Aktifkan Akun';
    }
}

function tampilkanPesanGantiSandi(pesan, tipe = 'info') {
    const el = document.getElementById('pesanStatusGantiSandi');
    if (!el) return;
    if (!pesan) {
        el.className = 'hidden text-xs px-3 py-2 rounded-xl border leading-relaxed';
        el.innerText = '';
        return;
    }
    const gaya = tipe === 'error'
        ? 'bg-rose-50 text-rose-700 border-rose-200 font-medium'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200 font-medium';
    el.className = `text-xs px-3 py-2 rounded-xl border leading-relaxed ${gaya}`;
    el.innerText = pesan;
}

function bukaModalGantiSandi() {
    const menu = document.getElementById('menuAksiAkun');
    if (menu) menu.classList.add('hidden');
    const form = document.getElementById('formGantiSandi');
    if (form) form.reset();
    tampilkanPesanGantiSandi('');
    const modal = document.getElementById('modalGantiSandi');
    if (modal) modal.style.display = 'flex';
}

function tutupModalGantiSandi() {
    const modal = document.getElementById('modalGantiSandi');
    if (modal) modal.style.display = 'none';
}

async function prosesGantiSandi(event) {
    event.preventDefault();
    const sandiLama = document.getElementById('inputSandiLama').value;
    const sandiBaru = document.getElementById('inputSandiBaru').value;
    const konfirmasi = document.getElementById('inputKonfirmasiSandiBaru').value;
    const btn = document.getElementById('btnSubmitGantiSandi');

    if (sandiBaru.length < 8) {
        tampilkanPesanGantiSandi('Kata sandi baru minimal 8 karakter.', 'error');
        return;
    }
    if (sandiBaru !== konfirmasi) {
        tampilkanPesanGantiSandi('Konfirmasi kata sandi baru tidak cocok.', 'error');
        return;
    }

    btn.disabled = true;
    btn.innerText = 'Menyimpan...';
    tampilkanPesanGantiSandi('');

    try {
        const res = await kirimGantiSandi(sandiLama, sandiBaru);
        if (res && res.status === 'unauthorized' && /sesi berakhir/i.test(res.message || '')) {
            tutupModalGantiSandi();
            akhiriSesi();
            tampilkanPesanAuth(res.message || 'Sesi berakhir, silakan masuk lagi.', 'error');
            return;
        }
        if (!res || res.status !== 'success') {
            tampilkanPesanGantiSandi((res && res.message) || 'Gagal mengganti kata sandi.', 'error');
            return;
        }

        // Perbarui token di perangkat ini agar tetap login
        if (res.token && sesiLoginAktif) {
            sesiLoginAktif.token = res.token;
            const diLocal = Boolean(localStorage.getItem('sesi_login_piutang'));
            simpanSesiLoginKeStorage(sesiLoginAktif, diLocal);
        }

        tutupModalGantiSandi();
        await tampilkanAlert(
            res.message || 'Kata sandi berhasil diganti. Perangkat lain akan keluar otomatis.',
            'Sandi Diperbarui',
            '✅'
        );
    } catch (err) {
        tampilkanPesanGantiSandi('Gagal terhubung ke server: ' + (err && err.message ? err.message : 'Periksa koneksi internet.'), 'error');
    } finally {
        btn.disabled = false;
        btn.innerText = 'Simpan Sandi';
    }
}

async function logoutAkun() {
    document.getElementById('menuAksiAkun').classList.add('hidden');
    const infoAntrean = antreanGagalSimpan.length > 0
        ? `\n\n${antreanGagalSimpan.length} perubahan belum tersimpan akan tetap disimpan sampai akun ini masuk lagi.`
        : '';
    const yakin = await tampilkanConfirm(
        `Keluar dari sesi akun "${akunAktif}"?${infoAntrean}`,
        {
            judul: 'Keluar dari Sesi',
            ikon: '🚪',
            teksOk: 'Ya, Keluar',
            bahaya: false
        }
    );
    if (!yakin) return;
    akhiriSesi();
}

async function logoutSemuaPerangkat() {
    document.getElementById('menuAksiAkun').classList.add('hidden');
    const yakin = await tampilkanConfirm(
        `Keluar dari semua perangkat untuk akun "${akunAktif}"? Semua perangkat, termasuk yang ini, harus masuk kembali.`,
        {
            judul: 'Keluar dari Semua Perangkat',
            ikon: '📵',
            teksOk: 'Ya, Keluar Semua',
            bahaya: true
        }
    );
    if (!yakin) return;

    try {
        const res = await kirimKeluarSemuaPerangkat();
        if (!res || (res.status !== 'success' && res.status !== 'unauthorized')) {
            await tampilkanAlert(
                (res && res.message) || 'Gagal mencabut sesi di server.',
                'Gagal',
                '⚠️'
            );
            return;
        }
        akhiriSesi();
        tampilkanPesanAuth('Semua perangkat telah keluar. Silakan masuk kembali.', 'success');
    } catch (err) {
        await tampilkanAlert(
            'Gagal terhubung ke server: ' + (err && err.message ? err.message : 'Periksa koneksi internet.'),
            'Gagal',
            '⚠️'
        );
    }
}

function akhiriSesi() {
    seluruhTransaksi = [];
    seluruhStok = [];
    seluruhRiwayatStok = [];
    riwayatCicilanServer = {};
    sudahSinkronServer = false;
    gagalMuatData = false;
    waktuPemuatanTerakhirMs = 0;
    antreanGagalSimpan = [];
    perbaruiIndikatorGagalSimpan();
    tutupForm();
    localStorage.removeItem('daftar_akun_piutang_online');
    sesiLoginAktif = null;
    simpanSesiLoginKeStorage(null);
    localStorage.removeItem(AKUN_STORAGE_KEY);
    itemTerpilihSet.clear();
    resetNavMobileKeHome();
    perbaruiVisibilitasGerbangAuth();
    gantiModeAuth('masuk');
}

function setFilter(filter) { statusFilter = filter; renderApp(); }

function aturPencarianTabel(nilai) {
    kataKunciTabel = String(nilai || '').trim().toLowerCase();
    const btnReset = document.getElementById('btnResetCariTabel');
    if (btnReset) {
        btnReset.classList.toggle('hidden', kataKunciTabel.length === 0);
    }
    renderApp();
}

function resetPencarianTabel() {
    const input = document.getElementById('inputCariTabel');
    if (input) input.value = '';
    aturPencarianTabel('');
}

function toggleSettingsPopup(event) {
    event.stopPropagation();
    const popup = document.getElementById('settingsPopup');
    popup.classList.toggle('hidden');
    document.getElementById('settingsBtn').classList.toggle('active', !popup.classList.contains('hidden'));
}

function tutupSettingsPopup() {
    document.getElementById('settingsPopup').classList.add('hidden');
    document.getElementById('settingsBtn').classList.remove('active');
}

function pilihOpsiUrutkan(jenisSort) {
    currentSort = jenisSort;
    localStorage.setItem('sort_setting_piutang', currentSort);
    tutupSettingsPopup();
    renderApp();
}

function toggleMenuAksiAkun(e) { e.stopPropagation(); document.getElementById('menuAksiAkun').classList.toggle('hidden'); }
function toggleSubMenuAkun(e) { e.stopPropagation(); document.getElementById('subMenuGantiAkun').classList.toggle('hidden'); }

function ambilDaftarAkunTersimpan() {
    return [akunAktif];
}

function simpanDaftarAkunKeLocalStorage(daftarAkun) {
    localStorage.setItem('daftar_akun_piutang_online', JSON.stringify(daftarAkun));
}

function gantiAkun(namaBaru) {
    if (namaBaru !== akunAktif) akhiriSesi();
}

function tambahBukuKasBaru() {
    akhiriSesi();
    gantiModeAuth('daftar');
}

function editNamaAkun() {
    tampilkanAlert('Ubah nama akun belum tersedia.', 'Ubah Nama Akun', 'ℹ️');
}

async function hapusAkunAktif() {
    const belumTerkirim = antreanGagalSimpan.length > 0
        ? `\n\nPERHATIAN: ${antreanGagalSimpan.length} perubahan belum tersimpan ke server dan akan hilang.`
        : '';
    const yakin = await tampilkanConfirm(
        `Hapus akun "${akunAktif}" dari perangkat ini? Data di Google Sheets tidak terhapus dan bisa dibuka lagi dengan login.${belumTerkirim}`,
        { judul: 'Hapus dari Perangkat Ini', ikon: '🗑️', teksOk: 'Ya, Hapus', bahaya: true }
    );
    if (!yakin) return;

    Object.keys(localStorage)
        .filter(k => k.startsWith('riwayat_cicil_'))
        .forEach(k => localStorage.removeItem(k));
    antreanGagalSimpan = [];
    simpanAntreanGagalKeStorage(akunAktif, []);
    akunAktif = DEFAULT_AKUN;
    perbaruiIndikatorGagalSimpan();
    akhiriSesi();
    document.getElementById('loginIdentifier').value = '';
    document.getElementById('loginSandi').value = '';
}

function perbaruiAutocompleteNamaPihak() {
    const datalist = document.getElementById('daftarNamaPihak');
    if (!datalist) return;

    const transaksiAkunIni = seluruhTransaksi.filter(
        item => (item.Akun || DEFAULT_AKUN) === akunAktif
    );
    const namaUnik = Array.from(new Set(
        transaksiAkunIni
            .map(item => (item.Nama || '').trim())
            .filter(Boolean)
    )).sort((a, b) => a.localeCompare(b, 'id'));

    datalist.innerHTML = namaUnik
        .map(nama => `<option value="${escapeHtml(nama)}"></option>`)
        .join('');
}

function togglePilihItem(id) {
    if (itemTerpilihSet.has(id)) itemTerpilihSet.delete(id);
    else itemTerpilihSet.add(id);
    updateActionBarMassal();
    renderApp();
}

function batalkanPilihan() { itemTerpilihSet.clear(); updateActionBarMassal(); renderApp(); }

function updateActionBarMassal() {
    const bar = document.getElementById('actionBarMassal');
    if (itemTerpilihSet.size > 0) {
        bar.classList.remove('hidden');
        document.getElementById('infoJumlahPilih').innerText = `${itemTerpilihSet.size} dipilih`;
    } else { bar.classList.add('hidden'); }
}

function pastikanListenerKartuTransaksi(container) {
    if (!container || container.dataset.listenerBound) return;
    container.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const action = btn.dataset.action;
        const id = btn.dataset.id;
        if (action === 'detail') bukaDetailTransaksi(id);
        else if (action === 'alihkan') bukaModalAlihkanPiutang([id]);
        else if (action === 'lunaskan') bukaModalPelunasan(id);
        else if (action === 'hapus') hapusDataOnline(id);
    });
    container.addEventListener('change', (e) => {
        const chk = e.target.closest('input[type="checkbox"][data-action="pilih"]');
        if (!chk) return;
        togglePilihItem(chk.dataset.id);
    });
    container.dataset.listenerBound = '1';
}

function buatMarkupKartuTransaksi(item, isDesktop) {
    const isLunas = String(item.Kategori || '').includes('Lunas');
    const teksKategori = String(item.Kategori || '').replace(' Lunas', '');
    const isPiutang = teksKategori === 'Piutang';
    const labelKategoriKartu = isPiutang ? (isLunas ? 'Penjualan' : 'Piutang') : teksKategori;
    const isChecked = itemTerpilihSet.has(item.ID);
    const tglFmt = formatTanggalIndo(item.Tanggal);
    const { jumlahAwal, sisa } = hitungRingkasanTransaksi(item);
    const nilaiTampil = isLunas ? jumlahAwal : sisa;
    const bisaAlih = !isLunas && isPiutang;

    const ketBersih = typeof bersihkanTagMetaStok === 'function'
        ? bersihkanTagMetaStok(item.Keterangan)
        : String(item.Keterangan || '');

    const idAman = escapeHtml(item.ID);
    const namaAman = escapeHtml(item.Nama);
    const kategoriAman = escapeHtml(labelKategoriKartu);
    const ketAman = ketBersih ? escapeHtml(ketBersih) : '';

    const simbolKartu = isLunas ? '✓' : (isPiutang ? '+' : '−');

    const gayaKartu = isLunas
        ? 'bg-white hover:bg-slate-50/80 border-slate-200'
        : (isPiutang
            ? 'bg-rose-50/70 hover:bg-rose-50 border-rose-200'
            : 'bg-blue-50/70 hover:bg-blue-50 border-blue-200');

    const kotakSimbolClass = isLunas
        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
        : (isPiutang
            ? 'bg-rose-50 text-rose-600 border border-rose-200'
            : 'bg-blue-50 text-blue-600 border border-blue-200');

    const nominalClass = isLunas
        ? 'text-emerald-700'
        : (isPiutang ? 'text-rose-600' : 'text-blue-600');

    const badgeStatus = isLunas
        ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 whitespace-nowrap shrink-0">Lunas</span>'
        : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isPiutang ? 'bg-rose-100 text-rose-700' : 'bg-blue-100 text-blue-700'} whitespace-nowrap shrink-0">Belum Lunas</span>`;

    const nominalFormatted = `${isLunas ? '' : (isPiutang ? '+ ' : '− ')}Rp ${Number(nilaiTampil).toLocaleString('id-ID')}`;

    if (isDesktop) {
        return `
            <div class="${gayaKartu} border rounded-2xl px-3.5 py-3 flex flex-col gap-2.5 transition min-w-0">
                <div class="flex items-start justify-between gap-3 min-w-0">
                    <div class="flex items-start gap-2.5 min-w-0 flex-1">
                        <label class="area-centang"><input type="checkbox" ${isChecked ? 'checked' : ''} data-action="pilih" data-id="${idAman}" class="w-4 h-4 rounded cursor-pointer shrink-0 mt-2.5 accent-slate-800" title="Pilih transaksi"></label>
                        <button type="button" data-action="detail" data-id="${idAman}" class="w-9 h-9 rounded-xl ${kotakSimbolClass} flex items-center justify-center font-bold text-base shrink-0 cursor-pointer transition hover:opacity-85" title="Lihat Detail & Riwayat Cicilan">${simbolKartu}</button>
                        <div class="min-w-0 flex-1 space-y-1">
                            <div class="flex items-center gap-2 flex-wrap">
                                <button type="button" data-action="detail" data-id="${idAman}" class="font-bold text-slate-900 text-sm hover:underline cursor-pointer break-words text-left">${namaAman}</button>
                                ${badgeStatus}
                            </div>
                            <div class="flex items-center gap-1.5 flex-wrap text-xs text-slate-600 tabular-nums">
                                <span class="font-semibold text-slate-700 whitespace-nowrap">${escapeHtml(tglFmt)}</span>
                                <span class="text-slate-400">•</span>
                                <span class="whitespace-nowrap">${kategoriAman}</span>
                                ${ketAman ? `<span class="text-slate-400">•</span><span class="text-slate-600 break-words">${ketAman}</span>` : ''}
                            </div>
                        </div>
                    </div>

                    <div class="text-right font-extrabold text-sm ${nominalClass} whitespace-nowrap shrink-0 tabular-nums pt-0.5">
                        ${nominalFormatted}
                    </div>
                </div>

                <div class="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-200/70 flex-wrap">
                    <button type="button" data-action="detail" data-id="${idAman}" class="bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition">Detail</button>
                    ${bisaAlih ? `<button type="button" data-action="alihkan" data-id="${idAman}" class="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition">Alihkan</button>` : ''}
                    ${!isLunas ? `<button type="button" data-action="lunaskan" data-id="${idAman}" class="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition">Lunaskan</button>` : ''}
                    <button type="button" data-action="hapus" data-id="${idAman}" class="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition">Hapus</button>
                </div>
            </div>
        `;
    }

    const borderKiriMobile = 'border-l-2';
    const styleBorderKiri = isLunas
        ? 'border-left: 3.5px solid #10b981;'
        : (isPiutang ? 'border-left: 3.5px solid #f43f5e;' : 'border-left: 3.5px solid #3b82f6;');

    return `
        <div class="${gayaKartu} ${borderKiriMobile} border rounded-2xl p-3 flex flex-col gap-2 transition min-w-0 shadow-2xs" style="${styleBorderKiri}">
            <div class="flex items-start justify-between gap-2 min-w-0">
                <div class="flex items-start gap-2 min-w-0 flex-1">
                    <label class="area-centang"><input type="checkbox" ${isChecked ? 'checked' : ''} data-action="pilih" data-id="${idAman}" class="w-4 h-4 rounded cursor-pointer shrink-0 mt-1.5 accent-slate-800"></label>
                    <div class="w-7 h-7 rounded-full ${kotakSimbolClass} flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">${simbolKartu}</div>
                    <div class="min-w-0 flex-1">
                        <div class="font-bold text-slate-900 text-sm break-words leading-snug">${namaAman}</div>
                        <div class="text-[11px] text-slate-500 mt-0.5 tabular-nums">${escapeHtml(tglFmt)} • ${kategoriAman}</div>
                    </div>
                </div>
                <div class="text-right shrink-0 flex flex-col items-end gap-1 tabular-nums">
                    <div class="font-extrabold text-sm ${nominalClass} whitespace-nowrap leading-none">
                        ${nominalFormatted}
                    </div>
                    <div>${badgeStatus}</div>
                </div>
            </div>

            <div class="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 flex-wrap">
                <div class="min-w-0 flex-1">
                    ${ketAman ? `<span class="inline-block max-w-full truncate text-[11px] text-slate-600 bg-slate-100/80 px-2.5 py-0.5 rounded-lg border border-slate-200/70">${ketAman}</span>` : ''}
                </div>
                <div class="flex items-center justify-end gap-1 shrink-0 flex-wrap">
                    <button type="button" data-action="detail" data-id="${idAman}" class="bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer">Detail</button>
                    ${bisaAlih ? `<button type="button" data-action="alihkan" data-id="${idAman}" class="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer">Alihkan</button>` : ''}
                    ${!isLunas ? `<button type="button" data-action="lunaskan" data-id="${idAman}" class="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer">Lunas</button>` : ''}
                    <button type="button" data-action="hapus" data-id="${idAman}" class="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer">Hapus</button>
                </div>
            </div>
        </div>
    `;
}

function renderDaftarAkunKeWadah(container, daftarAkun, tutupSheetSaatPilih = false) {
    if (!container) return;
    container.innerHTML = '';
    daftarAkun.forEach(namaAkun => {
        let isAktif = (namaAkun === akunAktif);
        let itemBtn = document.createElement('button');
        itemBtn.type = 'button';
        itemBtn.className = `w-full text-left px-3 py-2.5 text-xs rounded-xl transition cursor-pointer flex justify-between items-center border ${isAktif ? 'bg-blue-50 text-blue-800 border-blue-200 font-bold' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 font-semibold'}`;
        itemBtn.innerHTML = `<span class="truncate">${escapeHtml(namaAkun)}</span><span class="text-blue-600 font-bold shrink-0">${isAktif ? ' ✓' : ''}</span>`;
        itemBtn.onclick = () => {
            gantiAkun(namaAkun);
            const menu = document.getElementById('menuAksiAkun');
            if (menu) menu.classList.add('hidden');
            if (tutupSheetSaatPilih) tutupSheetProfilMobile(true);
        };
        container.appendChild(itemBtn);
    });

    let btnBuatAkunBaru = document.createElement('button');
    btnBuatAkunBaru.type = 'button';
    btnBuatAkunBaru.className = 'w-full text-left px-3 py-2.5 text-xs font-semibold text-blue-600 hover:bg-blue-50 rounded-xl transition flex items-center gap-2 cursor-pointer mt-1 border border-dashed border-blue-300';
    btnBuatAkunBaru.innerHTML = '➕ Buat Buku/Akun Baru';
    btnBuatAkunBaru.onclick = () => {
        if (tutupSheetSaatPilih) tutupSheetProfilMobile();
        tambahBukuKasBaru();
    };
    container.appendChild(btnBuatAkunBaru);
}

function renderApp() {
    if (!sesiLoginAktif || !sesiLoginAktif.akun) {
        perbaruiVisibilitasGerbangAuth();
        return;
    }

    perbaruiVisibilitasGerbangAuth();
    document.getElementById('judulAkunAktif').innerText = akunAktif;
    document.getElementById('labelAkunDiMenu').innerText = akunAktif;
    const labelSheetProfil = document.getElementById('labelAkunSheetProfil');
    if (labelSheetProfil) labelSheetProfil.innerText = akunAktif;
    perbaruiIndikatorGagalSimpan();
    perbaruiAutocompleteNamaPihak();

    if (typeof renderStokToko === 'function') {
        renderStokToko();
    }

    let daftarAkun = ambilDaftarAkunTersimpan();
    if (!daftarAkun.includes(akunAktif)) { daftarAkun.push(akunAktif); simpanDaftarAkunKeLocalStorage(daftarAkun); }

    renderDaftarAkunKeWadah(document.getElementById('daftarPilihanAkun'), daftarAkun, false);
    renderDaftarAkunKeWadah(document.getElementById('daftarPilihanAkunMobile'), daftarAkun, true);

    let transaksiAkunIni = seluruhTransaksi.filter(item => (item.Akun || DEFAULT_AKUN) === akunAktif);
    let totalPiutang = 0, totalHutang = 0;
    transaksiAkunIni.forEach(item => {
        const isLunas = String(item.Kategori || '').includes('Lunas');
        if (isLunas) return;
        let jml = Number(item.Jumlah) || 0;
        if (item.Kategori === 'Piutang') totalPiutang += jml;
        else if (item.Kategori === 'Hutang') totalHutang += jml;
    });

    const teksBelumAda = gagalMuatData ? 'Gagal memuat' : 'Memuat...';
    document.getElementById('valTotalPiutangSaja').innerText = sudahSinkronServer ? `Rp ${totalPiutang.toLocaleString('id-ID')}` : teksBelumAda;
    document.getElementById('valTotalHutangSaja').innerText = sudahSinkronServer ? `Rp ${totalHutang.toLocaleString('id-ID')}` : teksBelumAda;

    const filterContainer = document.getElementById('filterContainer');
    filterContainer.innerHTML = `
        <button type="button" data-filter="Semua" id="fSemua" class="py-1.5 px-3 rounded-xl text-[11px] transition cursor-pointer flex items-center gap-1 shrink-0 ${statusFilter === 'Semua' ? 'bg-slate-900 text-white font-bold shadow-2xs' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 font-semibold'}">Semua</button>
        <button type="button" data-filter="Piutang" id="fPiutang" class="py-1.5 px-3 rounded-xl text-[11px] transition cursor-pointer flex items-center gap-1 shrink-0 ${statusFilter === 'Piutang' ? 'bg-rose-600 text-white font-bold shadow-2xs' : 'bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 font-semibold'}">Piutang</button>
        <button type="button" data-filter="Hutang" id="fHutang" class="py-1.5 px-3 rounded-xl text-[11px] transition cursor-pointer flex items-center gap-1 shrink-0 ${statusFilter === 'Hutang' ? 'bg-blue-600 text-white font-bold shadow-2xs' : 'bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 font-semibold'}">Hutang</button>
        <button type="button" data-filter="Lunas" id="fLunas" class="py-1.5 px-3 rounded-xl text-[11px] transition cursor-pointer flex items-center gap-1 shrink-0 ${statusFilter === 'Lunas' ? 'bg-emerald-600 text-white font-bold shadow-2xs' : 'bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 font-semibold'}">Lunas</button>
    `;
    if (!filterContainer.dataset.listenerBound) {
        filterContainer.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-filter]');
            if (!btn) return;
            setFilter(btn.dataset.filter);
        });
        filterContainer.dataset.listenerBound = '1';
    }

    const transaksiDitampilkan = ambilDataTerfilterTabel();
    const badgeJumlah = document.getElementById('badgeJumlahTransaksi');
    if (badgeJumlah) {
        badgeJumlah.innerText = `${transaksiDitampilkan.length} transaksi`;
    }

    const tabelDesktop = document.getElementById('tabelDataDesktop');
    const tabelMobile = document.getElementById('tabelDataMobile');
    pastikanListenerKartuTransaksi(tabelDesktop);
    pastikanListenerKartuTransaksi(tabelMobile);
    tabelDesktop.innerHTML = '';
    tabelMobile.innerHTML = '';
    perbaruiTombolLihatSemua('btnSemuaTransaksi', 0, 'transaksi');

    if (!sudahSinkronServer) {
        const teks = gagalMuatData ? 'Gagal memuat data. Ketuk Refresh untuk mencoba lagi.' : 'Memuat...';
        if (badgeJumlah) badgeJumlah.innerText = teksBelumAda;
        tabelDesktop.innerHTML = tabelMobile.innerHTML = `<div class="p-6 text-center text-slate-400 italic text-xs">${teks}</div>`;
        return;
    }

    if (transaksiDitampilkan.length === 0) {
        const pesanKosong = kataKunciTabel
            ? `Tidak ada transaksi yang cocok dengan "${escapeHtml(kataKunciTabel)}".`
            : 'Belum ada data transaksi.';
        tabelDesktop.innerHTML = `<div class="p-8 text-center text-slate-400 italic text-xs">${pesanKosong}</div>`;
        tabelMobile.innerHTML = `<div class="p-6 text-center text-slate-400 italic text-xs">${pesanKosong}</div>`;
        return;
    }

    const wrapperKartuDesktop = document.createElement('div');
    wrapperKartuDesktop.className = 'space-y-2.5';

    let daftarTampil = transaksiDitampilkan;
    if (modeBerandaHP() && !kataKunciTabel) {
        daftarTampil = transaksiDitampilkan.slice()
            .sort((a, b) => String(ambilTanggalISO(b.Tanggal)).localeCompare(String(ambilTanggalISO(a.Tanggal))))
            .slice(0, BATAS_RIWAYAT_BERANDA);
        perbaruiTombolLihatSemua('btnSemuaTransaksi', transaksiDitampilkan.length, 'transaksi');
    }

    daftarTampil.forEach(item => {
        wrapperKartuDesktop.insertAdjacentHTML('beforeend', buatMarkupKartuTransaksi(item, true));
        tabelMobile.insertAdjacentHTML('beforeend', buatMarkupKartuTransaksi(item, false));
    });

    tabelDesktop.appendChild(wrapperKartuDesktop);
    updateActionBarMassal();
}

// Global Event Listeners
window.addEventListener('click', (e) => {
    if (!e.target.closest('#settingsBtn') && !e.target.closest('#settingsPopup')) tutupSettingsPopup();
    if (!e.target.closest('#btnMenuAkun') && !e.target.closest('#menuAksiAkun')) {
        document.getElementById('menuAksiAkun').classList.add('hidden');
        document.getElementById('subMenuGantiAkun').classList.add('hidden');
    }
});

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const dialogModal = document.getElementById('modalDialogKustom');
        if (dialogModal && dialogModal.style.display !== 'none') {
            if (resolverDialogKustom) {
                const isConfirm = !document.getElementById('wrapperInputDialogKustom').classList.contains('hidden')
                    ? null
                    : (!document.getElementById('btnBatalDialogKustom').classList.contains('hidden') ? false : undefined);
                tutupDialogKustom(isConfirm);
            }
            return;
        }
        const modalGanti = document.getElementById('modalGantiSandi');
        if (modalGanti && modalGanti.style.display !== 'none') {
            tutupModalGantiSandi();
            return;
        }
        const modalWA = document.getElementById('modalLaporanWA');
        if (modalWA && modalWA.style.display !== 'none') {
            tutupModalLaporanWA();
            return;
        }
        const sheetProfil = document.getElementById('mobileProfilSheet');
        if (sheetProfil && !sheetProfil.classList.contains('hidden')) {
            tutupSheetProfilMobile(true);
            return;
        }
        const modalStok = document.getElementById('modalStokToko');
        if (modalStok && modalStok.style.display !== 'none') {
            tutupModalStok();
            return;
        }
        const modalRestok = document.getElementById('modalRestokBarang');
        if (modalRestok && modalRestok.style.display !== 'none') {
            tutupModalRestokBarang();
            return;
        }
        const modalDirBarang = document.getElementById('modalDirektoriBarang');
        if (modalDirBarang && modalDirBarang.style.display !== 'none') {
            tutupModalDirektoriBarang();
            return;
        }
    }
});

let lebarHPTerakhir = window.innerWidth < 640;
window.addEventListener('resize', () => {
    const sekarangHP = window.innerWidth < 640;
    if (sekarangHP !== lebarHPTerakhir) {
        lebarHPTerakhir = sekarangHP;
        renderApp();
    }
});

window.addEventListener('online', () => {
    if (sesiLoginAktif && sesiLoginAktif.akun && antreanGagalSimpan.length > 0) {
        perbaruiBadgeSinkron('syncing', '⟳ Koneksi kembali...');
        setTimeout(() => {
            cobaSimpanUlangSemua({ otomatis: true });
        }, 600);
    }
});

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (!sesiLoginAktif || !sesiLoginAktif.token) return;
    if (!navigator.onLine) return;
    const selisihMs = Date.now() - (typeof waktuPemuatanTerakhirMs === 'number' ? waktuPemuatanTerakhirMs : 0);
    if (selisihMs <= 60 * 1000) return;
    muatDataDariServer(true);
});

document.addEventListener("DOMContentLoaded", () => {
    perbaruiIndikatorGagalSimpan();

    if (!sesiLoginAktif || !sesiLoginAktif.akun) {
        perbaruiVisibilitasGerbangAuth();
        gantiModeAuth('masuk');
        return;
    }

    perbaruiVisibilitasGerbangAuth();
    document.body.dataset.tab = 'home';
    renderApp();
    muatDataDariServer();

    if (navigator.onLine && antreanGagalSimpan.length > 0) {
        setTimeout(() => cobaSimpanUlangSemua({ otomatis: true }), 800);
    }
});

if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch((err) => {
            console.warn("Registrasi Service Worker gagal:", err);
        });
    });
}
