let waktuPemuatanTerakhirMs = 0;

function buatRequestIdUnik() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return 'REQ-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10) + '-' + Math.random().toString(36).slice(2, 10);
}

function formatWaktuGagalLokal(isoStr) {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) {
        return String(isoStr);
    }
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function deskripsiAksiMutasi(payload) {
    const act = String((payload && payload.action) || '');
    if (act === 'tambah') return `Tambah ${payload.kategori || 'Transaksi'} (${payload.nama || '-'} • ${formatRupiah(payload.jumlah)})`;
    if (act === 'alihkanPiutang') return `Alihkan Piutang ke ${payload.penerimaNama || '-'} (${Array.isArray(payload.items) ? payload.items.length : 0} item)`;
    if (act === 'cicil') return `Cicilan ID ${payload.id || '-'} (${formatRupiah(payload.nominalCicilan)})`;
    if (act === 'cicilBatch') {
        const jmlItem = Array.isArray(payload.items) ? payload.items.length : 0;
        const totalBatch = Array.isArray(payload.items) ? payload.items.reduce((s, it) => s + (Number(it && it.nominal) || 0), 0) : 0;
        return `Cicil Gabungan (${jmlItem} item • ${formatRupiah(totalBatch)})`;
    }
    if (act === 'editCicilan') return `Edit Cicilan ID ${payload.id || '-'}`;
    if (act === 'editSemuaDetail') return `Edit Detail (${payload.nama || payload.id || '-'})`;
    if (act === 'editKategori') return `Pelunasan ID ${payload.id || '-'}`;
    if (act === 'editKategoriBatch') return `Pelunasan Massal (${Array.isArray(payload.ids) ? payload.ids.length : 0} item)`;
    if (act === 'hapus') return `Hapus Transaksi ID ${payload.id || '-'}`;
    if (act === 'hapusBatch') return `Hapus Massal (${Array.isArray(payload.ids) ? payload.ids.length : 0} item)`;
    if (act === 'tambahStok') return `Tambah Barang Stok (${payload.namaBarang || '-'} • ${payload.jumlahStok || 0} unit)`;
    if (act === 'tambahRiwayatStok') return `Restok (${payload.namaBarang || '-'} • +${payload.jumlahTambah || 0} unit)`;
    if (act === 'editStok') return `Edit Stok (${payload.namaBarang || payload.id || '-'})`;
    if (act === 'sesuaikanStok') return `Sesuaikan Stok ID ${payload.id || '-'}`;
    if (act === 'hapusRiwayatStok') return `Hapus Riwayat Stok ID ${payload.idRiwayat || payload.id || '-'}`;
    if (act === 'hapusStok') return `Hapus Stok ID ${payload.id || '-'}`;
    return `Aksi ${act || 'Mutasi'}`;
}

function apakahAkunSesiSama(akunPemilik) {
    if (!sesiLoginAktif || !sesiLoginAktif.akun) return false;
    return normalisasiNamaAkunKey(sesiLoginAktif.akun) === normalisasiNamaAkunKey(akunPemilik);
}

function perbaruiIndikatorGagalSimpan() {
    const btn = document.getElementById('btnBadgeGagalSimpan');
    if (!btn) return;
    if (antreanGagalSimpan.length > 0) {
        btn.classList.remove('hidden');
        btn.innerText = `⚠ ${antreanGagalSimpan.length} Gagal Simpan`;
    } else {
        btn.classList.add('hidden');
        btn.innerText = '⚠ 0 Gagal Simpan';
    }
    const modal = document.getElementById('modalAntreanGagal');
    if (modal && modal.style.display !== 'none') {
        renderDaftarAntreanGagal();
    }
}

function perbaruiBadgeSinkron(mode, pesanCustom = '') {
    const badge = document.getElementById('badgeStatusSinkron');
    if (!badge) return;
    if (mode === 'syncing') {
        badge.innerText = pesanCustom || '⟳ Menyimpan...';
        badge.className = 'text-[10px] px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold border border-amber-200';
    } else if (mode === 'error' || antreanGagalSimpan.length > 0) {
        badge.innerText = pesanCustom || '⚠ Gagal Sinkron';
        badge.className = 'text-[10px] px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold border border-rose-200';
    } else {
        badge.innerText = pesanCustom || '● Tersinkron';
        badge.className = 'text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold border border-emerald-200';
    }
}

function tambahKeAntreanGagal(payload, pesanError, _butuhPin = false, snapBefore = null, akunPemilik = '') {
    const pemilikAsli = normalisasiNamaAkunKey(
        akunPemilik || (payload && payload.akun) || (sesiLoginAktif && sesiLoginAktif.akun) || ''
    );
    const payloadSimpan = { ...payload };
    if (pemilikAsli && !payloadSimpan.akun) {
        payloadSimpan.akun = akunPemilik || (sesiLoginAktif && sesiLoginAktif.akun) || pemilikAsli;
    }
    const itemGagal = {
        idAntrean: 'ERR-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        waktu: new Date().toISOString(),
        ringkasan: deskripsiAksiMutasi(payloadSimpan),
        pesanError: pesanError || 'Gagal terhubung ke server',
        payload: payloadSimpan,
        snapBefore: snapBefore || null
    };
    if (apakahAkunSesiSama(pemilikAsli)) {
        antreanGagalSimpan.push(itemGagal);
        simpanAntreanGagalKeStorage(pemilikAsli, antreanGagalSimpan);
        perbaruiIndikatorGagalSimpan();
    } else if (pemilikAsli) {
        const listPemilik = muatAntreanGagalDariStorage(pemilikAsli);
        listPemilik.push(itemGagal);
        simpanAntreanGagalKeStorage(pemilikAsli, listPemilik);
    } else {
        const listTanpaAkun = bacaArrayAntreanDariKey(ANTREAN_GAGAL_TANPA_AKUN_KEY);
        listTanpaAkun.push(itemGagal);
        tulisArrayAntreanKeKey(ANTREAN_GAGAL_TANPA_AKUN_KEY, listTanpaAkun);
    }
    return itemGagal;
}

function bukaModalAntreanGagal() {
    renderDaftarAntreanGagal();
    document.getElementById('modalAntreanGagal').style.display = 'flex';
}

function tutupModalAntreanGagal() {
    document.getElementById('modalAntreanGagal').style.display = 'none';
}

function renderDaftarAntreanGagal() {
    const container = document.getElementById('daftarItemAntreanGagal');
    if (!container) return;

    if (antreanGagalSimpan.length === 0) {
        container.innerHTML = `<div class="p-4 text-center text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold">✅ Tidak ada perubahan yang gagal tersimpan.</div>`;
        return;
    }

    container.innerHTML = antreanGagalSimpan.map((item, idx) => `
        <div class="bg-rose-50/50 border border-rose-200 rounded-xl p-3.5 space-y-2">
            <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                    <p class="text-xs font-bold text-slate-900 truncate">${escapeHtml(item.ringkasan)}</p>
                    <p class="text-[11px] text-slate-500">Gagal pada: ${escapeHtml(formatWaktuGagalLokal(item.waktu))}</p>
                </div>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 bg-rose-100 text-rose-700">Gagal Kirim</span>
            </div>
            <p class="text-[11px] text-rose-700 bg-white/80 px-2.5 py-1.5 rounded-lg border border-rose-100 break-words">${escapeHtml(item.pesanError)}</p>
            <div class="flex items-center justify-end gap-1.5 pt-1">
                <button type="button" data-action="buang-antrean" data-idx="${idx}" class="bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 text-[11px] font-semibold px-2.5 py-1 rounded-lg cursor-pointer">Buang</button>
                <button type="button" data-action="retry-antrean" data-idx="${idx}" class="bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold px-3 py-1 rounded-lg cursor-pointer">🔄 Coba Simpan Ulang</button>
            </div>
        </div>
    `).join('');

    if (!container.dataset.listenerBound) {
        container.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-action]');
            if (!btn) return;
            const idx = Number(btn.dataset.idx);
            if (Number.isNaN(idx)) return;
            if (btn.dataset.action === 'buang-antrean') {
                buangItemAntreanGagal(idx);
            } else if (btn.dataset.action === 'retry-antrean') {
                cobaSimpanUlangItem(idx);
            }
        });
        container.dataset.listenerBound = '1';
    }
}

async function buangItemAntreanGagal(idx) {
    if (!sesiLoginAktif || !sesiLoginAktif.akun) return;
    const akunPemilik = normalisasiNamaAkunKey(sesiLoginAktif.akun);
    const item = antreanGagalSimpan[idx];
    if (!item) return;
    const yakin = await tampilkanConfirm(
        `Buang catatan gagal simpan "${item.ringkasan}" dari antrean?`,
        {
            judul: 'Buang dari Antrean',
            ikon: '🗑️',
            teksOk: 'Ya, Buang',
            bahaya: true
        }
    );
    if (!yakin || !apakahAkunSesiSama(akunPemilik)) return;
    const idxSekarang = antreanGagalSimpan.findIndex(x => x.idAntrean === item.idAntrean);
    if (idxSekarang !== -1) {
        antreanGagalSimpan.splice(idxSekarang, 1);
        simpanAntreanGagalKeStorage(akunPemilik, antreanGagalSimpan);
    }
    perbaruiIndikatorGagalSimpan();
    if (antreanGagalSimpan.length === 0) {
        perbaruiBadgeSinkron('ok');
    }
}

async function kirimPayloadMentah(payload) {
    if (sesiLoginAktif && sesiLoginAktif.token) {
        payload = { ...payload, token: sesiLoginAktif.token };
    }
    const resp = await fetch(WEB_APP_URL, {
        method: 'POST',
        body: JSON.stringify(payload)
    });
    if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
    }
    return await resp.json();
}

async function daftarAkunSandi(namaAkun, sandi) {
    return await kirimPayloadMentah({
        action: 'daftarAkun',
        akun: String(namaAkun || '').trim(),
        sandi: String(sandi || '')
    });
}

async function masukAkunPengguna(identifier, sandi) {
    return await kirimPayloadMentah({
        action: 'loginAkun',
        identifier: String(identifier || '').trim(),
        sandi: String(sandi || '')
    });
}

async function kirimKeluarSemuaPerangkat() {
    return await kirimPayloadMentah({
        action: 'keluarSemuaPerangkat'
    });
}

async function kirimGantiSandi(sandiLama, sandiBaru) {
    return await kirimPayloadMentah({
        action: 'gantiSandi',
        sandiLama: String(sandiLama || ''),
        sandiBaru: String(sandiBaru || '')
    });
}

function hapusItemAntreanMilikAkun(akunPemilik, idAntrean) {
    const keyAkun = normalisasiNamaAkunKey(akunPemilik);
    if (!keyAkun) return;
    if (apakahAkunSesiSama(keyAkun)) {
        const idxSekarang = antreanGagalSimpan.findIndex(x => x.idAntrean === idAntrean);
        if (idxSekarang !== -1) {
            antreanGagalSimpan.splice(idxSekarang, 1);
            simpanAntreanGagalKeStorage(keyAkun, antreanGagalSimpan);
        }
    } else {
        const listPemilik = muatAntreanGagalDariStorage(keyAkun);
        const idxSekarang = listPemilik.findIndex(x => x.idAntrean === idAntrean);
        if (idxSekarang !== -1) {
            listPemilik.splice(idxSekarang, 1);
            simpanAntreanGagalKeStorage(keyAkun, listPemilik);
        }
    }
}

function perbaruiErrorAntreanMilikAkun(akunPemilik, idAntrean, pesanError) {
    const keyAkun = normalisasiNamaAkunKey(akunPemilik);
    if (!keyAkun) return;
    const waktuBaru = new Date().toISOString();
    if (apakahAkunSesiSama(keyAkun)) {
        const idxSekarang = antreanGagalSimpan.findIndex(x => x.idAntrean === idAntrean);
        if (idxSekarang !== -1) {
            antreanGagalSimpan[idxSekarang].pesanError = pesanError;
            antreanGagalSimpan[idxSekarang].waktu = waktuBaru;
            simpanAntreanGagalKeStorage(keyAkun, antreanGagalSimpan);
        }
    } else {
        const listPemilik = muatAntreanGagalDariStorage(keyAkun);
        const idxSekarang = listPemilik.findIndex(x => x.idAntrean === idAntrean);
        if (idxSekarang !== -1) {
            listPemilik[idxSekarang].pesanError = pesanError;
            listPemilik[idxSekarang].waktu = waktuBaru;
            simpanAntreanGagalKeStorage(keyAkun, listPemilik);
        }
    }
}

async function cobaSimpanUlangItem(idx, opsi = {}) {
    if (!sesiLoginAktif || !sesiLoginAktif.akun) return false;
    const item = antreanGagalSimpan[idx];
    if (!item) return false;

    const akunPemilik = normalisasiNamaAkunKey(sesiLoginAktif.akun);
    const tokenDiminta = sesiLoginAktif.token;
    const payloadKirim = { ...item.payload };

    antreanMutasiAktif++;
    perbaruiBadgeSinkron('syncing', '⟳ Mengirim ulang...');

    try {
        const res = await kirimPayloadMentah(payloadKirim);
        if (res && res.status === 'unauthorized') {
            if (sesiLoginAktif && sesiLoginAktif.token === tokenDiminta) {
                akhiriSesi();
                tampilkanPesanAuth(res.message || 'Sesi berakhir, silakan masuk lagi.', 'error');
            }
            return false;
        }
        if (res && res.status === 'rejected') {
            hapusItemAntreanMilikAkun(akunPemilik, item.idAntrean);
            if (!apakahAkunSesiSama(akunPemilik)) return false;
            await muatDataDariServer(true);
            perbaruiIndikatorGagalSimpan();
            perbaruiBadgeSinkron(antreanGagalSimpan.length > 0 ? 'error' : 'ok', antreanGagalSimpan.length > 0 ? `⚠ ${antreanGagalSimpan.length} Gagal` : '● Tersinkron');
            if (!opsi.otomatis) {
                await tampilkanAlert(
                    `Perubahan "${item.ringkasan}" ditolak oleh server dan dikeluarkan dari antrean.
Alasan: ${res.message || 'Data tidak valid.'}`,
                    'Ditolak Server',
                    '⚠️'
                );
            }
            return false;
        }
        if (!res || res.status !== 'success') {
            throw new Error((res && res.message) || 'Gagal mengirim ulang perubahan ke server.');
        }

        hapusItemAntreanMilikAkun(akunPemilik, item.idAntrean);
        if (!apakahAkunSesiSama(akunPemilik)) return true;

        await muatDataDariServer(true);
        perbaruiIndikatorGagalSimpan();
        perbaruiBadgeSinkron(antreanGagalSimpan.length > 0 ? 'error' : 'ok', antreanGagalSimpan.length > 0 ? `⚠ ${antreanGagalSimpan.length} Gagal` : '● Tersinkron');
        return true;
    } catch (err) {
        const pesanErr = err && err.message ? err.message : 'Koneksi terputus';
        perbaruiErrorAntreanMilikAkun(akunPemilik, item.idAntrean, pesanErr);
        if (!apakahAkunSesiSama(akunPemilik)) return false;
        perbaruiIndikatorGagalSimpan();
        perbaruiBadgeSinkron('error', `⚠ ${antreanGagalSimpan.length} Gagal`);
        if (!opsi.otomatis) {
            await tampilkanAlert(
                `Gagal menyimpan ulang "${item.ringkasan}".
Detail: ${pesanErr}`,
                'Masih Gagal Tersimpan',
                '⚠️'
            );
        }
        return false;
    } finally {
        antreanMutasiAktif = Math.max(0, antreanMutasiAktif - 1);
    }
}

async function cobaSimpanUlangSemua(opsi = {}) {
    if (sedangRetryAntrean || antreanGagalSimpan.length === 0) return;
    if (!sesiLoginAktif || !sesiLoginAktif.akun) return;

    const akunAwal = normalisasiNamaAkunKey(sesiLoginAktif.akun);
    const tokenAwal = sesiLoginAktif.token;
    sedangRetryAntrean = true;
    const btnAll = document.getElementById('btnRetrySemuaGagal');
    if (btnAll) {
        btnAll.disabled = true;
        btnAll.innerText = '⟳ Mengirim ulang...';
    }

    let suksesCount = 0;
    try {
        let i = 0;
        while (i < antreanGagalSimpan.length) {
            if (!sesiLoginAktif || !sesiLoginAktif.token || sesiLoginAktif.token !== tokenAwal || !apakahAkunSesiSama(akunAwal)) {
                break;
            }
            const lenSebelum = antreanGagalSimpan.length;
            const ok = await cobaSimpanUlangItem(i, opsi);
            if (!sesiLoginAktif || !sesiLoginAktif.token || sesiLoginAktif.token !== tokenAwal || !apakahAkunSesiSama(akunAwal)) {
                break;
            }
            if (ok) {
                suksesCount++;
                if (antreanGagalSimpan.length === lenSebelum) {
                    i++;
                }
            } else {
                i++;
            }
        }
    } finally {
        sedangRetryAntrean = false;
        if (btnAll) {
            btnAll.disabled = false;
            btnAll.innerText = '🔄 Coba Simpan Ulang Semua';
        }
        perbaruiIndikatorGagalSimpan();
    }

    if (!opsi.otomatis && suksesCount > 0 && apakahAkunSesiSama(akunAwal)) {
        await tampilkanAlert(
            `${suksesCount} perubahan berhasil disinkronkan ke Google Sheets.`,
            'Penyimpanan Ulang Berhasil',
            '✅'
        );
    }
}

async function kirimPostMutasi(payload, snapBefore, pesanErrorFallback = 'Gagal menyinkronkan perubahan ke Google Sheets.', opsi = {}) {
    const skipReload = Boolean(opsi && opsi.skipReload);
    const akunPemilikAsli = (payload && payload.akun) || (sesiLoginAktif && sesiLoginAktif.akun) || '';
    const keyPemilikAsli = normalisasiNamaAkunKey(akunPemilikAsli);
    const tokenDiminta = sesiLoginAktif ? sesiLoginAktif.token : null;
    const payloadBersih = { ...payload };
    if (akunPemilikAsli && !payloadBersih.akun) {
        payloadBersih.akun = akunPemilikAsli;
    }
    if (!payloadBersih.requestId || !String(payloadBersih.requestId).trim()) {
        payloadBersih.requestId = buatRequestIdUnik();
    }

    antreanMutasiAktif++;
    perbaruiBadgeSinkron('syncing');
    try {
        const res = await kirimPayloadMentah(payloadBersih);
        if (res && res.status === 'unauthorized') {
            // Sesi dicabut: simpan ke antrean akun pemilik asli, jangan hapus antrean
            tambahKeAntreanGagal(payloadBersih, res.message || 'Sesi berakhir', false, snapBefore, keyPemilikAsli);
            if (sesiLoginAktif && sesiLoginAktif.token === tokenDiminta) {
                akhiriSesi();
                tampilkanPesanAuth(res.message || 'Sesi berakhir, silakan masuk lagi.', 'error');
            }
            return { ok: false, unauthorized: true };
        }
        if (res && res.status === 'rejected') {
            if (!apakahAkunSesiSama(keyPemilikAsli)) {
                return { ok: false, rejected: true, res };
            }
            // Penolakan validasi: JANGAN masuk antrean, batalkan perubahan lokal & muat ulang
            if (snapBefore && typeof pulihkanSnapshotState === 'function') {
                pulihkanSnapshotState(snapBefore);
            } else if (snapBefore && snapBefore.riwayat) {
                Object.keys(snapBefore.riwayat).forEach(idKey => {
                    const list = snapBefore.riwayat[idKey];
                    if (Array.isArray(list) && list.length > 0) {
                        localStorage.setItem('riwayat_cicil_' + idKey, JSON.stringify(list));
                    } else {
                        localStorage.removeItem('riwayat_cicil_' + idKey);
                    }
                });
            }
            await muatDataDariServer(true);
            perbaruiIndikatorGagalSimpan();
            perbaruiBadgeSinkron(antreanGagalSimpan.length > 0 ? 'error' : 'ok');
            if (!opsi.silentError) {
                await tampilkanAlert(
                    res.message || 'Perubahan ditolak oleh server karena data tidak valid.',
                    'Perubahan Ditolak',
                    '⚠️'
                );
            }
            return { ok: false, rejected: true, res };
        }
        if (!res || res.status !== 'success') {
            throw new Error((res && res.message) || pesanErrorFallback);
        }
        if (apakahAkunSesiSama(keyPemilikAsli)) {
            if (!skipReload) await muatDataDariServer(true);
            perbaruiIndikatorGagalSimpan();
            perbaruiBadgeSinkron(antreanGagalSimpan.length > 0 ? 'error' : 'ok');
        }
        return { ok: true, res };
    } catch (err) {
        const detailErr = err && err.message ? err.message : 'Koneksi terputus';
        tambahKeAntreanGagal(payloadBersih, `${pesanErrorFallback} (${detailErr})`, false, snapBefore, keyPemilikAsli);
        if (apakahAkunSesiSama(keyPemilikAsli)) {
            perbaruiBadgeSinkron('error', `⚠ ${antreanGagalSimpan.length} Gagal`);
            if (!opsi.silentError) {
                await tampilkanAlert(
                    `${pesanErrorFallback}\nDetail: ${detailErr}.\nPerubahan tetap tampil di layar dan masuk antrean simpan ulang otomatis saat online.`,
                    'Gagal Sinkronisasi',
                    '⚠️'
                );
            }
        }
        return { ok: false, error: err };
    } finally {
        antreanMutasiAktif = Math.max(0, antreanMutasiAktif - 1);
        if (antreanMutasiAktif === 0) {
            const badge = document.getElementById('badgeStatusSinkron');
            if (badge && badge.innerText.includes('Menyimpan')) {
                perbaruiBadgeSinkron(antreanGagalSimpan.length > 0 ? 'error' : 'ok');
            }
        }
    }
}

async function muatDataDariServer(diam = false) {
    if (!sesiLoginAktif || !sesiLoginAktif.token) return;
    const tokenDiminta = sesiLoginAktif.token;
    const btnSinkron = document.getElementById('btnSinkronkan');
    if (btnSinkron) btnSinkron.disabled = true;
    if (!diam) perbaruiBadgeSinkron('syncing', '⟳ Memuat...');
    if (!diam && !sudahSinkronServer && gagalMuatData) {
        gagalMuatData = false;
        renderApp();
    }
    try {
        const data = await kirimPayloadMentah({ action: 'muatData' });
        if (!sesiLoginAktif || sesiLoginAktif.token !== tokenDiminta) return;
        if (data && data.status === 'unauthorized') {
            // Sesi dicabut: jangan hapus antreanGagalSimpan di penyimpanan
            akhiriSesi();
            tampilkanPesanAuth(data.message || 'Sesi berakhir, silakan masuk lagi.', 'error');
            return;
        }
        if (!data || data.status !== 'success') throw new Error((data && data.message) || 'Gagal memuat');
        const grouped = {};
        if (Array.isArray(data)) {
            seluruhTransaksi = data;
            seluruhStok = [];
            seluruhRiwayatStok = [];
        } else if (data && typeof data === 'object') {
            seluruhTransaksi = Array.isArray(data.transaksi) ? data.transaksi : [];
            seluruhStok = Array.isArray(data.stok) ? data.stok : [];
            seluruhRiwayatStok = Array.isArray(data.riwayatStok) ? data.riwayatStok : [];
            if (Array.isArray(data.riwayat)) {
                data.riwayat.forEach(row => {
                    const trxId = String(row.ID_Transaksi || row.id || '').trim();
                    if (!trxId) return;
                    if (!grouped[trxId]) grouped[trxId] = [];
                    grouped[trxId].push({
                        tanggal: row.TanggalCicilan || row.tanggal || '',
                        nominal: Number(row.NominalCicilan || row.nominal || 0),
                        sisa: Number(row.SisaSetelahCicil || row.sisa || 0)
                    });
                });
            }
        }

        Object.keys(localStorage).forEach(k => {
            if (k.startsWith('riwayat_cicil_')) {
                const idKey = k.replace('riwayat_cicil_', '');
                if (Array.isArray(grouped[idKey]) && grouped[idKey].length > 0) {
                    localStorage.setItem(k, JSON.stringify(grouped[idKey]));
                } else {
                    localStorage.removeItem(k);
                }
            }
        });
        Object.keys(grouped).forEach(trxId => {
            localStorage.setItem('riwayat_cicil_' + trxId, JSON.stringify(grouped[trxId]));
        });

        riwayatCicilanServer = grouped;
        const elSinkron = document.getElementById('keteranganAkunAktif');
        if (elSinkron) elSinkron.textContent = 'Sinkron terakhir: ' + new Date().toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        sudahSinkronServer = true;
        gagalMuatData = false;
        waktuPemuatanTerakhirMs = Date.now();

        perbaruiIndikatorGagalSimpan();
        perbaruiBadgeSinkron(antreanGagalSimpan.length > 0 ? 'error' : 'ok', antreanGagalSimpan.length > 0 ? `⚠ ${antreanGagalSimpan.length} Gagal` : '● Tersinkron');
        renderApp();
        if (idTrxDetailAktif !== null) bukaDetailTransaksi(idTrxDetailAktif);
        const modalDirBarang = document.getElementById('modalDirektoriBarang');
        if (modalDirBarang && modalDirBarang.style.display !== 'none' && typeof renderDirektoriBarang === 'function') {
            renderDirektoriBarang();
        }
    } catch (err) {
        // Gangguan jaringan atau error server tidak boleh mengeluarkan pengguna
        console.error('Gagal memuat:', err);
        if (!diam && !sudahSinkronServer) {
            gagalMuatData = true;
            renderApp();
        }
        perbaruiBadgeSinkron('error');
        if (!diam) {
            await tampilkanAlert(
                'Gagal memuat data dari Google Sheets. Periksa koneksi internet lalu coba Sinkronkan lagi.',
                'Gagal Memuat Data',
                '⚠️'
            );
        }
    } finally {
        if (btnSinkron) btnSinkron.disabled = false;
    }
}
