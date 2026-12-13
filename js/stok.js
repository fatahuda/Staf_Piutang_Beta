function escapeHtmlStok(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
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
    return (Array.isArray(seluruhStok) ? seluruhStok : []).filter(
        item => (String(item.Akun || '').trim() || DEFAULT_AKUN) === akunAktif
    );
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

        judul.innerText = '✏️ Edit Barang Stok';
        btnSubmit.innerText = 'Simpan Perubahan';
        inputId.value = barang.ID;
        inputNama.value = barang.NamaBarang || '';
        inputJml.value = jmlNum;
        inputKet.value = barang.Keterangan || '';

        // Jika total tersimpan bukan hasil perkalian bulat langsung, buka dalam mode keseluruhan agar nominal modal tetap presisi
        const isModeKeseluruhan = jmlNum > 0 && totalNum > 0 && (jmlNum * hargaNum !== totalNum);
        if (isModeKeseluruhan) {
            aturModeHargaStok('keseluruhan');
            inputHarga.value = `Rp ${totalNum.toLocaleString('id-ID')}`;
        } else {
            aturModeHargaStok('satuan');
            inputHarga.value = hargaNum > 0 ? `Rp ${hargaNum.toLocaleString('id-ID')}` : '';
        }
    } else {
        judul.innerText = '📦 Tambah Barang Stok';
        btnSubmit.innerText = 'Simpan Barang';
        inputId.value = '';
        inputNama.value = '';
        inputJml.value = '';
        inputHarga.value = '';
        inputKet.value = '';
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
    const idEdit = document.getElementById('inputHiddenIdStok').value.trim();
    const namaBarang = document.getElementById('inputNamaBarangStok').value.trim();
    const keterangan = document.getElementById('inputKeteranganStok').value.trim();
    const { jumlah: jumlahStok, hargaSatuan, totalNominal } = hitungKalkulasiFormStok();

    if (!namaBarang) {
        await tampilkanAlert('Nama barang wajib diisi.', 'Data Belum Lengkap', '⚠️');
        return;
    }

    const snapBefore = ambilSnapshotState();

    if (idEdit) {
        const idx = seluruhStok.findIndex(b => String(b.ID).trim() === idEdit);
        if (idx !== -1) {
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
        tutupModalStok();
        renderStokToko();

        await kirimPostMutasi(
            {
                action: 'tambahStok',
                id: newId,
                akun: akunAktif,
                namaBarang,
                jumlahStok,
                hargaSatuan,
                totalNominal,
                keterangan
            },
            snapBefore,
            'Gagal menyimpan barang stok baru.'
        );
    }
}

async function ubahJumlahStokCepat(idStok, delta) {
    const idx = seluruhStok.findIndex(b => String(b.ID).trim() === String(idStok).trim());
    if (idx === -1) return;

    const item = seluruhStok[idx];
    const stokLama = Math.max(0, Number(item.JumlahStok || 0));
    const stokBaru = Math.max(0, stokLama + delta);
    if (stokBaru === stokLama) return;

    const modalLama = hitungModalItemStok(item);
    const hargaSatuanEfektif = stokLama > 0 && modalLama > 0
        ? (modalLama / stokLama)
        : Math.max(0, Number(item.HargaSatuan || 0));
    const totalBaru = stokBaru === 0 ? 0 : Math.round(stokBaru * hargaSatuanEfektif);
    const snapBefore = ambilSnapshotState();

    seluruhStok[idx] = {
        ...item,
        JumlahStok: stokBaru,
        TotalNominal: totalBaru
    };
    renderStokToko();

    await kirimPostMutasi(
        {
            action: 'sesuaikanStok',
            id: idStok,
            akun: akunAktif,
            delta: delta,
            jumlahStokBaru: stokBaru,
            totalNominalBaru: totalBaru
        },
        snapBefore,
        'Gagal menyesuaikan jumlah stok barang.'
    );
}

async function hapusBarangStok(idStok) {
    const barang = ambilStokAkunIni().find(b => String(b.ID).trim() === String(idStok).trim());
    const nama = barang ? barang.NamaBarang : 'barang ini';

    const yakin = await tampilkanConfirm(
        `Hapus "${nama}" dari daftar stok toko?`,
        {
            judul: 'Hapus Barang Stok',
            ikon: '🗑️',
            teksOk: 'Ya, Hapus',
            bahaya: true
        }
    );
    if (!yakin) return;

    const snapBefore = ambilSnapshotState();
    seluruhStok = seluruhStok.filter(b => String(b.ID).trim() !== String(idStok).trim());
    renderStokToko();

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
    const container = document.getElementById('daftarStokToko');
    const elTotalNominal = document.getElementById('valTotalNominalStok');
    const elTotalUnit = document.getElementById('valTotalUnitStok');
    const elTotalJenis = document.getElementById('valTotalJenisStok');
    const elBadgeJenis = document.getElementById('badgeJumlahJenisStok');
    if (!container) return;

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

    const stokDitampilkan = semuaStokAkun.filter(item => {
        if (!kataKunciStok) return true;
        const nama = String(item.NamaBarang || '').toLowerCase();
        const ket = String(item.Keterangan || '').toLowerCase();
        return nama.includes(kataKunciStok) || ket.includes(kataKunciStok);
    });

    if (stokDitampilkan.length === 0) {
        const pesanKosong = kataKunciStok
            ? `Barang "${escapeHtmlStok(kataKunciStok)}" tidak ditemukan.`
            : 'Belum ada barang stok tercatat.';
        container.innerHTML = `<div class="p-4 text-center text-slate-400 italic text-xs bg-slate-50 rounded-xl border border-slate-100">${pesanKosong}</div>`;
        return;
    }

    container.innerHTML = stokDitampilkan.map(item => {
        const idAman = escapeHtmlStok(item.ID);
        const namaAman = escapeHtmlStok(item.NamaBarang || 'Tanpa Nama');
        const ketAman = escapeHtmlStok(item.Keterangan || '');
        const jml = Math.max(0, Number(item.JumlahStok || 0));
        const total = hitungModalItemStok(item);
        const harga = jml > 0 && total > 0
            ? Math.round(total / jml)
            : Math.max(0, Number(item.HargaSatuan || 0));

        const badgeStokClass = jml === 0
            ? 'bg-rose-100 text-rose-700'
            : (jml <= 3 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700');

        return `
            <div class="bg-amber-50/70 hover:bg-amber-50 border border-amber-200 rounded-2xl p-3 space-y-2 transition">
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0 flex-1">
                        <div class="font-bold text-slate-900 text-xs sm:text-sm truncate" title="${namaAman}">${namaAman}</div>
                        <div class="text-[11px] text-slate-600 mt-0.5">
                            @ Rp ${harga.toLocaleString('id-ID')}${ketAman ? ` • ${ketAman}` : ''}
                        </div>
                    </div>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeStokClass} shrink-0">
                        Stok: ${jml.toLocaleString('id-ID')}
                    </span>
                </div>

                <div class="flex items-center justify-between gap-2 pt-1.5 border-t border-amber-200/70">
                    <div class="min-w-0">
                        <div class="text-[10px] text-amber-900/70 font-medium">Modal Item:</div>
                        <div class="font-extrabold text-xs text-amber-800 truncate">
                            Rp ${total.toLocaleString('id-ID')}
                        </div>
                    </div>

                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="ubahJumlahStokCepat('${idAman}', -1)" class="w-7 h-7 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs cursor-pointer flex items-center justify-center" title="Kurangi 1 stok">−</button>
                        <button type="button" onclick="ubahJumlahStokCepat('${idAman}', 1)" class="w-7 h-7 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs cursor-pointer flex items-center justify-center" title="Tambah 1 stok">+</button>
                        <button type="button" onclick="bukaModalStok('${idAman}')" class="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold cursor-pointer" title="Edit barang">Edit</button>
                        <button type="button" onclick="hapusBarangStok('${idAman}')" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold cursor-pointer" title="Hapus barang">✕</button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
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
    ].join('
');

    try {
        await navigator.clipboard.writeText(teks);
        await tampilkanAlert('Rekap stok & modal toko berhasil disalin ke clipboard!', 'Tersalin', '✅');
    } catch (err) {
        await tampilkanAlert(teks, 'Salin Manual Rekap Stok', '📋');
    }
}


if (typeof window !== 'undefined') {
    window.bukaModalStok = bukaModalStok;
    window.tutupModalStok = tutupModalStok;
    window.aturModeHargaStok = aturModeHargaStok;
    window.hitungPreviewTotalStok = hitungPreviewTotalStok;
    window.simpanDataStok = simpanDataStok;
    window.ubahJumlahStokCepat = ubahJumlahStokCepat;
    window.hapusBarangStok = hapusBarangStok;
    window.renderStokToko = renderStokToko;
    window.salinRekapStokWA = salinRekapStokWA;
}
