function normalisasiNamaBarangStok(nama) {
    return String(nama || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function parseAngkaRupiahStok(nilai) {
    const bersih = String(nilai === undefined || nilai === null ? '' : nilai).replace(/[^0-9]/g, '');
    const num = Number(bersih);
    return isNaN(num) ? 0 : Math.max(0, num);
}

function hitungModalItemStok(item) {
    const jml = Math.max(0, Number(item && item.JumlahStok ? item.JumlahStok : 0));
    const harga = Math.max(0, Number(item && item.HargaSatuan ? item.HargaSatuan : 0));
    const totalTersimpan = item && item.TotalNominal !== undefined && item.TotalNominal !== '' && item.TotalNominal !== null
        ? Number(item.TotalNominal)
        : NaN;

    if (!isNaN(totalTersimpan) && totalTersimpan >= 0) {
        return Math.round(totalTersimpan);
    }
    return Math.round(jml * harga);
}

function ambilStokAkunIni() {
    const rawAkun = (Array.isArray(seluruhStok) ? seluruhStok : []).filter(
        item => (String(item.Akun || '').trim() || DEFAULT_AKUN) === akunAktif
    );

    const petaItem = new Map();
    rawAkun.forEach(item => {
        const keyNama = normalisasiNamaBarangStok(item.NamaBarang);
        const key = keyNama || String(item.ID || Math.random());
        const jml = Math.max(0, Number(item.JumlahStok || 0));
        const modal = hitungModalItemStok(item);
        const harga = Math.max(0, Number(item.HargaSatuan || 0));
        const ket = String(item.Keterangan || '').trim();

        if (!petaItem.has(key)) {
            petaItem.set(key, {
                ...item,
                JumlahStok: jml,
                TotalNominal: modal,
                HargaSatuan: jml > 0 && modal > 0 ? Math.round(modal / jml) : harga,
                Keterangan: ket
            });
        } else {
            const existing = petaItem.get(key);
            const stokGabung = existing.JumlahStok + jml;
            const modalGabung = existing.TotalNominal + modal;
            const hargaRata = stokGabung > 0
                ? Math.round(modalGabung / stokGabung)
                : (harga || existing.HargaSatuan);
            let ketGabung = existing.Keterangan;
            if (ket) {
                if (!ketGabung) ketGabung = ket;
                else if (!ketGabung.toLowerCase().includes(ket.toLowerCase())) ketGabung += ' • ' + ket;
            }
            petaItem.set(key, {
                ...existing,
                JumlahStok: stokGabung,
                TotalNominal: modalGabung,
                HargaSatuan: hargaRata,
                Keterangan: ketGabung
            });
        }
    });

    return Array.from(petaItem.values());
}

function ambilRiwayatStokAkunIni() {
    return (Array.isArray(seluruhRiwayatStok) ? seluruhRiwayatStok : []).filter(
        item => (String(item.Akun || '').trim() || DEFAULT_AKUN) === akunAktif
    );
}

function perbaruiAutocompleteBarangDirektori() {
    const datalist = document.getElementById('daftarBarangDirektori');
    if (!datalist) return;

    const daftar = ambilStokAkunIni()
        .slice()
        .sort((a, b) => String(a.NamaBarang || '').localeCompare(String(b.NamaBarang || ''), 'id'));

    datalist.innerHTML = daftar.map(item => {
        const nama = escapeHtml(item.NamaBarang || '');
        const stok = Math.max(0, Number(item.JumlahStok || 0));
        const total = hitungModalItemStok(item);
        const harga = stok > 0 && total > 0
            ? Math.round(total / stok)
            : Math.max(0, Number(item.HargaSatuan || 0));
        const ket = item.Keterangan ? ` • ${escapeHtml(item.Keterangan)}` : '';
        return `<option value="${nama}" label="Stok: ${stok.toLocaleString('id-ID')} • @ Rp ${harga.toLocaleString('id-ID')}${ket}"></option>`;
    }).join('');
}

function cariBarangDirektoriByNama(namaInput) {
    const target = normalisasiNamaBarangStok(namaInput);
    if (!target) return null;
    const daftar = ambilStokAkunIni();
    return daftar.find(item => normalisasiNamaBarangStok(item.NamaBarang) === target) || null;
}

function formatWaktuRiwayatStok(rawWaktu) {
    const str = String(rawWaktu || '').trim();
    if (!str) return '-';
    const tglPart = str.slice(0, 10);
    const jamPart = str.length >= 16 ? str.slice(11, 16) : '';
    const tglFormatted = typeof formatTanggalIndo === 'function' ? formatTanggalIndo(tglPart) : tglPart;
    return jamPart ? `${tglFormatted} • ${jamPart}` : tglFormatted;
}

function buatTanggalHariIniLokal() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function buatTimestampLokalStok(tanggalPilihan = '') {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const tgl = /^\d{4}-\d{2}-\d{2}$/.test(String(tanggalPilihan || '').trim())
        ? String(tanggalPilihan).trim()
        : `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    return `${tgl} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

function ekstrakUrutanIdRiwayat(idRiwayat) {
    const match = String(idRiwayat || '').match(/(\d{10,})/);
    return match ? Number(match[1]) : 0;
}

function bandingkanRiwayatStokTerbaru(a, b) {
    const waktuA = String(a && a.TanggalWaktu ? a.TanggalWaktu : '').trim();
    const waktuB = String(b && b.TanggalWaktu ? b.TanggalWaktu : '').trim();

    if (waktuB !== waktuA) {
        return waktuB.localeCompare(waktuA);
    }

    const idSeqA = ekstrakUrutanIdRiwayat(a && (a.ID_Riwayat || a.ID));
    const idSeqB = ekstrakUrutanIdRiwayat(b && (b.ID_Riwayat || b.ID));
    if (idSeqB !== idSeqA) {
        return idSeqB - idSeqA;
    }

    const rowA = Number(a && a._rowIndex ? a._rowIndex : 0);
    const rowB = Number(b && b._rowIndex ? b._rowIndex : 0);
    if (rowA > 0 && rowB > 0 && rowA !== rowB) {
        return rowA - rowB;
    }

    return 0;
}

function aturPencarianStok(nilai) {
    kataKunciStok = String(nilai || '').trim().toLowerCase();
    const btnReset = document.getElementById('btnResetCariStok');
    if (btnReset) {
        btnReset.classList.toggle('hidden', kataKunciStok.length === 0);
    }
    renderStokToko();
}

function resetPencarianStok() {
    const input = document.getElementById('inputCariStok');
    if (input) input.value = '';
    aturPencarianStok('');
}

function aturPencarianDirektoriBarang(nilai) {
    kataKunciDirektoriBarang = String(nilai || '').trim().toLowerCase();
    const btnReset = document.getElementById('btnResetCariDirektoriBarang');
    if (btnReset) {
        btnReset.classList.toggle('hidden', kataKunciDirektoriBarang.length === 0);
    }
    renderDirektoriBarang();
}

function resetPencarianDirektoriBarang() {
    const input = document.getElementById('inputCariDirektoriBarang');
    if (input) input.value = '';
    aturPencarianDirektoriBarang('');
}

function bukaModalDirektoriBarang() {
    const modal = document.getElementById('modalDirektoriBarang');
    if (!modal) return;
    renderDirektoriBarang();
    modal.style.display = 'flex';
}

function tutupModalDirektoriBarang() {
    const modal = document.getElementById('modalDirektoriBarang');
    if (modal) modal.style.display = 'none';
}

function renderDirektoriBarang() {
    const container = document.getElementById('daftarDirektoriBarang');
    const badgeTotal = document.getElementById('badgeTotalDirektoriBarang');
    const elModalRingkas = document.getElementById('ringkasanModalDirektoriBarang');
    if (!container) return;

    const semuaStokAkun = ambilStokAkunIni();
    let totalNominalSemua = 0;
    let totalUnitSemua = 0;

    semuaStokAkun.forEach(item => {
        totalNominalSemua += hitungModalItemStok(item);
        totalUnitSemua += Math.max(0, Number(item.JumlahStok || 0));
    });

    if (badgeTotal) {
        badgeTotal.innerText = `${semuaStokAkun.length} item`;
    }
    if (elModalRingkas) {
        elModalRingkas.innerText = `Total ${totalUnitSemua.toLocaleString('id-ID')} unit • Modal Rp ${totalNominalSemua.toLocaleString('id-ID')}`;
    }

    const daftarFilter = semuaStokAkun.filter(item => {
        if (!kataKunciDirektoriBarang) return true;
        const nama = String(item.NamaBarang || '').toLowerCase();
        const ket = String(item.Keterangan || '').toLowerCase();
        return nama.includes(kataKunciDirektoriBarang) || ket.includes(kataKunciDirektoriBarang);
    });

    if (daftarFilter.length === 0) {
        const pesanKosong = kataKunciDirektoriBarang
            ? `Barang "${escapeHtml(kataKunciDirektoriBarang)}" tidak ditemukan di direktori.`
            : 'Belum ada item barang di direktori. Klik "+ Barang Baru" untuk menambahkan.';
        container.innerHTML = `<div class="p-6 text-center text-slate-400 italic text-xs bg-slate-50 rounded-2xl border border-slate-200">${pesanKosong}</div>`;
        return;
    }

    container.innerHTML = daftarFilter.map(item => {
        const idAman = escapeHtml(item.ID);
        const namaAman = escapeHtml(item.NamaBarang || 'Tanpa Nama');
        const ketAman = escapeHtml(item.Keterangan || '');
        const jml = Math.max(0, Number(item.JumlahStok || 0));
        const total = hitungModalItemStok(item);
        const harga = jml > 0 && total > 0
            ? Math.round(total / jml)
            : Math.max(0, Number(item.HargaSatuan || 0));

        const badgeStokClass = jml === 0
            ? 'bg-rose-100 text-rose-700'
            : (jml <= 3 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700');

        return `
            <div class="bg-amber-50/70 hover:bg-amber-50 border border-amber-200 rounded-2xl p-3.5 space-y-2.5 transition">
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0 flex-1">
                        <div class="font-bold text-slate-900 text-xs sm:text-sm break-words">${namaAman}</div>
                        <div class="text-[11px] text-slate-600 mt-0.5">
                            @ Rp ${harga.toLocaleString('id-ID')}${ketAman ? ` • ${ketAman}` : ''}
                        </div>
                    </div>
                    <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badgeStokClass} shrink-0">
                        Stok: ${jml.toLocaleString('id-ID')}
                    </span>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-200/70">
                    <div class="min-w-0">
                        <div class="text-[10px] text-amber-900/70 font-medium">Modal Item Saat Ini:</div>
                        <div class="font-extrabold text-xs sm:text-sm text-amber-800 truncate">
                            Rp ${total.toLocaleString('id-ID')}
                        </div>
                    </div>

                    <div class="flex items-center gap-1.5 flex-wrap shrink-0">
                        <button type="button" data-action="restok" data-id="${idAman}" class="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-[11px] font-bold cursor-pointer flex items-center gap-1 shadow-2xs transition" title="Catat penambahan stok masuk">
                            <span>+</span> <span>Tambah Stok</span>
                        </button>
                        <button type="button" data-action="edit-stok" data-id="${idAman}" class="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-semibold cursor-pointer transition" title="Edit detail item barang">
                            ✏️ Edit
                        </button>
                        <button type="button" data-action="hapus-stok" data-id="${idAman}" class="px-2 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold cursor-pointer transition" title="Hapus barang dari direktori">
                            🗑️
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    if (!container.dataset.listenerBound) {
        container.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-action]');
            if (!btn) return;
            const action = btn.dataset.action;
            const id = btn.dataset.id;
            if (action === 'restok') bukaModalRestokBarang(id);
            else if (action === 'edit-stok') bukaModalStok(id);
            else if (action === 'hapus-stok') hapusBarangStok(id);
        });
        container.dataset.listenerBound = '1';
    }
}

function aturModeHargaRestok(mode) {
    const modeValid = mode === 'keseluruhan' ? 'keseluruhan' : 'satuan';
    const inputMode = document.getElementById('inputModeHargaRestok');
    const btnSatuan = document.getElementById('btnModeRestokSatuan');
    const btnKeseluruhan = document.getElementById('btnModeRestokKeseluruhan');
    const labelHarga = document.getElementById('labelInputHargaRestok');

    if (inputMode) inputMode.value = modeValid;

    if (btnSatuan && btnKeseluruhan) {
        if (modeValid === 'satuan') {
            btnSatuan.className = 'py-1.5 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer bg-white text-emerald-800 shadow-2xs';
            btnKeseluruhan.className = 'py-1.5 px-2.5 rounded-lg text-xs font-semibold transition cursor-pointer text-slate-600 hover:text-slate-900';
        } else {
            btnKeseluruhan.className = 'py-1.5 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer bg-white text-emerald-800 shadow-2xs';
            btnSatuan.className = 'py-1.5 px-2.5 rounded-lg text-xs font-semibold transition cursor-pointer text-slate-600 hover:text-slate-900';
        }
    }

    if (labelHarga) {
        labelHarga.innerText = modeValid === 'keseluruhan'
            ? 'Nominal Belanja Tambahan (Rp)'
            : 'Harga Modal Satuan (Rp)';
    }

    hitungPreviewRestok();
}

function hitungKalkulasiFormRestok() {
    const jmlEl = document.getElementById('inputJumlahTambahRestok');
    const hargaEl = document.getElementById('inputHargaRestok');
    const modeEl = document.getElementById('inputModeHargaRestok');

    const jumlahTambah = Math.max(0, Math.round(Number(jmlEl ? jmlEl.value : 0)));
    const nilaiInput = parseAngkaRupiahStok(hargaEl ? hargaEl.value : 0);
    const mode = modeEl && modeEl.value === 'keseluruhan' ? 'keseluruhan' : 'satuan';

    let hargaSatuan = 0;
    let totalNominalTambah = 0;

    if (mode === 'keseluruhan') {
        totalNominalTambah = nilaiInput;
        hargaSatuan = jumlahTambah > 0 ? Math.round(totalNominalTambah / jumlahTambah) : 0;
    } else {
        hargaSatuan = nilaiInput;
        totalNominalTambah = Math.round(jumlahTambah * hargaSatuan);
    }

    return { jumlahTambah, mode, hargaSatuan, totalNominalTambah };
}

function hitungPreviewRestok() {
    const idBarang = (document.getElementById('inputHiddenIdBarangRestok')?.value || '').trim();
    const barang = ambilStokAkunIni().find(b => String(b.ID).trim() === idBarang);
    const stokLama = barang ? Math.max(0, Number(barang.JumlahStok || 0)) : 0;

    const { jumlahTambah, hargaSatuan, totalNominalTambah } = hitungKalkulasiFormRestok();
    const stokSesudah = stokLama + jumlahTambah;

    const elStokSesudah = document.getElementById('previewStokSesudahRestok');
    const elHargaSatuan = document.getElementById('previewHargaSatuanRestok');
    const elTotalTambah = document.getElementById('previewTotalNominalRestok');

    if (elStokSesudah) elStokSesudah.innerText = `${stokSesudah.toLocaleString('id-ID')} unit`;
    if (elHargaSatuan) elHargaSatuan.innerText = `Rp ${hargaSatuan.toLocaleString('id-ID')}`;
    if (elTotalTambah) elTotalTambah.innerText = `Rp ${totalNominalTambah.toLocaleString('id-ID')}`;
}

function bukaModalRestokBarang(idStok) {
    const barang = ambilStokAkunIni().find(b => String(b.ID).trim() === String(idStok).trim());
    if (!barang) return;

    const modal = document.getElementById('modalRestokBarang');
    const inputId = document.getElementById('inputHiddenIdBarangRestok');
    const elNama = document.getElementById('infoNamaBarangRestok');
    const elStokSaatIni = document.getElementById('infoStokSaatIniRestok');
    const inputTanggal = document.getElementById('inputTanggalRestok');
    const inputJml = document.getElementById('inputJumlahTambahRestok');
    const inputHarga = document.getElementById('inputHargaRestok');
    const inputKet = document.getElementById('inputKeteranganRestok');

    if (!modal) return;

    const stokLama = Math.max(0, Number(barang.JumlahStok || 0));
    const modalLama = hitungModalItemStok(barang);
    const hargaDefault = stokLama > 0 && modalLama > 0
        ? Math.round(modalLama / stokLama)
        : Math.max(0, Number(barang.HargaSatuan || 0));

    if (inputId) inputId.value = barang.ID;
    if (elNama) elNama.innerText = barang.NamaBarang || 'Tanpa Nama';
    if (elStokSaatIni) elStokSaatIni.innerText = `Stok saat ini: ${stokLama.toLocaleString('id-ID')}${barang.Keterangan ? ` (${barang.Keterangan})` : ''}`;
    if (inputTanggal) inputTanggal.value = buatTanggalHariIniLokal();
    if (inputJml) inputJml.value = '';
    if (inputKet) inputKet.value = '';

    aturModeHargaRestok('satuan');
    if (inputHarga) {
        inputHarga.value = hargaDefault > 0 ? `Rp ${hargaDefault.toLocaleString('id-ID')}` : '';
    }

    hitungPreviewRestok();
    modal.style.display = 'flex';
    setTimeout(() => {
        if (inputJml) inputJml.focus();
    }, 50);
}

function tutupModalRestokBarang() {
    const modal = document.getElementById('modalRestokBarang');
    if (modal) modal.style.display = 'none';
}

async function simpanTambahStokMasuk(event) {
    event.preventDefault();
    const idBarang = (document.getElementById('inputHiddenIdBarangRestok')?.value || '').trim();
    const tanggalRestok = (document.getElementById('inputTanggalRestok')?.value || '').trim();
    const keterangan = (document.getElementById('inputKeteranganRestok')?.value || '').trim();
    const { jumlahTambah, hargaSatuan, totalNominalTambah } = hitungKalkulasiFormRestok();

    if (!idBarang || jumlahTambah <= 0) {
        await tampilkanAlert('Jumlah penambahan stok harus lebih dari 0.', 'Input Tidak Valid', '⚠️');
        return;
    }

    const idx = seluruhStok.findIndex(b => String(b.ID).trim() === idBarang);
    if (idx === -1) return;

    const item = seluruhStok[idx];
    const stokLama = Math.max(0, Number(item.JumlahStok || 0));
    const modalLama = hitungModalItemStok(item);
    const stokSesudah = stokLama + jumlahTambah;
    const totalModalSesudah = modalLama + totalNominalTambah;
    const hargaSatuanRata = stokSesudah > 0 ? Math.round(totalModalSesudah / stokSesudah) : hargaSatuan;
    const idRiwayat = 'RSTK-' + Date.now();
    const tanggalWaktu = buatTimestampLokalStok(tanggalRestok);
    const snapBefore = ambilSnapshotState();

    seluruhStok[idx] = {
        ...item,
        JumlahStok: stokSesudah,
        HargaSatuan: hargaSatuanRata,
        TotalNominal: totalModalSesudah
    };

    seluruhRiwayatStok.unshift({
        ID_Riwayat: idRiwayat,
        ID_Barang: idBarang,
        NamaBarang: item.NamaBarang,
        JumlahTambah: jumlahTambah,
        StokSesudah: stokSesudah,
        HargaSatuan: hargaSatuan,
        TotalNominal: totalNominalTambah,
        Keterangan: keterangan || 'Restok barang',
        Akun: akunAktif,
        TanggalWaktu: tanggalWaktu
    });

    tutupModalRestokBarang();
    renderStokToko();
    renderDirektoriBarang();

    await kirimPostMutasi(
        {
            action: 'tambahRiwayatStok',
            id: idBarang,
            idRiwayat: idRiwayat,
            akun: akunAktif,
            namaBarang: item.NamaBarang,
            jumlahTambah: jumlahTambah,
            hargaSatuan: hargaSatuan,
            totalNominalTambah: totalNominalTambah,
            keterangan: keterangan,
            tanggalWaktu: tanggalWaktu
        },
        snapBefore,
        'Gagal menyimpan penambahan stok dan riwayatnya.'
    );
}

function aturModeHargaStok(mode) {
    const modeValid = mode === 'keseluruhan' ? 'keseluruhan' : 'satuan';
    const inputMode = document.getElementById('inputModeHargaStok');
    const btnSatuan = document.getElementById('btnModeHargaSatuan');
    const btnKeseluruhan = document.getElementById('btnModeHargaKeseluruhan');
    const labelHarga = document.getElementById('labelInputHargaStok');

    if (inputMode) inputMode.value = modeValid;

    if (btnSatuan && btnKeseluruhan) {
        if (modeValid === 'satuan') {
            btnSatuan.className = 'py-1.5 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer bg-white text-amber-800 shadow-2xs';
            btnKeseluruhan.className = 'py-1.5 px-2.5 rounded-lg text-xs font-semibold transition cursor-pointer text-slate-600 hover:text-slate-900';
        } else {
            btnKeseluruhan.className = 'py-1.5 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer bg-white text-amber-800 shadow-2xs';
            btnSatuan.className = 'py-1.5 px-2.5 rounded-lg text-xs font-semibold transition cursor-pointer text-slate-600 hover:text-slate-900';
        }
    }

    if (labelHarga) {
        labelHarga.innerText = modeValid === 'keseluruhan'
            ? 'Harga Keseluruhan (Rp)'
            : 'Harga Satuan (Rp)';
    }

    hitungPreviewTotalStok();
}

function hitungKalkulasiFormStok() {
    const jmlEl = document.getElementById('inputJumlahStok');
    const hargaEl = document.getElementById('inputHargaSatuanStok');
    const modeEl = document.getElementById('inputModeHargaStok');

    const jumlah = Math.max(0, Math.round(Number(jmlEl ? jmlEl.value : 0)));
    const nilaiInput = parseAngkaRupiahStok(hargaEl ? hargaEl.value : 0);
    const mode = modeEl && modeEl.value === 'keseluruhan' ? 'keseluruhan' : 'satuan';

    let hargaSatuan = 0;
    let totalNominal = 0;

    if (mode === 'keseluruhan') {
        totalNominal = nilaiInput;
        hargaSatuan = jumlah > 0 ? Math.round(totalNominal / jumlah) : 0;
    } else {
        hargaSatuan = nilaiInput;
        totalNominal = Math.round(jumlah * hargaSatuan);
    }

    return { jumlah, mode, hargaSatuan, totalNominal };
}

function hitungPreviewTotalStok() {
    const previewSatuanEl = document.getElementById('previewHargaSatuanStok');
    const previewTotalEl = document.getElementById('previewTotalNominalStok');
    if (!previewTotalEl) return;

    const { hargaSatuan, totalNominal } = hitungKalkulasiFormStok();

    if (previewSatuanEl) {
        previewSatuanEl.innerText = `Rp ${hargaSatuan.toLocaleString('id-ID')}`;
    }
    previewTotalEl.innerText = `Rp ${totalNominal.toLocaleString('id-ID')}`;
}

function bukaModalStok(idStok = null) {
    const modal = document.getElementById('modalStokToko');
    const judul = document.getElementById('judulModalStok');
    const inputId = document.getElementById('inputHiddenIdStok');
    const wrapperTgl = document.getElementById('wrapperTanggalTambahStokBaru');
    const inputTgl = document.getElementById('inputTanggalTambahStokBaru');
    const inputNama = document.getElementById('inputNamaBarangStok');
    const inputJml = document.getElementById('inputJumlahStok');
    const inputHarga = document.getElementById('inputHargaSatuanStok');
    const inputKet = document.getElementById('inputKeteranganStok');
    const btnSubmit = document.getElementById('btnSubmitStok');

    if (!modal) return;

    if (idStok) {
        const barang = ambilStokAkunIni().find(b => String(b.ID).trim() === String(idStok).trim());
        if (!barang) return;

        const jmlNum = Math.max(0, Number(barang.JumlahStok || 0));
        const hargaNum = Math.max(0, Number(barang.HargaSatuan || 0));
        const totalNum = hitungModalItemStok(barang);

        if (judul) judul.innerText = '✏️ Edit Item Barang';
        if (btnSubmit) btnSubmit.innerText = 'Simpan Perubahan';
        if (inputId) inputId.value = barang.ID;
        if (wrapperTgl) wrapperTgl.classList.add('hidden');
        if (inputNama) inputNama.value = barang.NamaBarang || '';
        if (inputJml) inputJml.value = jmlNum;
        if (inputKet) inputKet.value = barang.Keterangan || '';

        const isModeKeseluruhan = jmlNum > 0 && totalNum > 0 && (jmlNum * hargaNum !== totalNum);
        if (isModeKeseluruhan) {
            aturModeHargaStok('keseluruhan');
            if (inputHarga) inputHarga.value = `Rp ${totalNum.toLocaleString('id-ID')}`;
        } else {
            aturModeHargaStok('satuan');
            if (inputHarga) inputHarga.value = hargaNum > 0 ? `Rp ${hargaNum.toLocaleString('id-ID')}` : '';
        }
    } else {
        if (judul) judul.innerText = '📦 Tambah Barang / Stok Masuk';
        if (btnSubmit) btnSubmit.innerText = 'Simpan Barang';
        if (inputId) inputId.value = '';
        if (wrapperTgl) wrapperTgl.classList.remove('hidden');
        if (inputTgl) inputTgl.value = buatTanggalHariIniLokal();
        if (inputNama) inputNama.value = '';
        if (inputJml) inputJml.value = '';
        if (inputHarga) inputHarga.value = '';
        if (inputKet) inputKet.value = '';
        aturModeHargaStok('satuan');
    }

    hitungPreviewTotalStok();
    modal.style.display = 'flex';
    setTimeout(() => {
        if (inputNama) inputNama.focus();
    }, 50);
}

function tutupModalStok() {
    const modal = document.getElementById('modalStokToko');
    if (modal) modal.style.display = 'none';
}

async function simpanDataStok(event) {
    event.preventDefault();
    const idEdit = (document.getElementById('inputHiddenIdStok')?.value || '').trim();
    const tanggalInput = (document.getElementById('inputTanggalTambahStokBaru')?.value || '').trim();
    const namaBarang = (document.getElementById('inputNamaBarangStok')?.value || '').trim();
    const keterangan = (document.getElementById('inputKeteranganStok')?.value || '').trim();
    const { jumlah: jumlahStok, hargaSatuan, totalNominal } = hitungKalkulasiFormStok();

    if (!namaBarang) {
        await tampilkanAlert('Nama barang wajib diisi.', 'Data Belum Lengkap', '⚠️');
        return;
    }

    const snapBefore = ambilSnapshotState();
    const needleNama = normalisasiNamaBarangStok(namaBarang);

    if (idEdit) {
        const idx = seluruhStok.findIndex(b => String(b.ID).trim() === idEdit);
        const dupIdx = seluruhStok.findIndex(
            (b, i) => i !== idx &&
                (String(b.Akun || '').trim() || DEFAULT_AKUN) === akunAktif &&
                normalisasiNamaBarangStok(b.NamaBarang) === needleNama
        );

        if (idx !== -1 && dupIdx !== -1) {
            const targetItem = seluruhStok[dupIdx];
            const stokLama = Math.max(0, Number(targetItem.JumlahStok || 0));
            const modalLama = hitungModalItemStok(targetItem);
            const stokGabung = stokLama + jumlahStok;
            const modalGabung = modalLama + totalNominal;
            const hargaRata = stokGabung > 0 ? Math.round(modalGabung / stokGabung) : hargaSatuan;
            let ketGabung = String(targetItem.Keterangan || '').trim();
            if (keterangan) {
                if (!ketGabung) ketGabung = keterangan;
                else if (!ketGabung.toLowerCase().includes(keterangan.toLowerCase())) ketGabung += ' • ' + keterangan;
            }

            seluruhStok[dupIdx] = {
                ...targetItem,
                JumlahStok: stokGabung,
                HargaSatuan: hargaRata,
                TotalNominal: modalGabung,
                Keterangan: ketGabung
            };
            seluruhStok.splice(idx, 1);
        } else if (idx !== -1) {
            seluruhStok[idx] = {
                ...seluruhStok[idx],
                NamaBarang: namaBarang,
                JumlahStok: jumlahStok,
                HargaSatuan: hargaSatuan,
                TotalNominal: totalNominal,
                Keterangan: keterangan
            };
        }

        tutupModalStok();
        renderStokToko();
        renderDirektoriBarang();

        await kirimPostMutasi(
            {
                action: 'editStok',
                id: idEdit,
                akun: akunAktif,
                namaBarang,
                jumlahStok,
                hargaSatuan,
                totalNominal,
                keterangan
            },
            snapBefore,
            'Gagal memperbarui data barang stok.'
        );
    } else {
        const idRiwayat = 'RSTK-' + Date.now();
        const tanggalWaktu = buatTimestampLokalStok(tanggalInput);

        const idxEksisting = seluruhStok.findIndex(
            b => (String(b.Akun || '').trim() || DEFAULT_AKUN) === akunAktif &&
                 normalisasiNamaBarangStok(b.NamaBarang) === needleNama
        );

        if (idxEksisting !== -1) {
            const existing = seluruhStok[idxEksisting];
            const stokLama = Math.max(0, Number(existing.JumlahStok || 0));
            const modalLama = hitungModalItemStok(existing);
            const stokSesudah = stokLama + jumlahStok;
            const totalModalSesudah = modalLama + totalNominal;
            const hargaSatuanRata = stokSesudah > 0 ? Math.round(totalModalSesudah / stokSesudah) : hargaSatuan;
            let ketGabung = String(existing.Keterangan || '').trim();
            if (keterangan) {
                if (!ketGabung) ketGabung = keterangan;
                else if (!ketGabung.toLowerCase().includes(keterangan.toLowerCase())) ketGabung += ' • ' + keterangan;
            }

            seluruhStok[idxEksisting] = {
                ...existing,
                JumlahStok: stokSesudah,
                HargaSatuan: hargaSatuanRata,
                TotalNominal: totalModalSesudah,
                Keterangan: ketGabung
            };

            if (jumlahStok > 0) {
                seluruhRiwayatStok.unshift({
                    ID_Riwayat: idRiwayat,
                    ID_Barang: existing.ID,
                    NamaBarang: existing.NamaBarang || namaBarang,
                    JumlahTambah: jumlahStok,
                    StokSesudah: stokSesudah,
                    HargaSatuan: hargaSatuan,
                    TotalNominal: totalNominal,
                    Keterangan: keterangan || 'Restok / penambahan stok',
                    Akun: akunAktif,
                    TanggalWaktu: tanggalWaktu
                });
            }

            tutupModalStok();
            renderStokToko();
            renderDirektoriBarang();

            await kirimPostMutasi(
                {
                    action: 'tambahStok',
                    id: existing.ID,
                    idRiwayat: idRiwayat,
                    akun: akunAktif,
                    namaBarang: existing.NamaBarang || namaBarang,
                    jumlahStok,
                    hargaSatuan,
                    totalNominal,
                    keterangan,
                    tanggalWaktu
                },
                snapBefore,
                'Gagal menggabungkan stok ke barang yang sudah ada.'
            );
            return;
        }

        const newId = 'STK-' + Date.now();
        seluruhStok.push({
            ID: newId,
            NamaBarang: namaBarang,
            JumlahStok: jumlahStok,
            HargaSatuan: hargaSatuan,
            TotalNominal: totalNominal,
            Keterangan: keterangan,
            Akun: akunAktif
        });

        if (jumlahStok > 0) {
            seluruhRiwayatStok.unshift({
                ID_Riwayat: idRiwayat,
                ID_Barang: newId,
                NamaBarang: namaBarang,
                JumlahTambah: jumlahStok,
                StokSesudah: jumlahStok,
                HargaSatuan: hargaSatuan,
                TotalNominal: totalNominal,
                Keterangan: keterangan || 'Barang baru',
                Akun: akunAktif,
                TanggalWaktu: tanggalWaktu
            });
        }

        tutupModalStok();
        renderStokToko();
        renderDirektoriBarang();

        await kirimPostMutasi(
            {
                action: 'tambahStok',
                id: newId,
                idRiwayat: idRiwayat,
                akun: akunAktif,
                namaBarang,
                jumlahStok,
                hargaSatuan,
                totalNominal,
                keterangan,
                tanggalWaktu
            },
            snapBefore,
            'Gagal menyimpan barang stok baru.'
        );
    }
}

async function hapusRiwayatStokItem(idRiwayat) {
    const yakin = await tampilkanConfirm(
        'Hapus catatan riwayat penambahan stok ini? (Stok item di Direktori Barang tidak ikut berubah)',
        {
            judul: 'Hapus Catatan Riwayat',
            ikon: '🗑️',
            teksOk: 'Ya, Hapus',
            bahaya: true
        }
    );
    if (!yakin) return;

    const snapBefore = ambilSnapshotState();
    seluruhRiwayatStok = seluruhRiwayatStok.filter(
        r => String(r.ID_Riwayat || r.id || '').trim() !== String(idRiwayat).trim()
    );
    renderStokToko();

    await kirimPostMutasi(
        {
            action: 'hapusRiwayatStok',
            idRiwayat: idRiwayat,
            akun: akunAktif
        },
        snapBefore,
        'Gagal menghapus catatan riwayat stok.'
    );
}

async function hapusBarangStok(idStok) {
    const barang = ambilStokAkunIni().find(b => String(b.ID).trim() === String(idStok).trim());
    const nama = barang ? barang.NamaBarang : 'barang ini';

    const yakin = await tampilkanConfirm(
        `Hapus "${nama}" dari Direktori Barang?`,
        {
            judul: 'Hapus Item Barang',
            ikon: '🗑️',
            teksOk: 'Ya, Hapus',
            bahaya: true
        }
    );
    if (!yakin) return;

    const snapBefore = ambilSnapshotState();
    const needleNama = barang ? normalisasiNamaBarangStok(barang.NamaBarang) : '';
    seluruhStok = seluruhStok.filter(b => {
        const matchId = String(b.ID).trim() === String(idStok).trim();
        const matchNamaAkun = needleNama &&
            (String(b.Akun || '').trim() || DEFAULT_AKUN) === akunAktif &&
            normalisasiNamaBarangStok(b.NamaBarang) === needleNama;
        return !matchId && !matchNamaAkun;
    });
    renderStokToko();
    renderDirektoriBarang();

    await kirimPostMutasi(
        {
            action: 'hapusStok',
            id: idStok,
            akun: akunAktif
        },
        snapBefore,
        'Gagal menghapus barang stok dari Google Sheets.'
    );
}

function renderStokToko() {
    perbaruiAutocompleteBarangDirektori();

    const container = document.getElementById('daftarStokToko');
    const elTotalNominal = document.getElementById('valTotalNominalStok');
    const elTotalUnit = document.getElementById('valTotalUnitStok');
    const elTotalJenis = document.getElementById('valTotalJenisStok');
    const elBadgeJenis = document.getElementById('badgeJumlahJenisStok');
    const elBadgeRiwayat = document.getElementById('badgeJumlahRiwayatStok');
    if (!container) return;

    perbaruiTombolLihatSemua('btnSemuaStok', 0, 'catatan');
    if (!sudahSinkronServer) {
        const teks = gagalMuatData ? 'Gagal memuat' : 'Memuat...';
        [elTotalNominal, elTotalUnit, elTotalJenis, elBadgeJenis, elBadgeRiwayat].forEach(el => { if (el) el.innerText = teks; });
        container.innerHTML = `<div class="p-4 text-center text-slate-400 italic text-xs">${teks}</div>`;
        return;
    }

    const semuaStokAkun = ambilStokAkunIni();
    let totalNominalSemua = 0;
    let totalUnitSemua = 0;

    semuaStokAkun.forEach(item => {
        const jml = Math.max(0, Number(item.JumlahStok || 0));
        const total = hitungModalItemStok(item);
        totalNominalSemua += total;
        totalUnitSemua += jml;
    });

    if (elTotalNominal) elTotalNominal.innerText = `Rp ${totalNominalSemua.toLocaleString('id-ID')}`;
    if (elTotalUnit) elTotalUnit.innerText = `${totalUnitSemua.toLocaleString('id-ID')} unit`;
    if (elTotalJenis) elTotalJenis.innerText = `${semuaStokAkun.length.toLocaleString('id-ID')} jenis item`;
    if (elBadgeJenis) elBadgeJenis.innerText = `${semuaStokAkun.length} item`;

    const semuaRiwayat = ambilRiwayatStokAkunIni().slice().sort(bandingkanRiwayatStokTerbaru);

    if (elBadgeRiwayat) {
        elBadgeRiwayat.innerText = `${semuaRiwayat.length} catatan`;
    }

    const riwayatDitampilkan = semuaRiwayat.filter(item => {
        if (!kataKunciStok) return true;
        const nama = String(item.NamaBarang || '').toLowerCase();
        const ket = String(item.Keterangan || '').toLowerCase();
        const tgl = String(item.TanggalWaktu || '').toLowerCase();
        return nama.includes(kataKunciStok) || ket.includes(kataKunciStok) || tgl.includes(kataKunciStok);
    });

    if (riwayatDitampilkan.length === 0) {
        const pesanKosong = kataKunciStok
            ? `Riwayat "${escapeHtml(kataKunciStok)}" tidak ditemukan.`
            : 'Belum ada riwayat penambahan stok. Klik "+ Barang" atau "Direktori Barang" untuk mulai mencatat.';
        container.innerHTML = `<div class="p-4 text-center text-slate-400 italic text-xs bg-slate-50 rounded-xl border border-slate-100">${pesanKosong}</div>`;
        return;
    }

    let riwayatTampil = riwayatDitampilkan;
    if (modeBerandaHP() && !kataKunciStok) {
        riwayatTampil = riwayatDitampilkan.slice(0, BATAS_RIWAYAT_BERANDA);
        perbaruiTombolLihatSemua('btnSemuaStok', riwayatDitampilkan.length, 'riwayat stok');
    }

    container.innerHTML = riwayatTampil.map((item, idx) => {
        const idRiwayatAman = escapeHtml(item.ID_Riwayat || item.ID || '');
        const idBarangAman = escapeHtml(item.ID_Barang || '');
        const namaAman = escapeHtml(item.NamaBarang || 'Tanpa Nama');
        const ketAman = escapeHtml(item.Keterangan || '');
        const jmlTambah = Math.max(0, Number(item.JumlahTambah || 0));
        const stokSesudah = Math.max(0, Number(item.StokSesudah || 0));
        const total = Math.max(0, Number(item.TotalNominal || 0));
        const harga = Math.max(0, Number(item.HargaSatuan || 0));
        const waktuLabel = escapeHtml(formatWaktuRiwayatStok(item.TanggalWaktu));

        const barangTerhubung = semuaStokAkun.find(b =>
            String(b.ID).trim() === String(item.ID_Barang || '').trim() ||
            normalisasiNamaBarangStok(b.NamaBarang) === normalisasiNamaBarangStok(item.NamaBarang)
        );
        const idTargetRestok = barangTerhubung ? escapeHtml(barangTerhubung.ID) : idBarangAman;
        const badgeTerbaru = idx === 0 && !kataKunciStok
            ? `<span class="px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase tracking-wide bg-blue-100 text-blue-700 shrink-0">Terbaru</span>`
            : '';

        return `
            <div class="bg-amber-50/70 hover:bg-amber-50 border border-amber-200 rounded-2xl p-3 space-y-2 transition">
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5 min-w-0">
                            <span class="font-bold text-slate-900 text-xs sm:text-sm truncate" title="${namaAman}">${namaAman}</span>
                            ${badgeTerbaru}
                        </div>
                        <div class="text-[10px] text-slate-500 mt-0.5 tabular-nums">${waktuLabel}</div>
                    </div>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 shrink-0 tabular-nums">
                        +${jmlTambah.toLocaleString('id-ID')} unit
                    </span>
                </div>

                <div class="text-[11px] text-slate-600 tabular-nums">
                    @ Rp ${harga.toLocaleString('id-ID')} • Stok jadi: <strong>${stokSesudah.toLocaleString('id-ID')}</strong>${ketAman ? ` • ${ketAman}` : ''}
                </div>

                <div class="flex items-center justify-between gap-2 pt-1.5 border-t border-amber-200/70">
                    <div class="min-w-0">
                        <div class="text-[10px] text-amber-900/70 font-medium">Nominal Masuk:</div>
                        <div class="font-extrabold text-xs text-amber-800 truncate tabular-nums">
                            Rp ${total.toLocaleString('id-ID')}
                        </div>
                    </div>

                    <div class="flex items-center gap-1 shrink-0">
                        ${barangTerhubung ? `<button type="button" data-action="restok" data-id="${idTargetRestok}" class="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold cursor-pointer" title="Tambah stok lagi untuk barang ini">+ Stok</button>` : ''}
                        ${idRiwayatAman ? `<button type="button" data-action="hapus-riwayat-stok" data-id="${idRiwayatAman}" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold cursor-pointer" title="Hapus catatan riwayat ini">✕</button>` : ''}
                    </div>
                </div>
            </div>
        `;
    }).join('');

    if (!container.dataset.listenerBound) {
        container.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-action]');
            if (!btn) return;
            const action = btn.dataset.action;
            const id = btn.dataset.id;
            if (action === 'restok') bukaModalRestokBarang(id);
            else if (action === 'hapus-riwayat-stok') hapusRiwayatStokItem(id);
        });
        container.dataset.listenerBound = '1';
    }
}

async function salinRekapStokWA() {
    const daftar = ambilStokAkunIni();
    if (daftar.length === 0) {
        await tampilkanAlert('Belum ada data barang stok untuk disalin.', 'Stok Kosong', '📦');
        return;
    }

    let totalSemua = 0;
    let totalUnit = 0;
    const baris = daftar.map((item, idx) => {
        const jml = Math.max(0, Number(item.JumlahStok || 0));
        const total = hitungModalItemStok(item);
        const harga = jml > 0 && total > 0
            ? Math.round(total / jml)
            : Math.max(0, Number(item.HargaSatuan || 0));
        totalSemua += total;
        totalUnit += jml;
        const ket = item.Keterangan ? ` (${item.Keterangan})` : '';
        return `${idx + 1}. *${item.NamaBarang}*${ket}
   Stok: ${jml.toLocaleString('id-ID')} × Rp ${harga.toLocaleString('id-ID')} = Modal: *Rp ${total.toLocaleString('id-ID')}*`;
    });

    const teks = [
        `📦 *REKAP STOK & MODAL TOKO*`,
        `Akun: *${akunAktif}*`,
        `Tanggal: ${formatTanggalIndo(new Date().toISOString().slice(0, 10))}`,
        ``,
        ...baris,
        ``,
        `Jumlah Jenis Item: *${daftar.length.toLocaleString('id-ID')} item*`,
        `Total Jumlah Barang: *${totalUnit.toLocaleString('id-ID')} unit*`,
        `Total Nominal Modal: *Rp ${totalSemua.toLocaleString('id-ID')}*`
    ].join('\n');

    try {
        await navigator.clipboard.writeText(teks);
        await tampilkanAlert('Rekap stok & modal toko berhasil disalin ke clipboard!', 'Tersalin', '✅');
    } catch (err) {
        await tampilkanAlert(teks, 'Salin Manual Rekap Stok', '📋');
    }
}

Object.assign(window, {
    normalisasiNamaBarangStok,
    perbaruiAutocompleteBarangDirektori,
    cariBarangDirektoriByNama,
    aturPencarianStok,
    resetPencarianStok,
    aturPencarianDirektoriBarang,
    resetPencarianDirektoriBarang,
    bukaModalDirektoriBarang,
    tutupModalDirektoriBarang,
    renderDirektoriBarang,
    aturModeHargaRestok,
    hitungPreviewRestok,
    bukaModalRestokBarang,
    tutupModalRestokBarang,
    simpanTambahStokMasuk,
    bukaModalStok,
    tutupModalStok,
    aturModeHargaStok,
    hitungPreviewTotalStok,
    simpanDataStok,
    hapusRiwayatStokItem,
    hapusBarangStok,
    renderStokToko,
    salinRekapStokWA
});
