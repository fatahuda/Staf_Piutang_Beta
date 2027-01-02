const DEFAULT_AKUN = "Pencatatan Piutang Toko";
const ZONA_WAKTU = "Asia/Jakarta";
const SHEET_TRANSAKSI_NAME = "Transaksi"; // Ubah jika nama sheet utama berbeda; fallback ke sheet pertama
const SHEET_RIWAYAT_NAME = "RiwayatCicilan";
const SHEET_AKSES_NAME = "AksesAkun";
const SHEET_PENGGUNA_NAME = "AkunPengguna";
const SHEET_STOK_NAME = "StokToko";
const SHEET_RIWAYAT_STOK_NAME = "RiwayatStok";
const SHEET_LOG_PERMINTAAN_NAME = "LogPermintaan";

const HASH_ITERASI_V2 = 1000;

function doGet(e) {
  return jsonResponse({ status: "unauthorized", message: "Silakan masuk melalui aplikasi" });
}

function bacaDataAkun_(akunLogin) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetTrx = getTransaksiSheet_(ss);
    const sheetRiwayat = ss.getSheetByName(SHEET_RIWAYAT_NAME);
    const sheetStok = ss.getSheetByName(SHEET_STOK_NAME);
    const sheetRiwayatStok = ss.getSheetByName(SHEET_RIWAYAT_STOK_NAME);

    const milik = o => (String(o.Akun || "").trim() || DEFAULT_AKUN) === akunLogin;
    const transaksi = readSheetAsObjects_(sheetTrx).filter(milik);
    const idTrx = {};
    transaksi.forEach(t => { idTrx[String(t.ID).trim()] = true; });
    const riwayat = sheetRiwayat ? readSheetAsObjects_(sheetRiwayat).filter(r => idTrx[String(r.ID_Transaksi).trim()]) : [];
    const stok = sheetStok ? readSheetAsObjects_(sheetStok).filter(milik) : [];
    const riwayatStok = sheetRiwayatStok ? readSheetAsObjects_(sheetRiwayatStok).filter(milik) : [];

    riwayatStok.sort((a, b) => {
      const wa = String(a.TanggalWaktu || "").trim();
      const wb = String(b.TanggalWaktu || "").trim();
      if (wb !== wa) return wb.localeCompare(wa);
      return (Number(b._rowIndex) || 0) - (Number(a._rowIndex) || 0);
    });

    return jsonResponse({
      status: "success",
      transaksi: transaksi,
      riwayat: riwayat,
      stok: stok,
      riwayatStok: riwayatStok,
      pinStatus: {}
    });
  } catch (err) {
    return jsonResponse({
      status: "error",
      message: err && err.message ? err.message : "Gagal membaca data spreadsheet"
    });
  }
}

function sudahPernahDiproses_(sheetLog, akun, requestId) {
  if (!sheetLog || !akun || !requestId || sheetLog.getLastRow() <= 1) return false;
  const colMap = getColumnIndexMap_(sheetLog);
  const cReqId = colMap["RequestId"] || 1;
  const cAkun = colMap["Akun"] || 2;
  const rows = sheetLog.getRange(2, 1, sheetLog.getLastRow() - 1, Math.max(cReqId, cAkun)).getValues();
  const targetReq = String(requestId).trim();
  const targetAkun = String(akun).trim();
  for (let i = rows.length - 1; i >= 0; i--) {
    const rReq = String(rows[i][cReqId - 1] || "").trim().replace(/^'/, "");
    const rAkun = String(rows[i][cAkun - 1] || "").trim().replace(/^'/, "");
    if (rReq === targetReq && rAkun === targetAkun) {
      return true;
    }
  }
  return false;
}

function catatLogPermintaan_(sheetLog, requestId, akun, action) {
  if (!sheetLog || !requestId) return;
  const nowStr = Utilities.formatDate(new Date(), ZONA_WAKTU, "yyyy-MM-dd HH:mm:ss");
  const colMap = getColumnIndexMap_(sheetLog);
  const lastCol = Math.max(sheetLog.getLastColumn(), 4);
  const row = new Array(lastCol).fill("");
  if (colMap["RequestId"]) row[colMap["RequestId"] - 1] = amanTeks_(String(requestId).trim());
  if (colMap["Akun"]) row[colMap["Akun"] - 1] = amanTeks_(String(akun || DEFAULT_AKUN).trim());
  if (colMap["Action"]) row[colMap["Action"] - 1] = amanTeks_(String(action || "").trim());
  if (colMap["Waktu"]) row[colMap["Waktu"] - 1] = amanTeks_(nowStr);
  sheetLog.appendRow(row);
}

function validasiTanggalDDMMYYYY_(raw) {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  const m = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!m) return null;
  const dd = Number(m[1]);
  const mm = Number(m[2]);
  const yyyy = Number(m[3]);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31 || yyyy < 1900 || yyyy > 2100) return null;
  const dt = new Date(yyyy, mm - 1, dd);
  if (dt.getFullYear() !== yyyy || dt.getMonth() !== mm - 1 || dt.getDate() !== dd) return null;
  return s;
}

function ambilMetaStokTransaksi_(row, colIdBarang, colQtyTerjual, colKeterangan) {
  const idCol = colIdBarang > 0 ? String(row[colIdBarang - 1] || "").trim().replace(/^'/, "") : "";
  const qtyCol = colQtyTerjual > 0 ? sanitizeNonNegativeNumber_(row[colQtyTerjual - 1]) : 0;
  if (idCol && qtyCol > 0) {
    return { idBarang: idCol, qty: qtyCol, sumber: "kolom" };
  }
  const ketRow = colKeterangan > 0 ? String(row[colKeterangan - 1] || "") : "";
  const metaTag = ekstrakMetaStokServer_(ketRow);
  if (metaTag && metaTag.idBarang && metaTag.qty > 0) {
    return { idBarang: metaTag.idBarang, qty: metaTag.qty, sumber: "tag" };
  }
  return null;
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);

    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const data = JSON.parse(rawBody);
    const action = String(data.action || "").trim();

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = getTransaksiSheet_(ss);
    const sheetRiwayat = getOrCreateSheet_(ss, SHEET_RIWAYAT_NAME, [
      "ID_Transaksi",
      "TanggalCicilan",
      "NominalCicilan",
      "SisaSetelahCicil"
    ]);
    const sheetAkses = getOrCreateSheet_(ss, SHEET_AKSES_NAME, [
      "Akun",
      "PinHash",
      "DiperbaruiPada"
    ]);
    const sheetPengguna = getOrCreateSheet_(ss, SHEET_PENGGUNA_NAME, [
      "Akun",
      "SandiHash",
      "DibuatPada",
      "VersiSesi"
    ]);
    const sheetStok = getOrCreateSheet_(ss, SHEET_STOK_NAME, [
      "ID",
      "NamaBarang",
      "JumlahStok",
      "HargaSatuan",
      "TotalNominal",
      "Keterangan",
      "Akun",
      "DiperbaruiPada"
    ]);
    const sheetRiwayatStok = getOrCreateSheet_(ss, SHEET_RIWAYAT_STOK_NAME, [
      "ID_Riwayat",
      "ID_Barang",
      "NamaBarang",
      "JumlahTambah",
      "StokSesudah",
      "HargaSatuan",
      "TotalNominal",
      "Keterangan",
      "Akun",
      "TanggalWaktu"
    ]);
    const sheetLog = getOrCreateSheet_(ss, SHEET_LOG_PERMINTAAN_NAME, [
      "RequestId",
      "Akun",
      "Action",
      "Waktu"
    ]);

    if (action === "daftarAkun" || action === "daftarAkunOtp") {
      return handleDaftarAkun_(sheetPengguna, sheetAkses, data);
    }

    if (action === "loginAkun") {
      return handleLoginAkun_(sheetPengguna, sheetAkses, data);
    }

    const akunLogin = akunDariToken_(data.token, sheetPengguna);
    if (!akunLogin) {
      return jsonResponse({ status: "unauthorized", message: "Sesi berakhir, silakan masuk lagi" });
    }
    if (action === "muatData") {
      return bacaDataAkun_(akunLogin);
    }
    if (action === "keluarSemuaPerangkat") {
      const versiBaru = naikkanVersiSesi_(sheetPengguna, sheetAkses, akunLogin);
      return jsonResponse({
        status: "success",
        versiSesi: versiBaru,
        message: "Sesi di semua perangkat telah dicabut. Silakan masuk kembali."
      });
    }
    if (action === "gantiSandi") {
      return handleGantiSandi_(sheetPengguna, sheetAkses, akunLogin, data);
    }

    const requestId = data.requestId ? String(data.requestId).trim() : "";
    if (requestId && sudahPernahDiproses_(sheetLog, akunLogin, requestId)) {
      return jsonResponse({
        status: "success",
        duplikat: true,
        message: "Permintaan ini sudah pernah diproses sebelumnya"
      });
    }

    if (data.akun && String(data.akun).trim() !== akunLogin) {
      return jsonResponse({ status: "forbidden", message: "Perubahan ini milik akun lain" });
    }
    data.akun = akunLogin;
    if (!bolehAkses_(ss, data, akunLogin)) {
      return jsonResponse({ status: "forbidden", message: "Data ini bukan milik akun Anda" });
    }

    // =====================================================
    // AKSI STOK TOKO & RIWAYAT TAMBAH STOK (AUDIT amanTeks_)
    // =====================================================
    if (action === "tambahStok") {
      const akunTarget = String(data.akun || DEFAULT_AKUN).trim() || DEFAULT_AKUN;
      const namaBarang = String(data.namaBarang || "").trim();
      if (!namaBarang) {
        return jsonResponse({ status: "rejected", message: "Nama barang wajib diisi" });
      }
      const jumlahTambah = sanitizeNonNegativeNumber_(data.jumlahStok);
      const hargaSatuanInput = sanitizeNonNegativeNumber_(data.hargaSatuan);
      const nominalTambah = data.totalNominal !== undefined && data.totalNominal !== null && data.totalNominal !== ""
        ? sanitizeNonNegativeNumber_(data.totalNominal)
        : (jumlahTambah * hargaSatuanInput);
      const keterangan = String(data.keterangan || "").trim();
      const nowStr = Utilities.formatDate(new Date(), ZONA_WAKTU, "yyyy-MM-dd HH:mm:ss");
      const waktuRiwayat = normalisasiWaktuRiwayatServer_(data.tanggalWaktu, nowStr);

      const stokColMap = getColumnIndexMap_(sheetStok);
      const cId = stokColMap["ID"] || 1;
      const cNama = stokColMap["NamaBarang"] || 2;
      const cAkun = stokColMap["Akun"] || 0;
      const rows = sheetStok.getDataRange().getValues();
      const needleNama = normalizeNamaBarang_(namaBarang);

      const matchedIndices = [];
      for (let i = 1; i < rows.length; i++) {
        const namaRow = normalizeNamaBarang_(rows[i][cNama - 1]);
        const akunRow = cAkun > 0 ? (String(rows[i][cAkun - 1] || "").trim() || DEFAULT_AKUN) : akunTarget;
        if (namaRow && namaRow === needleNama && akunRow === akunTarget) {
          matchedIndices.push(i);
        }
      }

      if (matchedIndices.length > 0) {
        const primaryIdx = matchedIndices[0];
        const primaryRowNum = primaryIdx + 1;
        const primaryId = String(rows[primaryIdx][cId - 1] || "").trim() || String(data.id || ("STK-" + Date.now()));

        let totalStokEksisting = 0;
        let totalModalEksisting = 0;
        let ketGabungan = "";

        matchedIndices.forEach(idx => {
          const s = stokColMap["JumlahStok"] ? sanitizeNonNegativeNumber_(rows[idx][stokColMap["JumlahStok"] - 1]) : 0;
          const m = stokColMap["TotalNominal"] ? sanitizeNonNegativeNumber_(rows[idx][stokColMap["TotalNominal"] - 1]) : 0;
          const k = stokColMap["Keterangan"] ? String(rows[idx][stokColMap["Keterangan"] - 1] || "").trim() : "";
          totalStokEksisting += s;
          totalModalEksisting += m;
          if (k) {
            if (!ketGabungan) ketGabungan = k;
            else if (!ketGabungan.toLowerCase().includes(k.toLowerCase())) ketGabungan += " • " + k;
          }
        });

        if (keterangan) {
          if (!ketGabungan) ketGabungan = keterangan;
          else if (!ketGabungan.toLowerCase().includes(keterangan.toLowerCase())) ketGabungan += " • " + keterangan;
        }

        const stokSesudah = totalStokEksisting + jumlahTambah;
        const totalModalSesudah = totalModalEksisting + nominalTambah;
        const hargaSatuanRata = stokSesudah > 0 ? Math.round(totalModalSesudah / stokSesudah) : hargaSatuanInput;

        if (stokColMap["JumlahStok"]) sheetStok.getRange(primaryRowNum, stokColMap["JumlahStok"]).setValue(stokSesudah);
        if (stokColMap["HargaSatuan"]) sheetStok.getRange(primaryRowNum, stokColMap["HargaSatuan"]).setValue(hargaSatuanRata);
        if (stokColMap["TotalNominal"]) sheetStok.getRange(primaryRowNum, stokColMap["TotalNominal"]).setValue(totalModalSesudah);
        if (stokColMap["Keterangan"] && ketGabungan) sheetStok.getRange(primaryRowNum, stokColMap["Keterangan"]).setValue(amanTeks_(ketGabungan));
        if (stokColMap["DiperbaruiPada"]) sheetStok.getRange(primaryRowNum, stokColMap["DiperbaruiPada"]).setValue(amanTeks_(nowStr));

        for (let d = matchedIndices.length - 1; d >= 1; d--) {
          sheetStok.deleteRow(matchedIndices[d] + 1);
        }

        if (jumlahTambah > 0) {
          catatRiwayatStok_(sheetRiwayatStok, {
            idRiwayat: String(data.idRiwayat || ("RSTK-" + Date.now())),
            idBarang: primaryId,
            namaBarang: String(rows[primaryIdx][cNama - 1] || namaBarang).trim(),
            jumlahTambah: jumlahTambah,
            stokSesudah: stokSesudah,
            hargaSatuan: hargaSatuanInput || hargaSatuanRata,
            totalNominal: nominalTambah,
            keterangan: keterangan || "Restok / penambahan stok",
            akun: akunTarget,
            tanggalWaktu: waktuRiwayat
          });
        }

        if (requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
        return jsonResponse({
          status: "success",
          id: primaryId,
          merged: true,
          message: "Stok barang digabungkan di direktori dan dicatat di riwayat paling atas"
        });
      }

      const idStok = String(data.id || ("STK-" + Date.now()));
      const lastColStok = Math.max(sheetStok.getLastColumn(), 8);
      const rowValues = new Array(lastColStok).fill("");
      if (stokColMap["ID"]) rowValues[stokColMap["ID"] - 1] = amanTeks_(idStok);
      if (stokColMap["NamaBarang"]) rowValues[stokColMap["NamaBarang"] - 1] = amanTeks_(namaBarang);
      if (stokColMap["JumlahStok"]) rowValues[stokColMap["JumlahStok"] - 1] = jumlahTambah;
      if (stokColMap["HargaSatuan"]) rowValues[stokColMap["HargaSatuan"] - 1] = hargaSatuanInput;
      if (stokColMap["TotalNominal"]) rowValues[stokColMap["TotalNominal"] - 1] = nominalTambah;
      if (stokColMap["Keterangan"]) rowValues[stokColMap["Keterangan"] - 1] = amanTeks_(keterangan);
      if (stokColMap["Akun"]) rowValues[stokColMap["Akun"] - 1] = amanTeks_(akunTarget);
      if (stokColMap["DiperbaruiPada"]) rowValues[stokColMap["DiperbaruiPada"] - 1] = amanTeks_(nowStr);

      sheetStok.appendRow(rowValues);

      if (jumlahTambah > 0) {
        catatRiwayatStok_(sheetRiwayatStok, {
          idRiwayat: String(data.idRiwayat || ("RSTK-" + Date.now())),
          idBarang: idStok,
          namaBarang: namaBarang,
          jumlahTambah: jumlahTambah,
          stokSesudah: jumlahTambah,
          hargaSatuan: hargaSatuanInput,
          totalNominal: nominalTambah,
          keterangan: keterangan || "Barang baru",
          akun: akunTarget,
          tanggalWaktu: waktuRiwayat
        });
      }

      if (requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      return jsonResponse({ status: "success", id: idStok, merged: false, message: "Barang stok berhasil ditambahkan" });
    }

    if (action === "tambahRiwayatStok") {
      const targetId = String(data.id || "").trim();
      const akunTarget = String(data.akun || DEFAULT_AKUN).trim() || DEFAULT_AKUN;
      const jumlahTambah = sanitizeNonNegativeNumber_(data.jumlahTambah);
      if (!targetId || jumlahTambah <= 0) {
        return jsonResponse({ status: "rejected", message: "Barang dan jumlah tambah stok wajib valid" });
      }

      const nowStr = Utilities.formatDate(new Date(), ZONA_WAKTU, "yyyy-MM-dd HH:mm:ss");
      const waktuRiwayat = normalisasiWaktuRiwayatServer_(data.tanggalWaktu, nowStr);
      const stokColMap = getColumnIndexMap_(sheetStok);
      const cId = stokColMap["ID"] || 1;
      const cNama = stokColMap["NamaBarang"] || 2;
      const cAkun = stokColMap["Akun"] || 0;
      const rows = sheetStok.getDataRange().getValues();
      let foundIdx = -1;

      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][cId - 1]).trim() === targetId) {
          foundIdx = i;
          break;
        }
      }

      if (foundIdx === -1 && data.namaBarang) {
        const needle = normalizeNamaBarang_(data.namaBarang);
        for (let i = 1; i < rows.length; i++) {
          const akunRow = cAkun > 0 ? (String(rows[i][cAkun - 1] || "").trim() || DEFAULT_AKUN) : akunTarget;
          if (normalizeNamaBarang_(rows[i][cNama - 1]) === needle && akunRow === akunTarget) {
            foundIdx = i;
            break;
          }
        }
      }

      let found = false;
      if (foundIdx !== -1) {
        const rowNum = foundIdx + 1;
        const idBarangFinal = String(rows[foundIdx][cId - 1] || targetId).trim();
        const namaBarang = stokColMap["NamaBarang"] ? String(rows[foundIdx][stokColMap["NamaBarang"] - 1] || "").trim() : String(data.namaBarang || "");
        const stokLama = stokColMap["JumlahStok"] ? sanitizeNonNegativeNumber_(rows[foundIdx][stokColMap["JumlahStok"] - 1]) : 0;
        const modalLama = stokColMap["TotalNominal"] ? sanitizeNonNegativeNumber_(rows[foundIdx][stokColMap["TotalNominal"] - 1]) : 0;
        const hargaLama = stokColMap["HargaSatuan"] ? sanitizeNonNegativeNumber_(rows[foundIdx][stokColMap["HargaSatuan"] - 1]) : 0;

        const hargaSatuanBaru = data.hargaSatuan !== undefined && data.hargaSatuan !== null && data.hargaSatuan !== ""
          ? sanitizeNonNegativeNumber_(data.hargaSatuan)
          : (stokLama > 0 && modalLama > 0 ? Math.round(modalLama / stokLama) : hargaLama);

        const nominalTambah = data.totalNominalTambah !== undefined && data.totalNominalTambah !== null && data.totalNominalTambah !== ""
          ? sanitizeNonNegativeNumber_(data.totalNominalTambah)
          : Math.round(jumlahTambah * hargaSatuanBaru);

        const stokSesudah = stokLama + jumlahTambah;
        const totalModalSesudah = modalLama + nominalTambah;
        const hargaSatuanRata = stokSesudah > 0 ? Math.round(totalModalSesudah / stokSesudah) : hargaSatuanBaru;
        const ketRiwayat = String(data.keterangan || "").trim();

        if (stokColMap["JumlahStok"]) sheetStok.getRange(rowNum, stokColMap["JumlahStok"]).setValue(stokSesudah);
        if (stokColMap["HargaSatuan"]) sheetStok.getRange(rowNum, stokColMap["HargaSatuan"]).setValue(hargaSatuanRata);
        if (stokColMap["TotalNominal"]) sheetStok.getRange(rowNum, stokColMap["TotalNominal"]).setValue(totalModalSesudah);
        if (stokColMap["DiperbaruiPada"]) sheetStok.getRange(rowNum, stokColMap["DiperbaruiPada"]).setValue(amanTeks_(nowStr));

        catatRiwayatStok_(sheetRiwayatStok, {
          idRiwayat: String(data.idRiwayat || ("RSTK-" + Date.now())),
          idBarang: idBarangFinal,
          namaBarang: namaBarang,
          jumlahTambah: jumlahTambah,
          stokSesudah: stokSesudah,
          hargaSatuan: hargaSatuanBaru,
          totalNominal: nominalTambah,
          keterangan: ketRiwayat || "Restok barang",
          akun: akunTarget,
          tanggalWaktu: waktuRiwayat
        });

        found = true;
      }

      if (found && requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      return jsonResponse({
        status: found ? "success" : "not_found",
        message: found ? "Penambahan stok dan riwayat berhasil disimpan" : "Barang stok tidak ditemukan"
      });
    }

    if (action === "editStok") {
      const targetId = String(data.id || "").trim();
      const akunTarget = String(data.akun || DEFAULT_AKUN).trim() || DEFAULT_AKUN;
      const namaBarang = String(data.namaBarang || "").trim();
      if (!namaBarang) {
        return jsonResponse({ status: "rejected", message: "Nama barang wajib diisi" });
      }
      const jumlahStok = sanitizeNonNegativeNumber_(data.jumlahStok);
      const hargaSatuan = sanitizeNonNegativeNumber_(data.hargaSatuan);
      const totalNominal = data.totalNominal !== undefined && data.totalNominal !== null && data.totalNominal !== ""
        ? sanitizeNonNegativeNumber_(data.totalNominal)
        : (jumlahStok * hargaSatuan);
      const keterangan = String(data.keterangan || "").trim();
      const nowStr = Utilities.formatDate(new Date(), ZONA_WAKTU, "yyyy-MM-dd HH:mm:ss");

      const stokColMap = getColumnIndexMap_(sheetStok);
      const cId = stokColMap["ID"] || 1;
      const cNama = stokColMap["NamaBarang"] || 2;
      const cAkun = stokColMap["Akun"] || 0;
      const rows = sheetStok.getDataRange().getValues();
      const needleNama = normalizeNamaBarang_(namaBarang);

      let targetIdx = -1;
      let duplicateIdx = -1;

      for (let i = 1; i < rows.length; i++) {
        const rid = String(rows[i][cId - 1]).trim();
        const rNama = normalizeNamaBarang_(rows[i][cNama - 1]);
        const rAkun = cAkun > 0 ? (String(rows[i][cAkun - 1] || "").trim() || DEFAULT_AKUN) : akunTarget;
        if (rid === targetId) {
          targetIdx = i;
        } else if (rNama === needleNama && rAkun === akunTarget && duplicateIdx === -1) {
          duplicateIdx = i;
        }
      }

      if (targetIdx === -1) {
        return jsonResponse({ status: "not_found", message: "Barang stok tidak ditemukan" });
      }

      if (duplicateIdx !== -1) {
        const dupRowNum = duplicateIdx + 1;
        const stokDup = stokColMap["JumlahStok"] ? sanitizeNonNegativeNumber_(rows[duplicateIdx][stokColMap["JumlahStok"] - 1]) : 0;
        const modalDup = stokColMap["TotalNominal"] ? sanitizeNonNegativeNumber_(rows[duplicateIdx][stokColMap["TotalNominal"] - 1]) : 0;
        const ketDup = stokColMap["Keterangan"] ? String(rows[duplicateIdx][stokColMap["Keterangan"] - 1] || "").trim() : "";

        const stokGabung = stokDup + jumlahStok;
        const modalGabung = modalDup + totalNominal;
        const hargaRata = stokGabung > 0 ? Math.round(modalGabung / stokGabung) : hargaSatuan;
        const ketGabung = keterangan && ketDup && !ketDup.toLowerCase().includes(keterangan.toLowerCase())
          ? `${ketDup} • ${keterangan}`
          : (ketDup || keterangan);

        if (stokColMap["JumlahStok"]) sheetStok.getRange(dupRowNum, stokColMap["JumlahStok"]).setValue(stokGabung);
        if (stokColMap["HargaSatuan"]) sheetStok.getRange(dupRowNum, stokColMap["HargaSatuan"]).setValue(hargaRata);
        if (stokColMap["TotalNominal"]) sheetStok.getRange(dupRowNum, stokColMap["TotalNominal"]).setValue(modalGabung);
        if (stokColMap["Keterangan"] && ketGabung) sheetStok.getRange(dupRowNum, stokColMap["Keterangan"]).setValue(amanTeks_(ketGabung));
        if (stokColMap["DiperbaruiPada"]) sheetStok.getRange(dupRowNum, stokColMap["DiperbaruiPada"]).setValue(amanTeks_(nowStr));

        sheetStok.deleteRow(targetIdx + 1);
        if (requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
        return jsonResponse({ status: "success", merged: true, message: "Item digabungkan ke barang bernama sama yang sudah ada" });
      }

      const rowNum = targetIdx + 1;
      if (stokColMap["NamaBarang"]) sheetStok.getRange(rowNum, stokColMap["NamaBarang"]).setValue(amanTeks_(namaBarang));
      if (stokColMap["JumlahStok"]) sheetStok.getRange(rowNum, stokColMap["JumlahStok"]).setValue(jumlahStok);
      if (stokColMap["HargaSatuan"]) sheetStok.getRange(rowNum, stokColMap["HargaSatuan"]).setValue(hargaSatuan);
      if (stokColMap["TotalNominal"]) sheetStok.getRange(rowNum, stokColMap["TotalNominal"]).setValue(totalNominal);
      if (stokColMap["Keterangan"]) sheetStok.getRange(rowNum, stokColMap["Keterangan"]).setValue(amanTeks_(keterangan));
      if (stokColMap["DiperbaruiPada"]) sheetStok.getRange(rowNum, stokColMap["DiperbaruiPada"]).setValue(amanTeks_(nowStr));

      if (requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      return jsonResponse({
        status: "success",
        message: "Data barang stok berhasil diperbarui"
      });
    }

    if (action === "sesuaikanStok") {
      const targetId = String(data.id || "").trim();
      const akunTarget = String(data.akun || DEFAULT_AKUN).trim() || DEFAULT_AKUN;
      const delta = Number(data.delta || 0);
      const nowStr = Utilities.formatDate(new Date(), ZONA_WAKTU, "yyyy-MM-dd HH:mm:ss");
      const waktuRiwayat = normalisasiWaktuRiwayatServer_(data.tanggalWaktu, nowStr);

      const stokColMap = getColumnIndexMap_(sheetStok);
      const cId = stokColMap["ID"] || 1;
      const rows = sheetStok.getDataRange().getValues();
      let found = false;

      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][cId - 1]).trim() === targetId) {
          const rowNum = i + 1;
          const namaBarang = stokColMap["NamaBarang"] ? String(rows[i][stokColMap["NamaBarang"] - 1] || "").trim() : "";
          const stokLama = stokColMap["JumlahStok"] ? sanitizeNonNegativeNumber_(rows[i][stokColMap["JumlahStok"] - 1]) : 0;
          const hargaSatuan = stokColMap["HargaSatuan"] ? sanitizeNonNegativeNumber_(rows[i][stokColMap["HargaSatuan"] - 1]) : 0;
          const stokBaru = data.jumlahStokBaru !== undefined && data.jumlahStokBaru !== null && data.jumlahStokBaru !== ""
            ? sanitizeNonNegativeNumber_(data.jumlahStokBaru)
            : Math.max(0, stokLama + (isNaN(delta) ? 0 : delta));
          const totalBaru = data.totalNominalBaru !== undefined && data.totalNominalBaru !== null && data.totalNominalBaru !== ""
            ? sanitizeNonNegativeNumber_(data.totalNominalBaru)
            : (stokBaru * hargaSatuan);

          if (stokColMap["JumlahStok"]) sheetStok.getRange(rowNum, stokColMap["JumlahStok"]).setValue(stokBaru);
          if (stokColMap["TotalNominal"]) sheetStok.getRange(rowNum, stokColMap["TotalNominal"]).setValue(totalBaru);
          if (stokColMap["DiperbaruiPada"]) sheetStok.getRange(rowNum, stokColMap["DiperbaruiPada"]).setValue(amanTeks_(nowStr));

          const selisihTambah = stokBaru - stokLama;
          if (selisihTambah > 0) {
            catatRiwayatStok_(sheetRiwayatStok, {
              idRiwayat: String(data.idRiwayat || ("RSTK-" + Date.now())),
              idBarang: targetId,
              namaBarang: namaBarang,
              jumlahTambah: selisihTambah,
              stokSesudah: stokBaru,
              hargaSatuan: hargaSatuan,
              totalNominal: Math.round(selisihTambah * hargaSatuan),
              keterangan: String(data.keterangan || "Tambah cepat (+1)").trim(),
              akun: akunTarget,
              tanggalWaktu: waktuRiwayat
            });
          }

          found = true;
          break;
        }
      }

      if (found && requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      return jsonResponse({
        status: found ? "success" : "not_found",
        message: found ? "Jumlah stok berhasil disesuaikan" : "Barang stok tidak ditemukan"
      });
    }

    if (action === "hapusRiwayatStok") {
      const targetIdRiwayat = String(data.idRiwayat || data.id || "").trim();
      const rColMap = getColumnIndexMap_(sheetRiwayatStok);
      const cId = rColMap["ID_Riwayat"] || 1;
      const rows = sheetRiwayatStok.getDataRange().getValues();
      let found = false;

      for (let i = rows.length - 1; i >= 1; i--) {
        if (String(rows[i][cId - 1]).trim() === targetIdRiwayat) {
          sheetRiwayatStok.deleteRow(i + 1);
          found = true;
          break;
        }
      }

      if (found && requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      return jsonResponse({
        status: found ? "success" : "not_found",
        message: found ? "Riwayat stok berhasil dihapus" : "Riwayat stok tidak ditemukan"
      });
    }

    if (action === "hapusStok") {
      const targetId = String(data.id || "").trim();
      const stokColMap = getColumnIndexMap_(sheetStok);
      const cId = stokColMap["ID"] || 1;
      const rows = sheetStok.getDataRange().getValues();
      let found = false;

      for (let i = rows.length - 1; i >= 1; i--) {
        if (String(rows[i][cId - 1]).trim() === targetId) {
          sheetStok.deleteRow(i + 1);
          found = true;
          break;
        }
      }

      if (found && requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      return jsonResponse({
        status: found ? "success" : "not_found",
        message: found ? "Barang stok berhasil dihapus" : "Barang stok tidak ditemukan"
      });
    }

    // =====================================================
    // AKSI TRANSAKSI PENJUALAN, PIUTANG & HUTANG
    // =====================================================
    const colMap = getColumnIndexMap_(sheet);
    const colId = colMap["ID"] || 1;
    const colTanggal = colMap["Tanggal"] || 0;
    const colNama = colMap["Nama"] || 0;
    const colKategori = colMap["Kategori"] || 0;
    const colJumlah = colMap["Jumlah"] || 0;
    const colJumlahAwal = colMap["JumlahAwal"] || 0;
    const colKeterangan = colMap["Keterangan"] || 0;
    const colAkun = colMap["Akun"] || 0;
    const colTanggalPelunasan = colMap["TanggalPelunasan"] || 0;
    const colIdBarang = colMap["ID_Barang"] || 0;
    const colQtyTerjual = colMap["QtyTerjual"] || 0;

    if (action === "tambah") {
      const akunTarget = String(data.akun || DEFAULT_AKUN).trim() || DEFAULT_AKUN;
      const idBaru = String(data.id || ("TRX-" + Date.now())).trim();
      const namaBaru = String(data.nama || "").trim();
      const tglValid = validasiTanggalDDMMYYYY_(data.tanggal);
      if (!tglValid) {
        return jsonResponse({ status: "rejected", message: "Format tanggal tidak valid. Gunakan format DD-MM-YYYY." });
      }
      if (!namaBaru) {
        return jsonResponse({ status: "rejected", message: "Nama pihak wajib diisi." });
      }
      const jumlahBersih = parseNominalPositifStrict_(data.jumlah);
      if (jumlahBersih === null) {
        return jsonResponse({ status: "rejected", message: "Nominal transaksi harus berupa angka lebih dari 0." });
      }
      const jumlahAwalBersih = data.jumlahAwal !== undefined && data.jumlahAwal !== null && data.jumlahAwal !== ""
        ? parseNominalPositifStrict_(data.jumlahAwal)
        : jumlahBersih;
      if (jumlahAwalBersih === null) {
        return jsonResponse({ status: "rejected", message: "Nominal awal transaksi tidak valid." });
      }

      const tglPelunasanRaw = String(data.tanggalPelunasan || "").trim();
      let tglPelunasanValid = "";
      if (tglPelunasanRaw) {
        tglPelunasanValid = validasiTanggalDDMMYYYY_(tglPelunasanRaw);
        if (!tglPelunasanValid) {
          return jsonResponse({ status: "rejected", message: "Format tanggal pelunasan tidak valid. Gunakan DD-MM-YYYY." });
        }
      }

      const kategoriInput = String(data.kategori || "Piutang").trim();

      // Validasi ID unik di sheet Transaksi SEBELUM mengubah apa pun
      const trxRows = sheet.getDataRange().getValues();
      for (let i = 1; i < trxRows.length; i++) {
        if (String(trxRows[i][colId - 1] || "").trim().replace(/^'/, "") === idBaru) {
          return jsonResponse({ status: "rejected", message: "ID transaksi sudah terdaftar: " + idBaru });
        }
      }

      // Validasi barang, pemilik, dan jumlah stok SEBELUM mengubah apa pun
      const idBarangJual = String(data.idBarang || "").trim();
      const qtyJual = sanitizeNonNegativeNumber_(data.jumlahTerjual);
      if (idBarangJual && qtyJual > 0) {
        if (!sheetStok) {
          return jsonResponse({ status: "rejected", message: "Sheet stok tidak ditemukan." });
        }
        const stokColMap = getColumnIndexMap_(sheetStok);
        const cStokId = stokColMap["ID"] || 1;
        const cStokAkun = stokColMap["Akun"] || 0;
        const cStokQty = stokColMap["JumlahStok"] || 0;
        const stokRows = sheetStok.getDataRange().getValues();
        let stokIdx = -1;
        for (let i = 1; i < stokRows.length; i++) {
          if (String(stokRows[i][cStokId - 1] || "").trim().replace(/^'/, "") === idBarangJual) {
            stokIdx = i;
            break;
          }
        }
        if (stokIdx === -1) {
          return jsonResponse({ status: "rejected", message: "Barang tidak ditemukan di stok." });
        }
        const akunBarang = cStokAkun > 0 ? (String(stokRows[stokIdx][cStokAkun - 1] || "").trim().replace(/^'/, "") || DEFAULT_AKUN) : DEFAULT_AKUN;
        if (akunBarang !== akunLogin) {
          return jsonResponse({ status: "rejected", message: "Barang stok bukan milik akun Anda." });
        }
        const stokTersedia = cStokQty > 0 ? sanitizeNonNegativeNumber_(stokRows[stokIdx][cStokQty - 1]) : 0;
        if (qtyJual > stokTersedia) {
          return jsonResponse({
            status: "rejected",
            message: "Stok barang tidak mencukupi (tersedia: " + stokTersedia + ", diminta: " + qtyJual + ")."
          });
        }

        const resPotong = ubahStokBarangDelta_(sheetStok, idBarangJual, -qtyJual);
        if (!resPotong.ok) {
          return jsonResponse({
            status: "rejected",
            message: resPotong.message || "Stok barang tidak dapat dikurangi."
          });
        }
      }

      const lastCol = Math.max(sheet.getLastColumn(), 11);
      const rowValues = new Array(lastCol).fill("");
      if (colId > 0) rowValues[colId - 1] = amanTeks_(idBaru);
      if (colTanggal > 0) rowValues[colTanggal - 1] = amanTeks_(tglValid);
      if (colNama > 0) rowValues[colNama - 1] = amanTeks_(namaBaru);
      if (colKategori > 0) rowValues[colKategori - 1] = amanTeks_(kategoriInput);
      if (colJumlah > 0) rowValues[colJumlah - 1] = jumlahBersih;
      if (colJumlahAwal > 0) rowValues[colJumlahAwal - 1] = jumlahAwalBersih;
      if (colKeterangan > 0) rowValues[colKeterangan - 1] = amanTeks_(String(data.keterangan || "").trim());
      if (colAkun > 0) rowValues[colAkun - 1] = amanTeks_(akunTarget);
      if (colTanggalPelunasan > 0 && tglPelunasanValid) rowValues[colTanggalPelunasan - 1] = amanTeks_(tglPelunasanValid);
      if (colIdBarang > 0 && idBarangJual && qtyJual > 0) rowValues[colIdBarang - 1] = amanTeks_(idBarangJual);
      if (colQtyTerjual > 0 && idBarangJual && qtyJual > 0) rowValues[colQtyTerjual - 1] = qtyJual;

      sheet.appendRow(rowValues);
      if (requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      return jsonResponse({ status: "success", message: "Transaksi berhasil ditambahkan" });
    }

    if (action === "alihkanPiutang") {
      const akunTarget = String(data.akun || DEFAULT_AKUN).trim() || DEFAULT_AKUN;
      const penerimaNama = String(data.penerimaNama || "").trim();
      if (!penerimaNama) {
        return jsonResponse({ status: "rejected", message: "Nama pihak penerima pengalihan wajib diisi." });
      }
      const tglAlih = validasiTanggalDDMMYYYY_(data.tanggal);
      if (!tglAlih) {
        return jsonResponse({ status: "rejected", message: "Format tanggal pengalihan tidak valid. Gunakan DD-MM-YYYY." });
      }
      const itemsInput = Array.isArray(data.items) ? data.items : [];
      if (itemsInput.length === 0) {
        return jsonResponse({ status: "rejected", message: "Tidak ada piutang yang dipilih untuk dialihkan." });
      }

      const rows = sheet.getDataRange().getValues();
      const rowIndexById = {};
      for (let i = 1; i < rows.length; i++) {
        const rid = String(rows[i][colId - 1] || "").trim().replace(/^'/, "");
        if (rid) rowIndexById[rid] = i;
      }

      // TAHAP 1: Validasi SEMUA item terlebih dahulu. Satu gagal -> semua ditolak.
      const seenSourceIds = {};
      const seenNewIds = {};
      const daftarSiap = [];

      for (let k = 0; k < itemsInput.length; k++) {
        const reqItem = itemsInput[k] || {};
        const srcId = String(reqItem.sourceId || reqItem.id || "").trim();
        if (!srcId) {
          return jsonResponse({ status: "rejected", message: "Item ke-" + (k + 1) + ": ID sumber wajib diisi." });
        }
        if (seenSourceIds[srcId]) {
          return jsonResponse({ status: "rejected", message: "ID transaksi ganda dalam pengalihan: " + srcId });
        }
        seenSourceIds[srcId] = true;

        const rowIdx = rowIndexById[srcId];
        if (rowIdx === undefined) {
          return jsonResponse({ status: "rejected", message: "Piutang tidak ditemukan: " + srcId });
        }

        const akunRow = colAkun > 0 ? (String(rows[rowIdx][colAkun - 1] || "").trim().replace(/^'/, "") || DEFAULT_AKUN) : DEFAULT_AKUN;
        if (akunRow !== akunLogin) {
          return jsonResponse({ status: "rejected", message: "Piutang bukan milik akun Anda: " + srcId });
        }

        const katLama = colKategori > 0 ? String(rows[rowIdx][colKategori - 1] || "") : "";
        if (katLama.includes("Lunas")) {
          return jsonResponse({ status: "rejected", message: "Piutang sudah berstatus Lunas: " + srcId });
        }

        const sisaLama = colJumlah > 0 ? sanitizeNonNegativeNumber_(rows[rowIdx][colJumlah - 1]) : 0;
        const nominalAlih = reqItem.nominalAlih !== undefined && reqItem.nominalAlih !== null
          ? parseNominalPositifStrict_(reqItem.nominalAlih)
          : sisaLama;

        if (nominalAlih === null || nominalAlih <= 0) {
          return jsonResponse({ status: "rejected", message: "Nominal pengalihan tidak valid untuk ID " + srcId });
        }
        if (nominalAlih > sisaLama) {
          return jsonResponse({
            status: "rejected",
            message: "Nominal pengalihan (" + nominalAlih + ") melebihi sisa (" + sisaLama + ") untuk ID " + srcId
          });
        }

        const newId = String(reqItem.newId || ("TRX-" + Date.now() + "-" + (k + 1))).trim();
        if (seenNewIds[newId] || rowIndexById[newId] !== undefined) {
          return jsonResponse({ status: "rejected", message: "ID transaksi baru ganda/sudah ada: " + newId });
        }
        seenNewIds[newId] = true;

        const namaAsal = colNama > 0 ? String(rows[rowIdx][colNama - 1] || "").trim() : "";
        const ketAsal = colKeterangan > 0 ? String(rows[rowIdx][colKeterangan - 1] || "").trim() : "";
        const jumlahAwalLama = colJumlahAwal > 0 ? sanitizeNonNegativeNumber_(rows[rowIdx][colJumlahAwal - 1]) : 0;
        const ketBaru = String(
          reqItem.keteranganBaru ||
          `Titip bayar dari ${namaAsal || "Pihak Lain"}${ketAsal ? " (" + ketAsal + ")" : ""}`
        ).trim();

        daftarSiap.push({
          rowNum: rowIdx + 1,
          srcId: srcId,
          newId: newId,
          sisaLama: sisaLama,
          jumlahAwalLama: jumlahAwalLama,
          nominalAlih: nominalAlih,
          sisaSumberBaru: Math.max(0, sisaLama - nominalAlih),
          ketAsal: ketAsal,
          ketBaru: ketBaru
        });
      }

      // TAHAP 2: Tulis semua perubahan yang sudah lolos validasi
      const lastCol = Math.max(sheet.getLastColumn(), 11);
      let totalDialihkan = 0;

      for (let m = 0; m < daftarSiap.length; m++) {
        const it = daftarSiap[m];
        if (colJumlahAwal > 0 && it.jumlahAwalLama === 0 && it.sisaLama > 0) {
          sheet.getRange(it.rowNum, colJumlahAwal).setValue(it.sisaLama);
        }
        if (colJumlah > 0) {
          sheet.getRange(it.rowNum, colJumlah).setValue(it.sisaSumberBaru);
        }
        if (it.sisaSumberBaru === 0) {
          if (colKategori > 0) sheet.getRange(it.rowNum, colKategori).setValue(amanTeks_("Piutang Lunas"));
          if (colTanggalPelunasan > 0) sheet.getRange(it.rowNum, colTanggalPelunasan).setValue(amanTeks_(tglAlih));
        }
        if (colKeterangan > 0) {
          const catatanLunas = `Dibayar lewat ${penerimaNama} (${tglAlih})`;
          const ketGabung = it.ketAsal ? `${it.ketAsal} • ${catatanLunas}` : catatanLunas;
          sheet.getRange(it.rowNum, colKeterangan).setValue(amanTeks_(ketGabung));
        }

        const newRow = new Array(lastCol).fill("");
        if (colId > 0) newRow[colId - 1] = amanTeks_(it.newId);
        if (colTanggal > 0) newRow[colTanggal - 1] = amanTeks_(tglAlih);
        if (colNama > 0) newRow[colNama - 1] = amanTeks_(penerimaNama);
        if (colKategori > 0) newRow[colKategori - 1] = amanTeks_("Piutang");
        if (colJumlah > 0) newRow[colJumlah - 1] = it.nominalAlih;
        if (colJumlahAwal > 0) newRow[colJumlahAwal - 1] = it.nominalAlih;
        if (colKeterangan > 0) newRow[colKeterangan - 1] = amanTeks_(it.ketBaru);
        if (colAkun > 0) newRow[colAkun - 1] = amanTeks_(akunTarget);

        sheet.appendRow(newRow);
        totalDialihkan += it.nominalAlih;
      }

      if (requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      return jsonResponse({
        status: "success",
        count: daftarSiap.length,
        total: totalDialihkan,
        message: `${daftarSiap.length} piutang (${totalDialihkan}) berhasil dialihkan ke ${penerimaNama}`
      });
    }

    if (action === "editSemuaDetail") {
      const targetId = String(data.id || "").trim();
      const tglValid = validasiTanggalDDMMYYYY_(data.tanggal);
      if (!tglValid) {
        return jsonResponse({ status: "rejected", message: "Format tanggal tidak valid. Gunakan format DD-MM-YYYY." });
      }
      const namaBaru = String(data.nama || "").trim();
      if (!namaBaru) {
        return jsonResponse({ status: "rejected", message: "Nama pihak wajib diisi." });
      }
      const jmlBersih = sanitizeNonNegativeNumber_(data.jumlah);
      const rows = sheet.getDataRange().getValues();
      let found = false;

      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][colId - 1]).trim().replace(/^'/, "") === targetId) {
          const rowNum = i + 1;
          const katLama = colKategori > 0 ? String(rows[i][colKategori - 1] || data.kategori || "") : String(data.kategori || "");
          let katBaru = String(data.kategori || katLama);
          if (jmlBersih === 0 && !katBaru.includes("Lunas")) {
            katBaru = katBaru.includes("Piutang") ? "Piutang Lunas" : "Hutang Lunas";
          }

          const jumlahAwalLama = colJumlahAwal > 0 ? sanitizeNonNegativeNumber_(rows[i][colJumlahAwal - 1]) : 0;
          const jumlahLama = colJumlah > 0 ? sanitizeNonNegativeNumber_(rows[i][colJumlah - 1]) : 0;
          const jumlahAwalBaru = data.jumlahAwal !== undefined && data.jumlahAwal !== null && data.jumlahAwal !== ""
            ? sanitizeNonNegativeNumber_(data.jumlahAwal)
            : (jumlahAwalLama > 0 ? jumlahAwalLama : Math.max(jumlahLama, jmlBersih));

          // Sebelum menimpa keterangan, pindahkan tag [STK:id|QTY:n] lama ke kolom baru jika kolom baru masih kosong
          const idBarangExisting = colIdBarang > 0 ? String(rows[i][colIdBarang - 1] || "").trim().replace(/^'/, "") : "";
          const qtyExisting = colQtyTerjual > 0 ? sanitizeNonNegativeNumber_(rows[i][colQtyTerjual - 1]) : 0;
          if ((!idBarangExisting || qtyExisting <= 0) && colKeterangan > 0) {
            const ketLama = String(rows[i][colKeterangan - 1] || "");
            const metaTag = ekstrakMetaStokServer_(ketLama);
            if (metaTag && metaTag.idBarang && metaTag.qty > 0) {
              if (colIdBarang > 0) sheet.getRange(rowNum, colIdBarang).setValue(amanTeks_(metaTag.idBarang));
              if (colQtyTerjual > 0) sheet.getRange(rowNum, colQtyTerjual).setValue(metaTag.qty);
            }
          }

          if (colTanggal > 0) sheet.getRange(rowNum, colTanggal).setValue(amanTeks_(tglValid));
          if (colNama > 0) sheet.getRange(rowNum, colNama).setValue(amanTeks_(namaBaru));
          if (colKategori > 0) sheet.getRange(rowNum, colKategori).setValue(amanTeks_(katBaru));
          if (colJumlah > 0) sheet.getRange(rowNum, colJumlah).setValue(jmlBersih);
          if (colJumlahAwal > 0) sheet.getRange(rowNum, colJumlahAwal).setValue(jumlahAwalBaru);
          if (colKeterangan > 0) sheet.getRange(rowNum, colKeterangan).setValue(amanTeks_(String(data.keterangan || "").trim()));

          found = true;
          break;
        }
      }

      if (found && requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      return jsonResponse({
        status: found ? "success" : "not_found",
        message: found ? "Detail transaksi berhasil diperbarui" : "Transaksi tidak ditemukan"
      });
    }

    if (action === "editKategori") {
      const targetId = String(data.id || "").trim();
      const tglLunasRaw = String(data.tanggalPelunasan || "").trim();
      let tglLunasValid = "";
      if (tglLunasRaw) {
        tglLunasValid = validasiTanggalDDMMYYYY_(tglLunasRaw);
        if (!tglLunasValid) {
          return jsonResponse({ status: "rejected", message: "Format tanggal pelunasan tidak valid. Gunakan DD-MM-YYYY." });
        }
      }
      const rows = sheet.getDataRange().getValues();
      let found = false;

      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][colId - 1]).trim().replace(/^'/, "") === targetId) {
          const rowNum = i + 1;
          const katLama = colKategori > 0 ? String(rows[i][colKategori - 1] || "") : "";
          const katBaru = String(data.kategoriBaru || (katLama.includes("Piutang") ? "Piutang Lunas" : "Hutang Lunas"));

          if (colKategori > 0) sheet.getRange(rowNum, colKategori).setValue(amanTeks_(katBaru));
          if (colTanggalPelunasan > 0 && tglLunasValid) sheet.getRange(rowNum, colTanggalPelunasan).setValue(amanTeks_(tglLunasValid));

          found = true;
          break;
        }
      }

      if (found && requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      return jsonResponse({
        status: found ? "success" : "not_found",
        message: found ? "Status pelunasan diperbarui" : "Transaksi tidak ditemukan"
      });
    }

    if (action === "editKategoriBatch") {
      const ids = Array.isArray(data.ids) ? data.ids.map(x => String(x).trim()) : [];
      const tglLunasRaw = String(data.tanggalPelunasan || "").trim();
      let tglLunasValid = "";
      if (tglLunasRaw) {
        tglLunasValid = validasiTanggalDDMMYYYY_(tglLunasRaw);
        if (!tglLunasValid) {
          return jsonResponse({ status: "rejected", message: "Format tanggal pelunasan tidak valid. Gunakan DD-MM-YYYY." });
        }
      }
      const rows = sheet.getDataRange().getValues();
      let updatedCount = 0;

      for (let i = 1; i < rows.length; i++) {
        const rowId = String(rows[i][colId - 1]).trim().replace(/^'/, "");
        if (ids.includes(rowId)) {
          const rowNum = i + 1;
          const katLama = colKategori > 0 ? String(rows[i][colKategori - 1] || "") : "";
          const katBaru = katLama.includes("Piutang") ? "Piutang Lunas" : "Hutang Lunas";

          if (colKategori > 0) sheet.getRange(rowNum, colKategori).setValue(amanTeks_(katBaru));
          if (colTanggalPelunasan > 0 && tglLunasValid) sheet.getRange(rowNum, colTanggalPelunasan).setValue(amanTeks_(tglLunasValid));
          updatedCount++;
        }
      }

      if (requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      return jsonResponse({
        status: "success",
        updatedCount: updatedCount,
        message: `${updatedCount} transaksi berhasil dilunaskan`
      });
    }

    if (action === "editCicilan") {
      const targetId = String(data.id || "").trim();
      if (!targetId) {
        return jsonResponse({ status: "rejected", message: "ID transaksi wajib diisi." });
      }
      const riwayatInput = Array.isArray(data.riwayatCicilan) ? data.riwayatCicilan : [];

      const rows = sheet.getDataRange().getValues();
      let foundIdx = -1;
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][colId - 1]).trim().replace(/^'/, "") === targetId) {
          foundIdx = i;
          break;
        }
      }
      if (foundIdx === -1) {
        return jsonResponse({ status: "rejected", message: "Transaksi tidak ditemukan." });
      }

      const jumlahLama = colJumlah > 0 ? sanitizeNonNegativeNumber_(rows[foundIdx][colJumlah - 1]) : 0;
      const jumlahAwalLama = colJumlahAwal > 0 ? sanitizeNonNegativeNumber_(rows[foundIdx][colJumlahAwal - 1]) : 0;
      const jumlahAwalServer = jumlahAwalLama > 0 ? jumlahAwalLama : jumlahLama;

      // TAHAP 1: Validasi seluruh riwayat cicilan dulu & hitung sisa di server
      let totalCicilServer = 0;
      const riwayatSiap = [];

      for (let k = 0; k < riwayatInput.length; k++) {
        const r = riwayatInput[k] || {};
        const tglCicilValid = validasiTanggalDDMMYYYY_(r.tanggal);
        if (!tglCicilValid) {
          return jsonResponse({
            status: "rejected",
            message: "Cicilan ke-" + (k + 1) + ": format tanggal tidak valid. Gunakan DD-MM-YYYY."
          });
        }
        const nom = parseNominalPositifStrict_(r.nominal);
        if (nom === null) {
          return jsonResponse({
            status: "rejected",
            message: "Cicilan ke-" + (k + 1) + ": nominal harus berupa angka lebih dari 0."
          });
        }
        totalCicilServer += nom;
        if (totalCicilServer > jumlahAwalServer) {
          return jsonResponse({
            status: "rejected",
            message: "Total cicilan (" + totalCicilServer + ") melebihi nominal awal (" + jumlahAwalServer + ")."
          });
        }
        riwayatSiap.push([
          amanTeks_(targetId),
          amanTeks_(tglCicilValid),
          nom,
          jumlahAwalServer - totalCicilServer
        ]);
      }

      // Abaikan sisaJumlah dari klien; hitung selalu di server
      const sisaBaru = jumlahAwalServer - totalCicilServer;
      const rowNum = foundIdx + 1;
      const katLama = colKategori > 0 ? String(rows[foundIdx][colKategori - 1] || "") : "";
      const katAsli = katLama.replace(" Lunas", "") || "Piutang";
      const katBaru = sisaBaru === 0 ? `${katAsli} Lunas` : katAsli;

      // TAHAP 2: Hapus riwayat lama & tulis data baru yang sudah lengkap
      deleteRiwayatByTrxId_(sheetRiwayat, targetId);
      riwayatSiap.forEach(baris => {
        sheetRiwayat.appendRow(baris);
      });

      if (colJumlahAwal > 0 && jumlahAwalLama === 0 && jumlahAwalServer > 0) {
        sheet.getRange(rowNum, colJumlahAwal).setValue(jumlahAwalServer);
      }
      if (colJumlah > 0) {
        sheet.getRange(rowNum, colJumlah).setValue(sisaBaru);
      }
      if (colKategori > 0) {
        sheet.getRange(rowNum, colKategori).setValue(amanTeks_(katBaru));
      }
      if (colTanggalPelunasan > 0 && sisaBaru > 0) {
        sheet.getRange(rowNum, colTanggalPelunasan).setValue("");
      }

      if (requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      return jsonResponse({
        status: "success",
        sisaJumlah: sisaBaru,
        jumlahAwal: jumlahAwalServer,
        message: "Riwayat cicilan berhasil diperbarui"
      });
    }

    if (action === "cicil") {
      const targetId = String(data.id || "").trim();
      if (!targetId) {
        return jsonResponse({ status: "rejected", message: "ID transaksi wajib diisi." });
      }
      const nominalCicil = parseNominalPositifStrict_(data.nominalCicilan);
      if (nominalCicil === null) {
        return jsonResponse({ status: "rejected", message: "Nominal cicilan harus berupa angka lebih dari 0." });
      }
      const tglCicil = validasiTanggalDDMMYYYY_(data.tanggal);
      if (!tglCicil) {
        return jsonResponse({ status: "rejected", message: "Format tanggal cicilan tidak valid. Gunakan DD-MM-YYYY." });
      }
      const rows = sheet.getDataRange().getValues();
      let foundIdx = -1;

      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][colId - 1]).trim().replace(/^'/, "") === targetId) {
          foundIdx = i;
          break;
        }
      }

      if (foundIdx === -1) {
        return jsonResponse({ status: "rejected", message: "Transaksi tidak ditemukan." });
      }

      const akunRow = colAkun > 0 ? (String(rows[foundIdx][colAkun - 1] || "").trim().replace(/^'/, "") || DEFAULT_AKUN) : DEFAULT_AKUN;
      if (akunRow !== akunLogin) {
        return jsonResponse({ status: "rejected", message: "Transaksi bukan milik akun Anda." });
      }

      const katLama = colKategori > 0 ? String(rows[foundIdx][colKategori - 1] || "") : "";
      if (katLama.includes("Lunas")) {
        return jsonResponse({ status: "rejected", message: "Transaksi sudah berstatus Lunas." });
      }

      const jumlahLama = colJumlah > 0 ? sanitizeNonNegativeNumber_(rows[foundIdx][colJumlah - 1]) : 0;
      if (nominalCicil > jumlahLama) {
        return jsonResponse({
          status: "rejected",
          message: "Nominal cicilan (" + nominalCicil + ") melebihi sisa tagihan (" + jumlahLama + ")."
        });
      }

      const sisaBaru = jumlahLama - nominalCicil;
      const jumlahAwalLama = colJumlahAwal > 0 ? sanitizeNonNegativeNumber_(rows[foundIdx][colJumlahAwal - 1]) : 0;
      const rowNum = foundIdx + 1;

      if (colJumlahAwal > 0 && jumlahAwalLama === 0 && jumlahLama > 0) {
        sheet.getRange(rowNum, colJumlahAwal).setValue(jumlahLama);
      }
      if (colJumlah > 0) {
        sheet.getRange(rowNum, colJumlah).setValue(sisaBaru);
      }
      if (sisaBaru === 0 && colKategori > 0) {
        const katLunas = katLama.includes("Piutang") ? "Piutang Lunas" : "Hutang Lunas";
        sheet.getRange(rowNum, colKategori).setValue(amanTeks_(katLunas));
        if (colTanggalPelunasan > 0) sheet.getRange(rowNum, colTanggalPelunasan).setValue(amanTeks_(tglCicil));
      }

      sheetRiwayat.appendRow([amanTeks_(targetId), amanTeks_(tglCicil), nominalCicil, sisaBaru]);
      if (requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      return jsonResponse({
        status: "success",
        id: targetId,
        nominalCicilan: nominalCicil,
        sisa: sisaBaru,
        sisaJumlah: sisaBaru,
        message: "Cicilan berhasil dicatat"
      });
    }

    if (action === "cicilBatch") {
      const itemsInput = Array.isArray(data.items) ? data.items : [];
      const tglCicil = validasiTanggalDDMMYYYY_(data.tanggal);
      if (!tglCicil) {
        return jsonResponse({ status: "rejected", message: "Format tanggal cicilan tidak valid. Gunakan DD-MM-YYYY." });
      }
      if (itemsInput.length === 0) {
        return jsonResponse({ status: "rejected", message: "Daftar cicilan kosong." });
      }

      const rows = sheet.getDataRange().getValues();
      const rowIndexById = {};
      for (let i = 1; i < rows.length; i++) {
        const rid = String(rows[i][colId - 1] || "").trim().replace(/^'/, "");
        if (rid) rowIndexById[rid] = i;
      }

      const seenIds = {};
      const tervalidasi = [];

      for (let k = 0; k < itemsInput.length; k++) {
        const reqItem = itemsInput[k] || {};
        const targetId = String(reqItem.id || "").trim();
        if (!targetId) {
          return jsonResponse({ status: "rejected", message: "Item ke-" + (k + 1) + ": ID transaksi wajib diisi." });
        }
        if (seenIds[targetId]) {
          return jsonResponse({ status: "rejected", message: "ID transaksi ganda dalam satu batch: " + targetId });
        }
        seenIds[targetId] = true;

        const nominalCicil = parseNominalPositifStrict_(reqItem.nominal);
        if (nominalCicil === null) {
          return jsonResponse({
            status: "rejected",
            message: "Item ID " + targetId + ": nominal cicilan harus berupa angka lebih dari 0."
          });
        }

        const rowIdx = rowIndexById[targetId];
        if (rowIdx === undefined) {
          return jsonResponse({
            status: "rejected",
            message: "Item ID " + targetId + ": transaksi tidak ditemukan."
          });
        }

        const akunRow = colAkun > 0 ? (String(rows[rowIdx][colAkun - 1] || "").trim().replace(/^'/, "") || DEFAULT_AKUN) : DEFAULT_AKUN;
        if (akunRow !== akunLogin) {
          return jsonResponse({
            status: "rejected",
            message: "Item ID " + targetId + ": transaksi bukan milik akun Anda."
          });
        }

        const katLama = colKategori > 0 ? String(rows[rowIdx][colKategori - 1] || "") : "";
        if (katLama.includes("Lunas")) {
          return jsonResponse({
            status: "rejected",
            message: "Item ID " + targetId + ": transaksi sudah berstatus Lunas."
          });
        }

        const jumlahLama = colJumlah > 0 ? sanitizeNonNegativeNumber_(rows[rowIdx][colJumlah - 1]) : 0;
        if (nominalCicil > jumlahLama) {
          return jsonResponse({
            status: "rejected",
            message: "Item ID " + targetId + ": nominal cicilan (" + nominalCicil + ") melebihi sisa tagihan (" + jumlahLama + ")."
          });
        }

        const jumlahAwalLama = colJumlahAwal > 0 ? sanitizeNonNegativeNumber_(rows[rowIdx][colJumlahAwal - 1]) : 0;
        tervalidasi.push({
          id: targetId,
          rowNum: rowIdx + 1,
          katLama: katLama,
          jumlahLama: jumlahLama,
          jumlahAwalLama: jumlahAwalLama,
          nominalCicil: nominalCicil,
          sisaBaru: jumlahLama - nominalCicil
        });
      }

      const hasilItems = [];
      for (let m = 0; m < tervalidasi.length; m++) {
        const it = tervalidasi[m];
        if (colJumlahAwal > 0 && it.jumlahAwalLama === 0 && it.jumlahLama > 0) {
          sheet.getRange(it.rowNum, colJumlahAwal).setValue(it.jumlahLama);
        }
        if (colJumlah > 0) {
          sheet.getRange(it.rowNum, colJumlah).setValue(it.sisaBaru);
        }
        if (it.sisaBaru === 0 && colKategori > 0) {
          const katLunas = it.katLama.includes("Piutang") ? "Piutang Lunas" : "Hutang Lunas";
          sheet.getRange(it.rowNum, colKategori).setValue(amanTeks_(katLunas));
          if (colTanggalPelunasan > 0) sheet.getRange(it.rowNum, colTanggalPelunasan).setValue(amanTeks_(tglCicil));
        }
        sheetRiwayat.appendRow([amanTeks_(it.id), amanTeks_(tglCicil), it.nominalCicil, it.sisaBaru]);
        hasilItems.push({ id: it.id, nominal: it.nominalCicil, sisa: it.sisaBaru });
      }

      if (requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      return jsonResponse({
        status: "success",
        count: hasilItems.length,
        items: hasilItems,
        message: hasilItems.length + " cicilan berhasil dicatat"
      });
    }

    if (action === "hapus") {
      const targetId = String(data.id || "").trim();
      const rows = sheet.getDataRange().getValues();
      let found = false;
      const peringatanStok = [];

      for (let i = rows.length - 1; i >= 1; i--) {
        if (String(rows[i][colId - 1]).trim().replace(/^'/, "") === targetId) {
          const meta = ambilMetaStokTransaksi_(rows[i], colIdBarang, colQtyTerjual, colKeterangan);
          if (meta && meta.idBarang && meta.qty > 0) {
            const resPulih = ubahStokBarangDelta_(sheetStok, meta.idBarang, meta.qty);
            if (!resPulih.ok) {
              peringatanStok.push({ idBarang: meta.idBarang, qty: meta.qty, alasan: resPulih.message || "Barang atau sheet tidak ditemukan" });
            }
          }
          sheet.deleteRow(i + 1);
          deleteRiwayatByTrxId_(sheetRiwayat, targetId);
          found = true;
          break;
        }
      }

      if (found && requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      const pesan = !found
        ? "Transaksi tidak ditemukan"
        : (peringatanStok.length > 0
          ? "Transaksi berhasil dihapus, tetapi stok tidak bisa dikembalikan (" + peringatanStok[0].alasan + ")."
          : "Transaksi berhasil dihapus");
      return jsonResponse({
        status: found ? "success" : "not_found",
        stokTidakDikembalikan: peringatanStok,
        message: pesan
      });
    }

    if (action === "hapusBatch") {
      const ids = Array.isArray(data.ids) ? data.ids.map(x => String(x).trim()) : [];
      const rows = sheet.getDataRange().getValues();
      let deletedCount = 0;
      const peringatanStok = [];

      for (let i = rows.length - 1; i >= 1; i--) {
        const rowId = String(rows[i][colId - 1]).trim().replace(/^'/, "");
        if (ids.includes(rowId)) {
          const meta = ambilMetaStokTransaksi_(rows[i], colIdBarang, colQtyTerjual, colKeterangan);
          if (meta && meta.idBarang && meta.qty > 0) {
            const resPulih = ubahStokBarangDelta_(sheetStok, meta.idBarang, meta.qty);
            if (!resPulih.ok) {
              peringatanStok.push({ idBarang: meta.idBarang, qty: meta.qty, alasan: resPulih.message || "Barang atau sheet tidak ditemukan" });
            }
          }
          sheet.deleteRow(i + 1);
          deleteRiwayatByTrxId_(sheetRiwayat, rowId);
          deletedCount++;
        }
      }

      if (requestId) catatLogPermintaan_(sheetLog, requestId, akunLogin, action);
      const pesan = peringatanStok.length > 0
        ? `${deletedCount} transaksi berhasil dihapus, tetapi ${peringatanStok.length} item stok tidak bisa dikembalikan.`
        : `${deletedCount} transaksi berhasil dihapus`;
      return jsonResponse({
        status: "success",
        deletedCount: deletedCount,
        stokTidakDikembalikan: peringatanStok,
        message: pesan
      });
    }

    return jsonResponse({ status: "error", message: "Action tidak dikenali: " + action });
  } catch (err) {
    return jsonResponse({
      status: "error",
      message: err && err.message ? err.message : "Terjadi kesalahan pada server Apps Script"
    });
  } finally {
    lock.releaseLock();
  }
}

function amanTeks_(val) {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (/^[=+\-@]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function normalizeNamaBarang_(nama) {
  return String(nama || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function normalisasiWaktuRiwayatServer_(rawWaktu, fallbackNowStr) {
  const str = String(rawWaktu || "").trim();
  if (!str) return fallbackNowStr;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const jamSekarang = String(fallbackNowStr || "").slice(11, 19) || "00:00:00";
    return `${str} ${jamSekarang}`;
  }
  return str;
}

function ekstrakMetaStokServer_(keterangan) {
  const teks = String(keterangan || "");
  const match = teks.match(/\[STK:([^|\]]+)\|QTY:(\d+)\]/);
  if (!match) return null;
  return {
    idBarang: match[1].trim(),
    qty: sanitizeNonNegativeNumber_(match[2])
  };
}

function ubahStokBarangDelta_(sheetStok, idBarang, deltaQty) {
  if (!sheetStok) return { ok: false, message: "Sheet stok tidak ditemukan." };
  if (!idBarang) return { ok: false, message: "ID barang tidak valid." };
  if (!deltaQty) return { ok: true };
  const stokColMap = getColumnIndexMap_(sheetStok);
  const cId = stokColMap["ID"] || 1;
  const rows = sheetStok.getDataRange().getValues();
  const nowStr = Utilities.formatDate(new Date(), ZONA_WAKTU, "yyyy-MM-dd HH:mm:ss");

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][cId - 1]).trim().replace(/^'/, "") === String(idBarang).trim()) {
      const rowNum = i + 1;
      const stokLama = stokColMap["JumlahStok"] ? sanitizeNonNegativeNumber_(rows[i][stokColMap["JumlahStok"] - 1]) : 0;
      const modalLama = stokColMap["TotalNominal"] ? sanitizeNonNegativeNumber_(rows[i][stokColMap["TotalNominal"] - 1]) : 0;
      const hargaSatuan = stokColMap["HargaSatuan"] ? sanitizeNonNegativeNumber_(rows[i][stokColMap["HargaSatuan"] - 1]) : 0;

      if (deltaQty < 0 && Math.abs(deltaQty) > stokLama) {
        return { ok: false, message: "Stok barang tidak cukup untuk dikurangi." };
      }

      const hargaUnit = stokLama > 0 && modalLama > 0 ? Math.round(modalLama / stokLama) : hargaSatuan;
      const stokBaru = Math.max(0, stokLama + deltaQty);
      const modalBaru = stokBaru === 0
        ? 0
        : Math.max(0, modalLama + Math.round(deltaQty * hargaUnit));

      if (stokColMap["JumlahStok"]) sheetStok.getRange(rowNum, stokColMap["JumlahStok"]).setValue(stokBaru);
      if (stokColMap["TotalNominal"]) sheetStok.getRange(rowNum, stokColMap["TotalNominal"]).setValue(modalBaru);
      if (stokColMap["DiperbaruiPada"]) sheetStok.getRange(rowNum, stokColMap["DiperbaruiPada"]).setValue(amanTeks_(nowStr));
      return { ok: true, stokBaru: stokBaru };
    }
  }
  return { ok: false, message: "Barang dengan ID " + idBarang + " tidak ditemukan di sheet stok." };
}

function catatRiwayatStok_(sheetRiwayatStok, item) {
  if (!sheetRiwayatStok || !item) return;
  const rColMap = getColumnIndexMap_(sheetRiwayatStok);
  const lastCol = Math.max(sheetRiwayatStok.getLastColumn(), 10);
  const row = new Array(lastCol).fill("");

  if (rColMap["ID_Riwayat"]) row[rColMap["ID_Riwayat"] - 1] = amanTeks_(String(item.idRiwayat || ("RSTK-" + Date.now())));
  if (rColMap["ID_Barang"]) row[rColMap["ID_Barang"] - 1] = amanTeks_(String(item.idBarang || ""));
  if (rColMap["NamaBarang"]) row[rColMap["NamaBarang"] - 1] = amanTeks_(String(item.namaBarang || ""));
  if (rColMap["JumlahTambah"]) row[rColMap["JumlahTambah"] - 1] = sanitizeNonNegativeNumber_(item.jumlahTambah);
  if (rColMap["StokSesudah"]) row[rColMap["StokSesudah"] - 1] = sanitizeNonNegativeNumber_(item.stokSesudah);
  if (rColMap["HargaSatuan"]) row[rColMap["HargaSatuan"] - 1] = sanitizeNonNegativeNumber_(item.hargaSatuan);
  if (rColMap["TotalNominal"]) row[rColMap["TotalNominal"] - 1] = sanitizeNonNegativeNumber_(item.totalNominal);
  if (rColMap["Keterangan"]) row[rColMap["Keterangan"] - 1] = amanTeks_(String(item.keterangan || ""));
  if (rColMap["Akun"]) row[rColMap["Akun"] - 1] = amanTeks_(String(item.akun || DEFAULT_AKUN));
  if (rColMap["TanggalWaktu"]) row[rColMap["TanggalWaktu"] - 1] = amanTeks_(String(item.tanggalWaktu || ""));

  sheetRiwayatStok.insertRowAfter(1);
  sheetRiwayatStok.getRange(2, 1, 1, row.length).setValues([row]);
}

function initPepperSekaliJalan() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty("PEPPER")) {
    Logger.log("PEPPER sudah ada dan tidak diubah.");
    return "PEPPER sudah ada dan tidak diubah.";
  }
  const baru = Utilities.getUuid() + "-" + Utilities.getUuid();
  props.setProperty("PEPPER", baru);
  Logger.log("PEPPER berhasil dibuat.");
  return "PEPPER berhasil dibuat.";
}

function ambilPepper_() {
  const props = PropertiesService.getScriptProperties();
  let pepper = props.getProperty("PEPPER");
  if (!pepper) {
    pepper = Utilities.getUuid() + "-" + Utilities.getUuid();
    props.setProperty("PEPPER", pepper);
  }
  return pepper;
}

function bytesKeHex_(raw) {
  return raw.map(b => {
    const v = b < 0 ? b + 256 : b;
    return ("0" + v.toString(16)).slice(-2);
  }).join("");
}

function buatHashV2_(sandi, saltOpt) {
  const pepper = ambilPepper_();
  const salt = saltOpt ? String(saltOpt) : Utilities.getUuid().replace(/-/g, "");
  const key = salt + ":" + pepper;
  let data = String(sandi);
  let raw;
  for (let i = 0; i < HASH_ITERASI_V2; i++) {
    raw = Utilities.computeHmacSha256Signature(data, key);
    data = bytesKeHex_(raw);
  }
  return "v2$" + salt + "$" + data;
}

function verifikasiHash_(sandi, hashTersimpan) {
  const tersimpan = String(hashTersimpan || "").trim();
  if (!tersimpan) return { ok: false, isV2: false };
  if (tersimpan.indexOf("v2$") === 0) {
    const bagian = tersimpan.split("$");
    if (bagian.length !== 3) return { ok: false, isV2: true };
    const hasil = buatHashV2_(sandi, bagian[1]);
    return { ok: hasil === tersimpan, isV2: true };
  }
  return { ok: sha256Hex_(sandi) === tersimpan, isV2: false };
}

function ukurWaktuHashV2() {
  const t0 = Date.now();
  const h = buatHashV2_("contohSandi123!");
  const durasi = Date.now() - t0;
  Logger.log("Waktu buatHashV2_ (1000 iterasi): " + durasi + " ms | Panjang: " + h.length);
  return { durasiMs: durasi, sample: h };
}

function handleDaftarAkun_(sheetPengguna, sheetAkses, data) {
  const namaAkun = String(data.akun || "").trim();
  const sandi = String(data.sandi || "").trim();

  if (!namaAkun) {
    return jsonResponse({ status: "error", message: "Nama akun wajib diisi" });
  }
  if (/^[=+\-@]/.test(namaAkun)) {
    return jsonResponse({ status: "error", message: "Nama akun tidak boleh diawali karakter =, +, -, atau @" });
  }

  if (sandi.length < 8) {
    return jsonResponse({ status: "error", message: "Kata sandi minimal 8 karakter" });
  }

  const penggunaAda = findUserRecord_(sheetPengguna, namaAkun);
  if (penggunaAda) {
    return jsonResponse({ status: "error", message: "Nama akun sudah terdaftar. Silakan masuk atau gunakan nama lain." });
  }

  if (akunSudahDipakai_(namaAkun)) {
    return jsonResponse({ status: "error", message: "Nama akun sudah dipakai. Hubungi pengelola aplikasi." });
  }

  const nowStr = Utilities.formatDate(new Date(), ZONA_WAKTU, "yyyy-MM-dd HH:mm:ss");
  const sandiHash = buatHashV2_(sandi);

  const pColMap = getColumnIndexMap_(sheetPengguna);
  const lastCol = Math.max(sheetPengguna.getLastColumn(), 4);
  const row = new Array(lastCol).fill("");
  if (pColMap["Akun"]) row[pColMap["Akun"] - 1] = namaAkun;
  if (pColMap["SandiHash"]) row[pColMap["SandiHash"] - 1] = sandiHash;
  if (pColMap["DibuatPada"]) row[pColMap["DibuatPada"] - 1] = amanTeks_(nowStr);
  if (pColMap["VersiSesi"]) row[pColMap["VersiSesi"] - 1] = 1;
  sheetPengguna.appendRow(row);

  return jsonResponse({
    status: "success",
    akun: namaAkun,
    token: buatToken_(namaAkun, 1),
    message: "Pendaftaran akun berhasil"
  });
}

function handleLoginAkun_(sheetPengguna, sheetAkses, data) {
  const identifier = String(data.identifier || data.akun || "").trim();
  const sandi = String(data.sandi || "").trim();

  if (!identifier || !sandi) {
    return jsonResponse({ status: "error", message: "Nama akun dan kata sandi wajib diisi" });
  }

  const user = findUserRecord_(sheetPengguna, identifier);
  if (user) {
    const cek = verifikasiHash_(sandi, user.sandiHash);
    if (!cek.ok) {
      return jsonResponse({
        status: "unauthorized",
        message: "Nama akun atau kata sandi salah"
      });
    }

    if (!cek.isV2) {
      const pColMap = getColumnIndexMap_(sheetPengguna);
      if (pColMap["SandiHash"]) {
        sheetPengguna.getRange(user.rowNum, pColMap["SandiHash"]).setValue(buatHashV2_(sandi));
      }
      kosongkanPinHashLegacy_(sheetAkses, user.akun);
    }

    return jsonResponse({
      status: "success",
      akun: user.akun,
      token: buatToken_(user.akun, user.versiSesi || 1),
      message: "Login berhasil"
    });
  }

  const authLegacy = verifyAccountPin_(sheetAkses, identifier, sandi);
  if (authLegacy.hasPin && authLegacy.ok) {
    const nowStr = Utilities.formatDate(new Date(), ZONA_WAKTU, "yyyy-MM-dd HH:mm:ss");
    const pColMap = getColumnIndexMap_(sheetPengguna);
    const lastCol = Math.max(sheetPengguna.getLastColumn(), 4);
    const row = new Array(lastCol).fill("");
    if (pColMap["Akun"]) row[pColMap["Akun"] - 1] = authLegacy.akun || identifier;
    if (pColMap["SandiHash"]) row[pColMap["SandiHash"] - 1] = buatHashV2_(sandi);
    if (pColMap["DibuatPada"]) row[pColMap["DibuatPada"] - 1] = amanTeks_(nowStr);
    if (pColMap["VersiSesi"]) row[pColMap["VersiSesi"] - 1] = 1;
    sheetPengguna.appendRow(row);
    kosongkanPinHashLegacy_(sheetAkses, authLegacy.akun || identifier);

    return jsonResponse({
      status: "success",
      akun: authLegacy.akun || identifier,
      token: buatToken_(authLegacy.akun || identifier, 1),
      message: "Login berhasil"
    });
  }

  return jsonResponse({
    status: "unauthorized",
    message: "Akun tidak ditemukan atau kata sandi salah"
  });
}

function handleGantiSandi_(sheetPengguna, sheetAkses, akunLogin, data) {
  const sandiLama = String(data.sandiLama || "").trim();
  const sandiBaru = String(data.sandiBaru || "").trim();

  if (!sandiLama || !sandiBaru) {
    return jsonResponse({ status: "error", message: "Sandi lama dan sandi baru wajib diisi" });
  }
  if (sandiBaru.length < 8) {
    return jsonResponse({ status: "error", message: "Sandi baru minimal 8 karakter" });
  }

  let user = findUserRecord_(sheetPengguna, akunLogin);
  if (!user) {
    return jsonResponse({ status: "error", message: "Data akun tidak ditemukan" });
  }

  const cek = verifikasiHash_(sandiLama, user.sandiHash);
  if (!cek.ok) {
    return jsonResponse({
      status: "unauthorized",
      message: "Sandi lama salah"
    });
  }

  const pColMap = getColumnIndexMap_(sheetPengguna);
  const versiBaru = (Number(user.versiSesi) || 1) + 1;
  if (pColMap["SandiHash"]) {
    sheetPengguna.getRange(user.rowNum, pColMap["SandiHash"]).setValue(buatHashV2_(sandiBaru));
  }
  if (pColMap["VersiSesi"]) {
    sheetPengguna.getRange(user.rowNum, pColMap["VersiSesi"]).setValue(versiBaru);
  }
  kosongkanPinHashLegacy_(sheetAkses, user.akun);

  return jsonResponse({
    status: "success",
    akun: user.akun,
    versiSesi: versiBaru,
    token: buatToken_(user.akun, versiBaru),
    message: "Sandi berhasil diganti. Perangkat lain akan keluar otomatis."
  });
}

function naikkanVersiSesi_(sheetPengguna, sheetAkses, akunLogin) {
  const user = findUserRecord_(sheetPengguna, akunLogin);
  if (!user) {
    const nowStr = Utilities.formatDate(new Date(), ZONA_WAKTU, "yyyy-MM-dd HH:mm:ss");
    const pColMap = getColumnIndexMap_(sheetPengguna);
    const lastCol = Math.max(sheetPengguna.getLastColumn(), 4);
    const row = new Array(lastCol).fill("");
    if (pColMap["Akun"]) row[pColMap["Akun"] - 1] = akunLogin;
    if (pColMap["DibuatPada"]) row[pColMap["DibuatPada"] - 1] = amanTeks_(nowStr);
    if (pColMap["VersiSesi"]) row[pColMap["VersiSesi"] - 1] = 2;
    sheetPengguna.appendRow(row);
    return 2;
  }
  const pColMap = getColumnIndexMap_(sheetPengguna);
  const versiBaru = (Number(user.versiSesi) || 1) + 1;
  if (pColMap["VersiSesi"]) {
    sheetPengguna.getRange(user.rowNum, pColMap["VersiSesi"]).setValue(versiBaru);
  }
  return versiBaru;
}

function findUserRecord_(sheetPengguna, identifier) {
  if (!sheetPengguna || sheetPengguna.getLastRow() <= 1) return null;
  const colMap = getColumnIndexMap_(sheetPengguna);
  const cAkun = colMap["Akun"] || 1;
  const cHash = colMap["SandiHash"] || 2;
  const cVersi = colMap["VersiSesi"] || 0;
  const needle = String(identifier || "").trim().toLowerCase();
  if (!needle) return null;

  const rows = sheetPengguna.getRange(2, 1, sheetPengguna.getLastRow() - 1, sheetPengguna.getLastColumn()).getValues();
  for (let i = 0; i < rows.length; i++) {
    const akunVal = String(rows[i][cAkun - 1] || "").trim();
    if (akunVal && akunVal.toLowerCase() === needle) {
      const rawVersi = cVersi > 0 ? Number(rows[i][cVersi - 1]) : 1;
      return {
        rowNum: i + 2,
        akun: akunVal,
        sandiHash: String(rows[i][cHash - 1] || "").trim(),
        versiSesi: rawVersi > 0 ? rawVersi : 1
      };
    }
  }
  return null;
}

function kosongkanPinHashLegacy_(sheetAkses, akunTarget) {
  if (!sheetAkses || sheetAkses.getLastRow() <= 1) return;
  const colMap = getColumnIndexMap_(sheetAkses);
  const cAkun = colMap["Akun"] || 1;
  const cHash = colMap["PinHash"] || 2;
  const cUpdated = colMap["DiperbaruiPada"] || 3;
  const needle = String(akunTarget || "").trim().toLowerCase();
  const rows = sheetAkses.getRange(2, 1, sheetAkses.getLastRow() - 1, sheetAkses.getLastColumn()).getValues();
  const nowStr = Utilities.formatDate(new Date(), ZONA_WAKTU, "yyyy-MM-dd HH:mm:ss");
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][cAkun - 1] || "").trim().toLowerCase() === needle) {
      sheetAkses.getRange(i + 2, cHash).setValue("");
      if (cUpdated) sheetAkses.getRange(i + 2, cUpdated).setValue(amanTeks_(nowStr));
      return;
    }
  }
}

function verifyAccountPin_(sheetAkses, akunTarget, pinInput) {
  if (!sheetAkses || sheetAkses.getLastRow() <= 1) {
    return { ok: true, hasPin: false };
  }
  const colMap = getColumnIndexMap_(sheetAkses);
  const cAkun = colMap["Akun"] || 1;
  const cHash = colMap["PinHash"] || 2;
  const needle = String(akunTarget || "").trim().toLowerCase();
  const rows = sheetAkses.getRange(2, 1, sheetAkses.getLastRow() - 1, sheetAkses.getLastColumn()).getValues();

  for (let i = 0; i < rows.length; i++) {
    const akunRow = String(rows[i][cAkun - 1] || "").trim();
    if (akunRow.toLowerCase() === needle) {
      const storedHash = String(rows[i][cHash - 1] || "").trim();
      if (!storedHash) return { ok: true, hasPin: false, akun: akunRow };
      if (!pinInput) return { ok: false, hasPin: true, akun: akunRow };
      const inputHash = sha256Hex_(pinInput);
      return { ok: inputHash === storedHash, hasPin: true, akun: akunRow };
    }
  }
  return { ok: true, hasPin: false };
}

function sha256Hex_(text) {
  const raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8);
  return bytesKeHex_(raw);
}

function getTransaksiSheet_(ss) {
  let sheet = ss.getSheetByName(SHEET_TRANSAKSI_NAME);
  if (!sheet) {
    sheet = ss.getSheets()[0];
  }
  ensureTransaksiHeaders_(sheet);
  return sheet;
}

function ensureTransaksiHeaders_(sheet) {
  const required = [
    "ID",
    "Tanggal",
    "Nama",
    "Kategori",
    "Jumlah",
    "JumlahAwal",
    "Keterangan",
    "Akun",
    "TanggalPelunasan",
    "ID_Barang",
    "QtyTerjual"
  ];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(required);
    return;
  }
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
  required.forEach(colName => {
    if (headers.indexOf(colName) === -1) {
      const nextCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, nextCol).setValue(colName);
      headers.push(colName);
    }
  });
}

function getOrCreateSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    return sheet;
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    return sheet;
  }
  const existing = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).trim());
  headers.forEach(h => {
    if (existing.indexOf(h) === -1) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(h);
      existing.push(h);
    }
  });
  return sheet;
}

function getColumnIndexMap_(sheet) {
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) return {};
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const map = {};
  headers.forEach((h, idx) => {
    const key = String(h || "").trim();
    if (key) map[key] = idx + 1;
  });
  return map;
}

function readSheetAsObjects_(sheet) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];

  const data = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = data[0].map(h => String(h || "").trim());
  const tz = ZONA_WAKTU;
  const result = [];

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (row.every(cell => cell === "" || cell === null)) continue;

    const obj = { _rowIndex: i + 1 };
    for (let j = 0; j < headers.length; j++) {
      const key = headers[j];
      if (!key) continue;
      let val = row[j];
      if (val instanceof Date) {
        if (key === "TanggalWaktu" || key === "DiperbaruiPada" || key === "DibuatPada") {
          val = Utilities.formatDate(val, tz, "yyyy-MM-dd HH:mm:ss");
        } else {
          val = Utilities.formatDate(val, tz, "yyyy-MM-dd");
        }
      }
      obj[key] = val;
    }
    result.push(obj);
  }
  return result;
}

function deleteRiwayatByTrxId_(sheetRiwayat, trxId) {
  if (!sheetRiwayat || sheetRiwayat.getLastRow() <= 1) return;
  const values = sheetRiwayat.getDataRange().getValues();
  for (let i = values.length - 1; i >= 1; i--) {
    if (String(values[i][0]).trim() === String(trxId).trim()) {
      sheetRiwayat.deleteRow(i + 1);
    }
  }
}

function sanitizeNonNegativeNumber_(val) {
  const cleaned = String(val === undefined || val === null ? "" : val).replace(/[^0-9.-]/g, "");
  const num = Number(cleaned);
  if (isNaN(num) || !isFinite(num)) return 0;
  return Math.max(0, Math.round(num));
}

function parseNominalPositifStrict_(val) {
  if (val === undefined || val === null || val === "" || typeof val === "boolean") return null;
  const num = Number(val);
  if (typeof num !== "number" || isNaN(num) || !isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded <= 0) return null;
  return rounded;
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function rahasiaToken_() {
  const props = PropertiesService.getScriptProperties();
  let rahasia = props.getProperty("RAHASIA_TOKEN");
  if (!rahasia) {
    rahasia = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty("RAHASIA_TOKEN", rahasia);
  }
  return rahasia;
}

function tandaTangan_(isi) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(isi, rahasiaToken_()));
}

function buatToken_(akun, versiSesi) {
  const v = Number(versiSesi) > 0 ? Number(versiSesi) : 1;
  const isi = Utilities.base64EncodeWebSafe(JSON.stringify({ a: akun, v: v }), Utilities.Charset.UTF_8);
  return isi + "." + tandaTangan_(isi);
}

function akunDariToken_(token, sheetPenggunaOpt) {
  const bagian = String(token || "").split(".");
  if (bagian.length !== 2 || tandaTangan_(bagian[0]) !== bagian[1]) return "";
  try {
    const data = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(bagian[0])).getDataAsString("UTF-8"));
    const akun = String(data.a || "").trim();
    if (!akun) return "";
    const versiToken = Number(data.v) > 0 ? Number(data.v) : 1;

    if (sheetPenggunaOpt) {
      const user = findUserRecord_(sheetPenggunaOpt, akun);
      const versiDb = user ? (Number(user.versiSesi) > 0 ? Number(user.versiSesi) : 1) : 1;
      if (versiToken !== versiDb) return "";
    }
    return akun;
  } catch (e) {
    return "";
  }
}

function bolehAkses_(ss, data, akun) {
  const bersih = v => String(v || "").trim().replace(/^'/, "");
  const idTrx = [data.id].concat(data.ids || [], (data.items || []).map(i => i && (i.sourceId || i.id)), (data.items || []).map(i => i && i.newId));
  const idStok = [data.id, data.idBarang];
  const teks = [data.keterangan].concat((data.items || []).map(i => i && i.keteranganBaru)).join(" ");
  (teks.match(/\[STK:[^|\]]+/g) || []).forEach(t => idStok.push(t.slice(5)));

  const sheetTrx = getTransaksiSheet_(ss);
  const cariTrx = idTrx.map(bersih).filter(Boolean);
  if (sheetTrx && cariTrx.length > 0 && sheetTrx.getLastRow() > 1) {
    const kolTrx = getColumnIndexMap_(sheetTrx);
    const cId = kolTrx["ID"] || 1;
    const cIdBrg = kolTrx["ID_Barang"] || 0;
    const rowsTrx = sheetTrx.getDataRange().getValues().slice(1);
    rowsTrx.forEach(row => {
      if (cariTrx.indexOf(bersih(row[cId - 1])) !== -1 && cIdBrg > 0) {
        const idB = bersih(row[cIdBrg - 1]);
        if (idB) idStok.push(idB);
      }
    });
  }

  const idRiwayatStok = [data.idRiwayat];
  if (data.action === "hapusRiwayatStok") idRiwayatStok.push(data.id);

  const milikSendiri = (sheet, kolomId, daftarId) => {
    const cari = daftarId.map(bersih).filter(Boolean);
    if (!sheet || cari.length === 0 || sheet.getLastRow() <= 1) return true;
    const kolom = getColumnIndexMap_(sheet);
    const cId = kolom[kolomId] || 1;
    const cAkun = kolom["Akun"] || 0;
    return sheet.getDataRange().getValues().slice(1).every(row =>
      cari.indexOf(bersih(row[cId - 1])) === -1 || (bersih(cAkun ? row[cAkun - 1] : "") || DEFAULT_AKUN) === akun);
  };

  return milikSendiri(sheetTrx, "ID", idTrx) &&
    milikSendiri(ss.getSheetByName(SHEET_STOK_NAME), "ID", idStok) &&
    milikSendiri(ss.getSheetByName(SHEET_RIWAYAT_STOK_NAME), "ID_Riwayat", idRiwayatStok);
}

function akunSudahDipakai_(nama) {
  const cari = String(nama).trim().toLowerCase();
  if (cari === DEFAULT_AKUN.toLowerCase()) return true;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheets = [getTransaksiSheet_(ss)].concat([SHEET_STOK_NAME, SHEET_RIWAYAT_STOK_NAME, SHEET_AKSES_NAME].map(n => ss.getSheetByName(n)));
  return sheets.some(sheet => sheet && readSheetAsObjects_(sheet).some(o => String(o.Akun || "").trim().toLowerCase() === cari));
}

function aturSandiAkunLama() {
  const akun = "";
  const sandi = "";
  if (!akun || sandi.length < 8) throw new Error("Isi nama akun dan sandi (min. 8 karakter)");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = getOrCreateSheet_(ss, SHEET_PENGGUNA_NAME, ["Akun", "SandiHash", "DibuatPada", "VersiSesi"]);
  if (findUserRecord_(sheet, akun)) throw new Error("Akun sudah punya sandi");
  sheet.appendRow([akun, buatHashV2_(sandi), new Date(), 1]);
}
