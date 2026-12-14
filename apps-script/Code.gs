// =====================================================================
// Keluarga Tracker — Apps Script (satu project, satu deployment /exec)
// Tab sheet: Log_Susu_Kia, Data_Timbang, Data_Bensin, Data_Token
//
// Cara update: paste SELURUH isi file ini ke Code.gs di editor Apps Script,
// lalu Deploy → Manage deployments → (deployment yang sudah ada) → Edit →
// Version: New version → Deploy. URL /exec tetap sama.
// =====================================================================

function doGet(e) {
  if (e.parameter.mode === 'dashboard') {
    return HtmlService.createHtmlOutputFromFile('Dashboard_Susu')
      .setTitle('Dashboard Susu Kia')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }

  if (e.parameter.mode === 'data') {
    var hariIni = getLogSusu();
    var mingguan = getRiwayatMingguan();
    return ContentService.createTextOutput(JSON.stringify({ hariIni: hariIni, mingguan: mingguan }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Log_Susu_Kia');
  if (!sheet) {
    sheet = ss.insertSheet('Log_Susu_Kia');
    sheet.appendRow(['Timestamp']);
  }

  var sekarang = new Date();
  var tz = Session.getScriptTimeZone();
  var hariIniStr = Utilities.formatDate(sekarang, tz, 'yyyy-MM-dd');

  // ambil semua data buat hitung jumlah hari ini & jam terakhir sebelum ini
  var data = sheet.getDataRange().getValues();
  var jamJamHariIni = [];
  var waktuTerakhirSebelum = null;

  for (var i = 1; i < data.length; i++) {
    var t = new Date(data[i][0]);
    if (Utilities.formatDate(t, tz, 'yyyy-MM-dd') === hariIniStr) {
      jamJamHariIni.push(t);
    }
    if (!waktuTerakhirSebelum || t > waktuTerakhirSebelum) {
      waktuTerakhirSebelum = t;
    }
  }

  // catat yang sekarang
  sheet.appendRow([sekarang]);

  var keBerapa = jamJamHariIni.length + 1;
  var jamSekarang = Utilities.formatDate(sekarang, tz, 'HH:mm');

  var selisihTeks = '';
  if (waktuTerakhirSebelum) {
    var menit = Math.round((sekarang - waktuTerakhirSebelum) / 60000);
    var jam = Math.floor(menit / 60);
    var sisaMenit = menit % 60;
    if (jam > 0) {
      selisihTeks = jam + ' jam ' + sisaMenit + ' menit sejak terakhir';
    } else {
      selisihTeks = sisaMenit + ' menit sejak terakhir';
    }
  } else {
    selisihTeks = 'Ini catatan pertama';
  }

  return HtmlService.createHtmlOutput(
    '<body style="font-family:-apple-system,sans-serif;text-align:center;padding:60px 20px;background:#fdf6f0;">' +
    '<div style="font-size:36px;">🍼</div>' +
    '<div style="font-size:28px;font-weight:700;color:#5b7c8a;margin-top:10px;">Kia minum susu</div>' +
    '<div style="font-size:40px;font-weight:700;margin-top:6px;">' + jamSekarang + '</div>' +
    '<div style="color:#a89b93;margin-top:10px;">Ke-' + keBerapa + ' hari ini &middot; ' + selisihTeks + '</div>' +
    '</body>'
  ).setTitle('Kia Minum Susu');
}

function getLogSusu() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Log_Susu_Kia');
  if (!sheet || sheet.getLastRow() < 2) return { totalHariIni: 0, list: [] };

  var tz = Session.getScriptTimeZone();
  var hariIniStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var data = sheet.getDataRange().getValues();
  var rows = data.slice(1).reverse(); // terbaru dulu

  var listHariIni = [];
  rows.forEach(function(r) {
    var t = new Date(r[0]);
    if (Utilities.formatDate(t, tz, 'yyyy-MM-dd') === hariIniStr) {
      listHariIni.push(Utilities.formatDate(t, tz, 'HH:mm'));
    }
  });

  return { totalHariIni: listHariIni.length, list: listHariIni };
}

function getRiwayatMingguan() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Log_Susu_Kia');
  if (!sheet || sheet.getLastRow() < 2) return [];

  var tz = Session.getScriptTimeZone();
  var data = sheet.getDataRange().getValues();

  // hitung per tanggal
  var perTanggal = {};
  for (var i = 1; i < data.length; i++) {
    var tgl = Utilities.formatDate(new Date(data[i][0]), tz, 'yyyy-MM-dd');
    perTanggal[tgl] = (perTanggal[tgl] || 0) + 1;
  }

  // bangun 7 hari terakhir (termasuk hari ini), urut lama ke baru
  var hasil = [];
  for (var d = 6; d >= 0; d--) {
    var tgl = new Date();
    tgl.setDate(tgl.getDate() - d);
    var tglStr = Utilities.formatDate(tgl, tz, 'yyyy-MM-dd');
    var labelHari = Utilities.formatDate(tgl, tz, 'EEE dd');
    hasil.push({ tanggal: tglStr, label: labelHari, total: perTanggal[tglStr] || 0 });
  }
  return hasil;
}

function doPost(e) {
  var body = JSON.parse(e.postData.contents);

  if (body.jenis === 'timbang') {
    return doPostTimbang(body);
  }
  if (body.jenis === 'bensin') {
    return doPostBensin(body);
  }
  if (body.jenis === 'token') {
    return doPostToken(body);
  }
  if (body.jenis === 'belanja') {
    return doPostBelanja(body);
  }
  if (body.jenis === 'hutang') {
    return doPostHutang(body);
  }

  // default: log susu
  var anak = body.anak || 'Kia';

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Log_Susu_Kia');
  if (!sheet) {
    sheet = ss.insertSheet('Log_Susu_Kia');
    sheet.appendRow(['Timestamp']);
  }

  // catatan susulan (lupa catat): pakai jam yang dipilih, lalu urutkan ulang
  var waktuManual = waktuDari(body);
  if (waktuManual) {
    sheet.appendRow([waktuManual]);
    urutkanSheet(sheet);
    return jsonOut({ status: 'ok', pesan: anak + ' minum susu jam ' + Utilities.formatDate(waktuManual, Session.getScriptTimeZone(), 'HH:mm') });
  }

  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var waktuTerakhir = new Date(sheet.getRange(lastRow, 1).getValue());
    var selisihDetik = (new Date() - waktuTerakhir) / 1000;
    if (selisihDetik < 30) {
      var jamLama = Utilities.formatDate(waktuTerakhir, Session.getScriptTimeZone(), 'HH:mm');
      return ContentService.createTextOutput(JSON.stringify({ status: 'duplikat', pesan: anak + ' udah tercatat jam ' + jamLama }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  sheet.appendRow([new Date()]);

  var jam = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'HH:mm');
  return ContentService.createTextOutput(JSON.stringify({ status: 'ok', pesan: anak + ' minum susu jam ' + jam }))
    .setMimeType(ContentService.MimeType.JSON);
}

// ===== Bagian timbang badan (Kaif/Kia) — tab sheet terpisah: Data_Timbang =====

function doPostTimbang(body) {
  var anak = body.anak;
  var berat = body.berat;
  var tinggi = body.tinggi || '';
  var catatan = body.catatan || '';

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Data_Timbang');
  if (!sheet) {
    sheet = ss.insertSheet('Data_Timbang');
    sheet.appendRow(['Timestamp', 'Anak', 'Berat (kg)', 'Tinggi (cm)', 'Catatan']);
  }
  var waktuManual = waktuDari(body);
  sheet.appendRow([waktuManual || new Date(), anak, berat, tinggi, catatan]);
  if (waktuManual) urutkanSheet(sheet);

  return ContentService.createTextOutput(JSON.stringify({ status: 'ok', pesan: anak + ' tercatat: ' + berat + ' kg' }))
    .setMimeType(ContentService.MimeType.JSON);
}

// ===== Bagian bensin & token listrik (BARU) =====

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function angkaAtauKosong(v) {
  if (v === undefined || v === null || v === '') return '';
  var n = Number(v);
  return isNaN(n) ? '' : n;
}

// Tolak kalau baris terakhir sama persis & dicatat < 60 detik lalu (dobel tap).
function isDuplikat(sheet, kolomBanding, nilaiBaru) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;
  var row = sheet.getRange(lastRow, 1, 1, sheet.getLastColumn()).getValues()[0];
  var selisihDetik = (new Date() - new Date(row[0])) / 1000;
  if (selisihDetik >= 60) return false;
  for (var i = 0; i < kolomBanding.length; i++) {
    if (String(row[kolomBanding[i]]) !== String(nilaiBaru[i])) return false;
  }
  return true;
}

// Waktu pilihan pengguna untuk catatan susulan. Format dari halaman: "2026-12-14T07:30" (jam lokal).
// Kosong / salah format = pakai waktu sekarang (return null). Waktu di masa depan ditolak (dianggap sekarang).
function waktuDari(body) {
  var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(body.waktu || ''));
  if (!m) return null;
  var d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 12), +(m[5] || 0));
  var kini = new Date();
  // tanggal saja dan itu hari ini: pakai jam sekarang
  if (!m[4] && d.getFullYear() === kini.getFullYear() && d.getMonth() === kini.getMonth() && d.getDate() === kini.getDate()) return kini;
  if (d.getTime() > kini.getTime() + 5 * 60000) return null;
  return d;
}

// Urutkan baris data (tanpa header) berdasarkan kolom A (waktu), lama ke baru.
function urutkanSheet(sheet) {
  var last = sheet.getLastRow();
  if (last > 2) sheet.getRange(2, 1, last - 1, sheet.getLastColumn()).sort({ column: 1, ascending: true });
}

function ambilSheet(nama, header) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(nama);
  if (!sheet) {
    sheet = ss.insertSheet(nama);
    sheet.appendRow(header);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// Tab Data_Bensin:
// Timestamp | Kendaraan | Total (Rp) | Liter | Harga/Liter | Odometer (km) | Full Tank | Catatan
function doPostBensin(body) {
  var kendaraan = body.kendaraan || '';
  var total = angkaAtauKosong(body.total);
  var liter = angkaAtauKosong(body.liter);
  var odometer = angkaAtauKosong(body.odometer);
  var fullTank = body.fullTank ? 'Ya' : 'Tidak';
  var catatan = body.catatan || '';

  if (total === '') return jsonOut({ status: 'error', pesan: 'Total belum diisi' });

  var hargaPerLiter = (liter !== '' && liter > 0) ? Math.round(total / liter) : '';

  var sheet = ambilSheet('Data_Bensin',
    ['Timestamp', 'Kendaraan', 'Total (Rp)', 'Liter', 'Harga/Liter', 'Odometer (km)', 'Full Tank', 'Catatan']);

  var waktuManual = waktuDari(body);
  if (!waktuManual && isDuplikat(sheet, [1, 2], [kendaraan, total])) {
    return jsonOut({ status: 'duplikat', pesan: 'Udah tercatat barusan' });
  }

  sheet.appendRow([waktuManual || new Date(), kendaraan, total, liter, hargaPerLiter, odometer, fullTank, catatan]);
  if (waktuManual) urutkanSheet(sheet);
  return jsonOut({ status: 'ok', pesan: kendaraan + ' isi bensin Rp ' + total });
}

// Tab Data_Token:
// Timestamp | Nominal (Rp) | kWh Didapat | Sisa kWh Sebelum | Catatan
function doPostToken(body) {
  var nominal = angkaAtauKosong(body.nominal);
  var kwh = angkaAtauKosong(body.kwh);
  var sisa = angkaAtauKosong(body.sisa);
  var catatan = body.catatan || '';

  if (nominal === '') return jsonOut({ status: 'error', pesan: 'Nominal belum diisi' });

  var sheet = ambilSheet('Data_Token',
    ['Timestamp', 'Nominal (Rp)', 'kWh Didapat', 'Sisa kWh Sebelum', 'Catatan']);

  var waktuManual = waktuDari(body);
  if (!waktuManual && isDuplikat(sheet, [1], [nominal])) {
    return jsonOut({ status: 'duplikat', pesan: 'Udah tercatat barusan' });
  }

  sheet.appendRow([waktuManual || new Date(), nominal, kwh, sisa, catatan]);
  if (waktuManual) urutkanSheet(sheet);
  return jsonOut({ status: 'ok', pesan: 'Token Rp ' + nominal + ' tercatat' });
}

// ===== Pengajuan belanja non-pokok (BARU) =====
// Tab Data_Belanja:
// ID | Diajukan | Nama | Kategori | Prioritas | Estimasi (Rp) | Catatan | Status | Tanggal Selesai | Harga Asli (Rp)
// Status: Belum / Terbeli / Batal. Barang yang Belum otomatis tampil lagi di bulan berikutnya
// (dihitung di halaman), jadi nggak perlu dipindah manual tiap bulan.
var KOLOM_BELANJA = ['ID', 'Diajukan', 'Nama', 'Kategori', 'Prioritas', 'Estimasi (Rp)', 'Catatan', 'Status', 'Tanggal Selesai', 'Harga Asli (Rp)'];

function doPostBelanja(body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = ambilSheet('Data_Belanja', KOLOM_BELANJA);
    var aksi = body.aksi;

    if (aksi === 'tambah') {
      if (!body.nama) return jsonOut({ status: 'error', pesan: 'Nama barang belum diisi' });
      var id = body.id || Utilities.getUuid().slice(0, 8);
      // cegah dobel kirim dengan ID yang sama
      if (cariBarisBelanja(sheet, id) > 0) return jsonOut({ status: 'duplikat', id: id });
      sheet.appendRow([id, waktuDari(body) || new Date(), body.nama, body.kategori || 'Lainnya', body.prioritas || 'Sedang',
        angkaAtauKosong(body.estimasi), body.catatan || '', 'Belum', '', '']);
      return jsonOut({ status: 'ok', id: id });
    }

    var baris = cariBarisBelanja(sheet, body.id);
    if (baris < 1) return jsonOut({ status: 'error', pesan: 'Barang tidak ditemukan' });

    if (aksi === 'terbeli') {
      sheet.getRange(baris, 8, 1, 3).setValues([['Terbeli', waktuDari(body) || new Date(), angkaAtauKosong(body.harga)]]);
    } else if (aksi === 'batal') {
      sheet.getRange(baris, 8, 1, 3).setValues([['Batal', new Date(), '']]);
    } else if (aksi === 'kembalikan') {
      sheet.getRange(baris, 8, 1, 3).setValues([['Belum', '', '']]);
    } else if (aksi === 'prioritas') {
      sheet.getRange(baris, 5).setValue(body.prioritas);
    } else if (aksi === 'edit') {
      // Kolom C-G: Nama | Kategori | Prioritas | Estimasi | Catatan. Tanggal pengajuan & status tidak diubah.
      if (!body.nama) return jsonOut({ status: 'error', pesan: 'Nama barang belum diisi' });
      sheet.getRange(baris, 3, 1, 5).setValues([[body.nama, body.kategori || 'Lainnya', body.prioritas || 'Sedang',
        angkaAtauKosong(body.estimasi), body.catatan || '']]);
      // tanggal pengajuan boleh dikoreksi; tanggal terbeli juga kalau barangnya sudah terbeli
      var diajukanBaru = waktuDari(body);
      if (diajukanBaru) sheet.getRange(baris, 2).setValue(diajukanBaru);
      var selesaiBaru = waktuDari({ waktu: body.waktuSelesai });
      if (selesaiBaru && sheet.getRange(baris, 8).getValue() !== 'Belum') sheet.getRange(baris, 9).setValue(selesaiBaru);
    } else if (aksi === 'hapus') {
      sheet.deleteRow(baris);
    } else {
      return jsonOut({ status: 'error', pesan: 'Aksi tidak dikenal' });
    }
    return jsonOut({ status: 'ok' });
  } finally {
    lock.releaseLock();
  }
}

function cariBarisBelanja(sheet, id) {
  return cariBarisId(sheet, id);
}

function cariBarisId(sheet, id) {
  if (!id || sheet.getLastRow() < 2) return -1;
  var ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) return i + 2;
  }
  return -1;
}

// ===== Rekap hutang (BARU) =====
// Tab Data_Hutang (buku catatan, satu baris = satu kejadian):
// ID | Dicatat | Tanggal | Platform | Jenis | Nominal (Rp) | Catatan
// Jenis: Saldo Awal (+) / Tarik (+, ambil hutang lagi) / Bayar (−). Saldo dihitung di halaman.
// Tab Hutang_Platform (pengaturan skema bayar per platform):
// Platform | Cicilan/Bulan (Rp) | Jatuh Tempo (tgl) | Diubah
var KOLOM_HUTANG = ['ID', 'Dicatat', 'Tanggal', 'Platform', 'Jenis', 'Nominal (Rp)', 'Catatan'];
var KOLOM_HUTANG_PLATFORM = ['Platform', 'Cicilan/Bulan (Rp)', 'Jatuh Tempo (tgl)', 'Diubah'];
var JENIS_HUTANG = ['Saldo Awal', 'Tarik', 'Bayar'];

// "2026-12-01" -> Date tanpa jam (biar tidak geser hari karena zona waktu)
function tanggalDariTeks(t) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(t || ''));
  if (!m) return new Date();
  return new Date(+m[1], +m[2] - 1, +m[3]);
}

function barisHutang(e) {
  return [e.id || Utilities.getUuid().slice(0, 8), new Date(), tanggalDariTeks(e.tanggal), e.platform,
    e.jenisHutang, angkaAtauKosong(e.nominal), e.catatan || ''];
}

function cekIsianHutang(e) {
  if (!e.platform) return 'Platform belum dipilih';
  if (JENIS_HUTANG.indexOf(e.jenisHutang) < 0) return 'Jenis catatan tidak dikenal';
  if (angkaAtauKosong(e.nominal) === '') return 'Nominal belum diisi';
  return '';
}

function doPostHutang(body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = ambilSheet('Data_Hutang', KOLOM_HUTANG);
    var aksi = body.aksi;

    if (aksi === 'tambah') {
      var salah = cekIsianHutang(body);
      if (salah) return jsonOut({ status: 'error', pesan: salah });
      if (cariBarisId(sheet, body.id) > 0) return jsonOut({ status: 'duplikat', id: body.id });
      sheet.appendRow(barisHutang(body));
      return jsonOut({ status: 'ok', id: body.id });
    }

    if (aksi === 'tambahBanyak') {
      // dipakai saat isi saldo awal semua platform sekaligus
      var daftar = body.daftar || [];
      var rows = [];
      for (var i = 0; i < daftar.length; i++) {
        if (cekIsianHutang(daftar[i])) continue;
        if (cariBarisId(sheet, daftar[i].id) > 0) continue;
        rows.push(barisHutang(daftar[i]));
      }
      if (rows.length) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, KOLOM_HUTANG.length).setValues(rows);
      return jsonOut({ status: 'ok', jumlah: rows.length });
    }

    if (aksi === 'atur') {
      var setel = ambilSheet('Hutang_Platform', KOLOM_HUTANG_PLATFORM);
      var nilai = [body.platform, angkaAtauKosong(body.cicilan), angkaAtauKosong(body.jatuhTempo), new Date()];
      var b = cariBarisId(setel, body.platform);
      if (b > 0) setel.getRange(b, 1, 1, 4).setValues([nilai]);
      else setel.appendRow(nilai);
      return jsonOut({ status: 'ok' });
    }

    var baris = cariBarisId(sheet, body.id);
    if (baris < 1) return jsonOut({ status: 'error', pesan: 'Catatan tidak ditemukan' });

    if (aksi === 'edit') {
      var salahEdit = cekIsianHutang(body);
      if (salahEdit) return jsonOut({ status: 'error', pesan: salahEdit });
      // Kolom C-G: Tanggal | Platform | Jenis | Nominal | Catatan. ID & waktu dicatat tetap.
      sheet.getRange(baris, 3, 1, 5).setValues([[tanggalDariTeks(body.tanggal), body.platform, body.jenisHutang,
        angkaAtauKosong(body.nominal), body.catatan || '']]);
    } else if (aksi === 'hapus') {
      sheet.deleteRow(baris);
    } else {
      return jsonOut({ status: 'error', pesan: 'Aksi tidak dikenal' });
    }
    return jsonOut({ status: 'ok' });
  } finally {
    lock.releaseLock();
  }
}
