// Fungsi bersama Keluarga Tracker: baca Sheet, kirim ke Apps Script, toast, format angka, pemilih waktu.
(function() {
  var SHEET_ID = '1aBhGNP7LP9D0Ig38mA1HVwYiEwAhL07UO6Zp792h40A';
  var API_URL = 'https://script.google.com/macros/s/AKfycbz2fNoY5c2wW1BhZtxJZcnKEAtFGDWbvCiZQCot-GjrS-GIf8oS_TqN74gErDNMWcwGww/exec';
  var HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

  function dua(n) { return ('0' + n).slice(-2); }
  function nilai(c) { return c && c.v !== null && c.v !== undefined && c.v !== '' ? c.v : null; }
  function tgl(raw) {
    if (raw && raw.v !== undefined) raw = raw.v;
    var m = raw && /Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+),(\d+))?\)/.exec(raw);
    return m ? new Date(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) : null;
  }
  function rp(n) { return 'Rp ' + Math.round(n || 0).toLocaleString('id-ID'); }
  function rpPendek(n) {
    n = n || 0;
    if (n >= 1000000) return 'Rp ' + (n / 1000000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt';
    if (n >= 1000) return 'Rp ' + Math.round(n / 1000) + 'rb';
    return rp(n);
  }
  function angka1(n) { return n.toLocaleString('id-ID', { maximumFractionDigits: 1 }); }
  function angkaDari(s) { var d = String(s || '').replace(/[^\d]/g, ''); return d ? parseInt(d, 10) : null; }
  function desimalDari(s) { var v = parseFloat(String(s || '').replace(/\s/g, '').replace(',', '.')); return isNaN(v) ? null : v; }
  function formatRibuan(el) { var n = angkaDari(el.value); el.value = n == null ? '' : n.toLocaleString('id-ID'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function jam(d) { return dua(d.getHours()) + ':' + dua(d.getMinutes()); }
  function samaHari(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function labelHari(d) {
    var kini = new Date(), kemarin = new Date(); kemarin.setDate(kemarin.getDate() - 1);
    if (samaHari(d, kini)) return 'Hari ini';
    if (samaHari(d, kemarin)) return 'Kemarin';
    return HARI[d.getDay()] + ', ' + d.getDate() + ' ' + d.toLocaleDateString('id-ID', { month: 'short' });
  }
  function teksTanggal(d) { return d.getFullYear() + '-' + dua(d.getMonth() + 1) + '-' + dua(d.getDate()); }
  function teksWaktu(d) { return teksTanggal(d) + 'T' + jam(d); }
  function dariTeks(t) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(t || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : null;
  }
  function getar() { if (navigator.vibrate) try { navigator.vibrate(8); } catch (e) {} }

  // Baca satu tab lewat gviz. Kalau tab belum ada, gviz mengembalikan tab pertama:
  // cek judul kolom (opsi.cekKolom = [indeks, 'Judul']) supaya data tab lain tidak ikut terbaca.
  function ambil(sheet, opsi) {
    opsi = opsi || {};
    var url = 'https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/gviz/tq?tqx=out:json&headers=1&sheet=' + encodeURIComponent(sheet) + '&_=' + Date.now();
    return fetch(url).then(function(r) { return r.text(); }).then(function(text) {
      var json = JSON.parse(text.substring(text.indexOf('(') + 1, text.lastIndexOf(')')));
      if (json.status === 'error' || !json.table) return [];
      if (opsi.cekKolom) {
        var col = json.table.cols[opsi.cekKolom[0]];
        if (!col || String(col.label || '').trim() !== opsi.cekKolom[1]) return [];
      }
      return json.table.rows;
    });
  }

  // Kirim ke Apps Script. Resolve dengan jawaban server; reject kalau gagal/ditolak.
  function kirim(payload) {
    return fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function(r) { return r.json(); })
      .then(function(res) {
        if (res.status === 'error') throw new Error(res.pesan || 'Ditolak server');
        return res;
      });
  }

  var toastTimer;
  function toast(teks, opsi) {
    opsi = opsi || {};
    var el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
      el.innerHTML = '<span class="pesan"></span><button style="display:none"></button>';
      document.body.appendChild(el);
    }
    var aksi = el.querySelector('button');
    el.querySelector('.pesan').textContent = teks;
    el.className = 'tampil' + (opsi.gagal ? ' gagal' : '');
    if (opsi.aksi) { aksi.textContent = opsi.aksi; aksi.style.display = ''; aksi.onclick = function() { sembunyi(); opsi.onAksi(); }; }
    else { aksi.style.display = 'none'; aksi.onclick = null; }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(sembunyi, opsi.lama || (opsi.aksi ? 5000 : 2600));
    function sembunyi() { el.className = el.className.replace('tampil', '').trim(); }
  }

  // Tombol simpan dengan status memuat. Teks asli disimpan supaya bisa dikembalikan.
  function tombolMemuat(btn, memuat, teks) {
    if (!btn.dataset.asli) btn.dataset.asli = btn.querySelector('.teks') ? btn.querySelector('.teks').textContent : btn.textContent;
    btn.disabled = memuat;
    btn.classList.toggle('memuat', memuat);
    var t = btn.querySelector('.teks');
    if (t) t.textContent = memuat ? (teks || 'Menyimpan…') : btn.dataset.asli;
  }

  function sorot(el) {
    if (!el) return;
    var r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('sorot');
    setTimeout(function() { el.classList.remove('sorot'); }, 1500);
  }

  // Pemilih "Kapan?": default Sekarang. Bisa diganti untuk catatan susulan (lupa catat).
  // mode 'waktu' = tanggal + jam, 'tanggal' = tanggal saja.
  function pilihWaktu(wadah, opsi) {
    opsi = opsi || {};
    var mode = opsi.mode || 'waktu';
    var el = typeof wadah === 'string' ? document.getElementById(wadah) : wadah;
    var manual = false;
    el.classList.add('waktu');
    el.innerHTML =
      '<div class="ringkas"><div class="isi"></div><button type="button">Ubah</button></div>' +
      '<div class="atur"><div class="chips"></div>' +
      '<input type="' + (mode === 'waktu' ? 'datetime-local' : 'date') + '" aria-label="Tanggal' + (mode === 'waktu' ? ' dan jam' : '') + '">' +
      '<div class="hint">' + (opsi.hint || 'Lupa catat? Pilih kapan sebenarnya kejadian.') + '</div></div>';
    var isi = el.querySelector('.isi'), btn = el.querySelector('.ringkas button'), input = el.querySelector('input'), chips = el.querySelector('.chips');
    var PILIHAN = mode === 'waktu'
      ? [['Sekarang', 0], ['1 jam lalu', -60], ['3 jam lalu', -180], ['Kemarin', -1440]]
      : [['Hari ini', 0], ['Kemarin', -1440], ['2 hari lalu', -2880]];

    function batasAtas() { input.max = mode === 'waktu' ? teksWaktu(new Date()) : teksTanggal(new Date()); }
    function tanggalInput() { return dariTeks(input.value); }
    function tampil() {
      var d = manual ? tanggalInput() : new Date();
      if (!manual) {
        isi.innerHTML = (mode === 'waktu' ? 'Sekarang' : 'Hari ini') + '<small>' + (opsi.ketDefault || 'tercatat otomatis') + '</small>';
      } else if (d) {
        isi.innerHTML = labelHari(d) + (mode === 'waktu' ? ', ' + jam(d) : '') + '<small>catatan susulan</small>';
      } else {
        isi.innerHTML = 'Pilih tanggal<small>catatan susulan</small>';
      }
      el.classList.toggle('manual', manual);
      btn.textContent = el.classList.contains('terbuka') ? 'Selesai' : 'Ubah';
      Array.prototype.forEach.call(chips.children, function(c) { c.classList.remove('active'); });
      if (!manual) chips.children[0].classList.add('active');
      if (opsi.onUbah) opsi.onUbah();
    }
    function setMenit(menit) {
      batasAtas();
      var d = new Date(Date.now() + menit * 60000);
      input.value = mode === 'waktu' ? teksWaktu(d) : teksTanggal(d);
      manual = menit !== 0;
      tampil();
    }
    chips.innerHTML = PILIHAN.map(function(p, i) { return '<button type="button" data-i="' + i + '">' + p[0] + '</button>'; }).join('');
    chips.addEventListener('click', function(e) {
      var b = e.target.closest('button'); if (!b) return;
      setMenit(PILIHAN[+b.dataset.i][1]);
      b.classList.add('active');
    });
    btn.addEventListener('click', function() {
      var buka = !el.classList.contains('terbuka');
      el.classList.toggle('terbuka', buka);
      if (buka && !manual) { batasAtas(); input.value = mode === 'waktu' ? teksWaktu(new Date()) : teksTanggal(new Date()); }
      tampil();
    });
    input.addEventListener('input', function() {
      var d = tanggalInput();
      var kini = new Date();
      manual = !!d && !(mode === 'waktu' ? Math.abs(d - kini) < 60000 : samaHari(d, kini));
      if (!d) manual = true;
      tampil();
    });

    var api = {
      // null = pakai waktu sekarang (server yang isi). String = waktu pilihan.
      nilai: function() { return manual ? input.value || null : null; },
      tanggal: function() { return manual ? (tanggalInput() || new Date()) : new Date(); },
      manual: function() { return manual; },
      // pesan salah, atau '' kalau aman
      cek: function() {
        if (!manual) return '';
        var d = tanggalInput();
        if (!d) return 'Tanggalnya belum lengkap';
        if (d.getTime() > Date.now() + 5 * 60000) return 'Waktunya belum terjadi. Pilih waktu yang sudah lewat.';
        return '';
      },
      reset: function() { manual = false; el.classList.remove('terbuka'); input.value = ''; tampil(); }
    };
    tampil();
    return api;
  }

  window.KT = {
    SHEET_ID: SHEET_ID, API_URL: API_URL,
    nilai: nilai, tgl: tgl, rp: rp, rpPendek: rpPendek, angka1: angka1, angkaDari: angkaDari, desimalDari: desimalDari,
    formatRibuan: formatRibuan, esc: esc, jam: jam, labelHari: labelHari, samaHari: samaHari, teksTanggal: teksTanggal, dariTeks: dariTeks,
    getar: getar, ambil: ambil, kirim: kirim, toast: toast, tombolMemuat: tombolMemuat, sorot: sorot, pilihWaktu: pilihWaktu
  };
})();
