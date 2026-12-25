const SUPABASE_URL = "https://wquhcectynbnswjstddr.supabase.co";
const SUPABASE_KEY = "sb_publishable_IBCjipppdlnKQl1IgJ5nRw_aMzJhXAY";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = (pemilih) => document.querySelector(pemilih);
const formatRupiah = (nilai) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(nilai || 0));
const formatNominalInput = (nilai) => {
  const digit = String(nilai ?? "").replace(/\D/g, "");
  return digit.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
};
function pasangFormatNominal(input) {
  input.addEventListener("input", () => {
    const posisi = input.selectionStart ?? input.value.length;
    const jumlahDigitSebelum = input.value.slice(0, posisi).replace(/\D/g, "").length;
    const hasil = formatNominalInput(input.value);
    input.value = hasil;
    let posisiBaru = 0, digitTerhitung = 0;
    while (posisiBaru < hasil.length && digitTerhitung < jumlahDigitSebelum) {
      if (/\d/.test(hasil[posisiBaru])) digitTerhitung++;
      posisiBaru++;
    }
    input.setSelectionRange(posisiBaru, posisiBaru);
  });
}
const formatTanggal = (nilai) => new Date(nilai + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
const bulanIni = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const tanggalIni = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
function tanggalSebelum(tanggal) {
  const [tahun, bulan, hari] = tanggal.split("-").map(Number);
  const d = new Date(Date.UTC(tahun, bulan - 1, hari));
  d.setUTCDate(d.getUTCDate() - 1);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}
const kategoriBawaan = {
  pemasukan: ["Gaji", "Usaha", "Bonus", "Investasi", "Hadiah", "Lainnya"],
  pengeluaran: ["Makanan", "Transportasi", "Belanja", "Tagihan", "Tempat tinggal", "Kesehatan", "Pendidikan", "Hiburan", "Keluarga", "Lainnya"]
};
let kategori = { pemasukan: [], pengeluaran: [] };
let pengguna = null;
let transaksi = [];
let targetTabungan = [];
let transferTabungan = [];
let anggaranBulanan = [];
let pengaturanKeuangan = { opening_balance: 0, opening_date: tanggalIni() };
let semuaKategori = [];
let filterRincianLaporan = "";
let catatanBulananId = null;
let pesanTimer;
const transaksiSedangDihapus = new Set();

function ambilKunciPermintaan(nama, payload) {
  const signature = JSON.stringify(payload);
  const storageKey = "myfinance:" + nama + ":pending";
  try {
    const tersimpan = JSON.parse(sessionStorage.getItem(storageKey) || "null");
    if (tersimpan?.signature === signature && tersimpan?.key) return tersimpan.key;
    const key = crypto.randomUUID();
    sessionStorage.setItem(storageKey, JSON.stringify({ signature, key }));
    return key;
  } catch (_) {
    return crypto.randomUUID();
  }
}
function hapusKunciPermintaan(nama) {
  try { sessionStorage.removeItem("myfinance:" + nama + ":pending"); } catch (_) {}
}
function pesanDataBelumTermuat(label) {
  beriPesan(label + " sudah dikirim, tetapi data terbaru gagal dimuat. Jangan kirim ulang dulu; muat ulang halaman untuk memastikan hasilnya.", true);
}

function dampakTransferSampai(tanggal) {
  return transferTabungan.filter(item => item.transfer_date >= pengaturanKeuangan.opening_date && item.transfer_date <= tanggal)
    .reduce((total,item) => total + (item.transfer_type === "setoran" ? -1 : 1) * Number(item.amount),0);
}
function saldoRekeningTabungan() {
  return transferTabungan.reduce((total,item) => total + (item.transfer_type === "setoran" ? 1 : -1) * Number(item.amount),0);
}
function gambarRiwayatTransfer() {
  $("#saldo-rekening-tabungan").textContent = formatRupiah(saldoRekeningTabungan());
  const daftar = [...transferTabungan].sort((a,b) => b.transfer_date.localeCompare(a.transfer_date) || String(b.created_at).localeCompare(String(a.created_at)));
  $("#riwayat-transfer-tabungan").innerHTML = daftar.length ? `<table class="tabel"><thead><tr><th>TANGGAL</th><th>JENIS</th><th>TARGET</th><th>NOMINAL</th><th>CATATAN</th></tr></thead><tbody>${daftar.map(item => {
    const target = targetTabungan.find(x => x.id === item.goal_id), setoran = item.transfer_type === "setoran";
    return `<tr><td>${formatTanggal(item.transfer_date)}</td><td><span class="label-transfer ${setoran ? "setoran" : "penarikan"}">${setoran ? "Setoran" : "Penarikan"}</span></td><td>${aman(target?.name || "Target dihapus")}</td><td class="nominal ${setoran ? "pengeluaran" : "pemasukan"}">${setoran ? "−" : "+"}${formatRupiah(item.amount)}</td><td>${aman(item.description || "—")}</td></tr>`;
  }).join("")}</tbody></table>` : '<p class="kosong">Belum ada transaksi tabungan.</p>';
}
function beriPesan(teks, gagal = false) {
  const el = $("#pemberitahuan");
  el.textContent = teks;
  el.classList.toggle("gagal", gagal);
  el.classList.add("tampil");
  clearTimeout(pesanTimer);
  pesanTimer = setTimeout(() => el.classList.remove("tampil"), 2800);
}
function aman(teks) {
  return String(teks ?? "").replace(/[&<>"']/g, (huruf) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[huruf]);
}
function tampilkanKategori(jenis, terpilih) {
  const pilihan = [...kategori[jenis]];
  if (terpilih && !pilihan.includes(terpilih)) pilihan.push(terpilih);
  $("#kategori").innerHTML = pilihan.map((nama) => `<option value="${aman(nama)}" ${nama === terpilih ? "selected" : ""}>${aman(nama)}</option>`).join("");
}
async function muatKategori() {
  let hasil = await db.from("categories").select("*").order("name");
  if (hasil.error) throw hasil.error;
  if (!hasil.data.length) {
    const awal = Object.entries(kategoriBawaan).flatMap(([jenis, daftar]) => daftar.map((name) => ({
      user_id: pengguna.id, name, transaction_type: jenis
    })));
    const simpan = await db.from("categories").insert(awal).select();
    if (simpan.error) throw simpan.error;
    hasil = { data: simpan.data };
  }
  semuaKategori = hasil.data || [];
  kategori = {
    pemasukan: semuaKategori.filter((item) => item.transaction_type === "pemasukan" && item.is_active).map((item) => item.name),
    pengeluaran: semuaKategori.filter((item) => item.transaction_type === "pengeluaran" && item.is_active).map((item) => item.name)
  };
  gambarKelolaKategori();
}
function gambarKelolaKategori() {
  for (const jenis of ["pemasukan", "pengeluaran"]) {
    const daftar = semuaKategori.filter((item) => item.transaction_type === jenis);
    const wadah = $("#daftar-kategori-" + jenis);
    wadah.innerHTML = daftar.length ? daftar.map((item) => `
      <div class="baris-kelola-kategori ${item.is_active ? "" : "nonaktif"}">
        <span>${aman(item.name)} ${item.is_active ? "" : "<small>(Nonaktif)</small>"}</span>
        <div><button type="button" data-ubah-kategori="${item.id}">Ubah</button>
        <button type="button" data-hapus-kategori="${item.id}">${item.is_active ? "Hapus" : "Aktifkan"}</button></div>
      </div>`).join("") : '<p class="kosong">Belum ada kategori.</p>';
  }
}
async function tambahKategori(event) {
  event.preventDefault();
  const form = $("#form-kategori");
  const tombol = form.querySelector('button[type="submit"]');
  const name = $("#nama-kategori").value.trim();
  const transaction_type = $("#jenis-kategori").value;
  if (!name) return beriPesan("Masukkan nama kategori terlebih dahulu.", true);
  if (name.length > 40) return beriPesan("Nama kategori maksimal 40 karakter.", true);
  const duplikat = semuaKategori.some((item) =>
    item.transaction_type === transaction_type &&
    item.name.toLocaleLowerCase("id") === name.toLocaleLowerCase("id")
  );
  if (duplikat) return beriPesan("Kategori dengan nama itu sudah ada.", true);

  tombol.disabled = true;
  tombol.textContent = "Memeriksa sesi…";
  try {
    let sesiHasil = await db.auth.getSession();
    if (sesiHasil.error) throw sesiHasil.error;
    let sesi = sesiHasil.data.session;
    if (!sesi) {
      const refresh = await db.auth.refreshSession();
      if (refresh.error || !refresh.data.session) {
        throw new Error("Sesi masuk sudah berakhir. Silakan masuk kembali, lalu ulangi penambahan kategori.");
      }
      sesi = refresh.data.session;
    }
    pengguna = sesi.user;
    tombol.textContent = "Menyimpan…";
    const hasil = await db.from("categories")
      .insert({ user_id: sesi.user.id, name, transaction_type })
      .select("id,name,transaction_type,is_active,created_at")
      .single();
    if (hasil.error) {
      if (hasil.error.code === "23505") throw new Error("Kategori dengan nama itu sudah ada.");
      if (hasil.error.code === "42501" || hasil.error.code === "PGRST301") {
        throw new Error("Sesi atau izin penyimpanan kategori ditolak. Muat ulang halaman dan masuk kembali. Detail: " + hasil.error.message);
      }
      throw new Error("Kategori gagal ditambahkan: " + hasil.error.message);
    }
    semuaKategori = [...semuaKategori, hasil.data];
    kategori[transaction_type] = [...kategori[transaction_type], hasil.data.name];
    gambarKelolaKategori();
    form.reset();
    tampilkanKategori(transaction_type);
    beriPesan("Kategori berhasil ditambahkan.");
  } catch (error) {
    beriPesan(error.message || "Terjadi kesalahan saat menambahkan kategori.", true);
  } finally {
    tombol.disabled = false;
    tombol.textContent = "＋ Tambah kategori";
  }
}
async function ubahKategori(id) {
  const item = semuaKategori.find((kategoriItem) => kategoriItem.id === id);
  if (!item) return;
  const nama = prompt("Masukkan nama kategori baru:", item.name);
  if (nama === null) return;
  const name = nama.trim();
  if (!name) return beriPesan("Nama kategori tidak boleh kosong.", true);
  const hasil = await db.from("categories").update({ name }).eq("id", id);
  if (hasil.error) return beriPesan("Kategori gagal diubah: " + hasil.error.message, true);
  if (item.name !== name) {
    const ubahRiwayat = await db.from("transactions").update({ category: name }).eq("user_id", pengguna.id).eq("transaction_type", item.transaction_type).eq("category", item.name);
    if (ubahRiwayat.error) return beriPesan("Nama kategori berubah, tetapi riwayat lama gagal disesuaikan: " + ubahRiwayat.error.message, true);
    const ubahAnggaran = await db.from("monthly_budgets").update({ category: name, updated_at: new Date().toISOString() }).eq("user_id", pengguna.id).eq("category", item.name);
    if (ubahAnggaran.error) return beriPesan("Nama kategori berubah, tetapi anggaran lama gagal disesuaikan: " + ubahAnggaran.error.message, true);
  }
  await muatKategori();
  await muatSemuaData();
  beriPesan("Nama kategori berhasil diperbarui.");
}
async function hapusKategori(id) {
  const item = semuaKategori.find((kategoriItem) => kategoriItem.id === id);
  if (!item) return;
  if (!item.is_active) {
    const aktifkan = await db.from("categories").update({ is_active: true }).eq("id", id);
    if (aktifkan.error) return beriPesan("Kategori gagal diaktifkan: " + aktifkan.error.message, true);
    await muatKategori();
    return beriPesan("Kategori diaktifkan kembali.");
  }
  if (!confirm(`Hapus kategori "${item.name}" dari pilihan transaksi?`)) return;
  const dipakai = await db.from("transactions").select("id", { count: "exact", head: true }).eq("user_id", pengguna.id).eq("transaction_type", item.transaction_type).eq("category", item.name);
  if (dipakai.error) return beriPesan("Gagal memeriksa penggunaan kategori: " + dipakai.error.message, true);
  const dipakaiAnggaran = await db.from("monthly_budgets").select("id", { count: "exact", head: true }).eq("user_id", pengguna.id).eq("category", item.name);
  if (dipakaiAnggaran.error) return beriPesan("Gagal memeriksa anggaran kategori: " + dipakaiAnggaran.error.message, true);
  const hasil = dipakai.count > 0 || dipakaiAnggaran.count > 0
    ? await db.from("categories").update({ is_active: false }).eq("id", id)
    : await db.from("categories").delete().eq("id", id);
  if (hasil.error) return beriPesan("Kategori gagal dihapus: " + hasil.error.message, true);
  await muatKategori();
  tampilkanKategori("pemasukan");
  beriPesan(dipakai.count > 0 || dipakaiAnggaran.count > 0 ? "Kategori dinonaktifkan agar riwayat transaksi dan anggaran tetap utuh." : "Kategori berhasil dihapus.");
}
function bukaHalaman(nama) {
  document.querySelectorAll(".nav-item").forEach((tombol) => tombol.classList.toggle("aktif", tombol.dataset.halaman === nama));
  ["ringkasan", "transaksi", "tabungan", "anggaran", "kategori", "laporan"].forEach((halaman) => $("#halaman-" + halaman).classList.toggle("tersembunyi", halaman !== nama));
  $("#judul-halaman").textContent = ({ ringkasan: "Ringkasan keuangan", transaksi: "Daftar transaksi", tabungan: "Target tabungan", anggaran: "Anggaran bulanan", kategori: "Kelola kategori", laporan: "Laporan keuangan" })[nama];
  if (nama === "transaksi") gambarDaftarTransaksi();
  if (nama === "tabungan") gambarTarget();
  if (nama === "anggaran") { if (!$("#bulan-anggaran").value) $("#bulan-anggaran").value = bulanIni(); siapkanKategoriAnggaran(); muatAnggaranBulanan(); }
  if (nama === "kategori") gambarKelolaKategori();
  if (nama === "laporan") { siapkanPeriodeLaporan(); gambarLaporan(); muatCatatanBulanan(); }
}
function tampilkanAplikasi(akun) {
  pengguna = akun;
  $("#layar-masuk").classList.add("tersembunyi");
  $("#aplikasi").classList.remove("tersembunyi");
  $("#email-pengguna").textContent = akun.email || "Akun pribadi";
  $("#tanggal-hari-ini").textContent = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).toUpperCase();
  bukaHalaman("ringkasan");
  muatSemuaData();
}
function tampilkanMasuk() {
  pengguna = null;
  $("#aplikasi").classList.add("tersembunyi");
  $("#layar-masuk").classList.remove("tersembunyi");
}
async function muatSemuaData() {
  try {
    await muatKategori();
    const [hasilTransaksi, hasilTarget, hasilPengaturan, hasilTransfer] = await Promise.all([
      db.from("transactions").select("*").order("transaction_date", { ascending: false }).order("created_at", { ascending: false }),
      db.from("savings_goals").select("*").order("created_at", { ascending: false }),
      db.from("user_finance_settings").select("opening_balance,opening_date").eq("user_id", pengguna.id).maybeSingle(),
      db.from("savings_transfers").select("*").order("transfer_date", { ascending: false }).order("created_at", { ascending: false })
    ]);
    if (hasilTransaksi.error) throw hasilTransaksi.error;
    if (hasilTarget.error) throw hasilTarget.error;
    if (hasilPengaturan.error) throw hasilPengaturan.error;
    if (hasilTransfer.error) throw hasilTransfer.error;
    transaksi = hasilTransaksi.data || [];
    targetTabungan = hasilTarget.data || [];
    transferTabungan = hasilTransfer.data || [];
    pengaturanKeuangan = hasilPengaturan.data || { opening_balance: 0, opening_date: tanggalIni() };
    gambarRingkasan();
    siapkanFilterKategori();
    gambarDaftarTransaksi();
    gambarTarget();
    gambarRiwayatTransfer();
    if (!$("#halaman-anggaran").classList.contains("tersembunyi")) gambarAnggaran();
    if (!$("#halaman-laporan").classList.contains("tersembunyi")) {
      siapkanPeriodeLaporan();
      gambarLaporan();
    }
    return true;
  } catch (error) {
    beriPesan("Data belum berhasil diperbarui: " + (error.message || "Periksa koneksi lalu coba lagi."), true);
    return false;
  }
}

function bukaDialogSaldoAwal() {
  $("#nominal-saldo-awal").value = Number(pengaturanKeuangan.opening_balance || 0);
  $("#tanggal-saldo-awal").value = pengaturanKeuangan.opening_date || tanggalIni();
  $("#dialog-saldo-awal").showModal();
}
async function simpanSaldoAwal(event) {
  event.preventDefault();
  const opening_balance = Number($("#nominal-saldo-awal").value);
  const opening_date = $("#tanggal-saldo-awal").value;
  if (!pengguna?.id) return beriPesan("Sesi masuk tidak ditemukan. Silakan masuk kembali.", true);
  if (!Number.isFinite(opening_balance) || opening_balance < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(opening_date) || opening_date > tanggalIni()) {
    return beriPesan("Periksa nominal dan tanggal saldo awal. Tanggal tidak boleh di masa depan.", true);
  }
  const catatanSebelumSaldoAwal = [
    ...transaksi.filter(item => item.transaction_date < opening_date).map(item => item.transaction_date),
    ...transferTabungan.filter(item => item.transfer_date < opening_date).map(item => item.transfer_date)
  ];
  if (catatanSebelumSaldoAwal.length) {
    const tanggalTerlama = catatanSebelumSaldoAwal.sort()[0];
    return beriPesan("Tanggal saldo awal tidak boleh melewati transaksi yang sudah tercatat (" + formatTanggal(tanggalTerlama) + ").", true);
  }
  const tombol = $("#form-saldo-awal").querySelector('button[type="submit"]');
  if (tombol.disabled) return;
  tombol.disabled = true;
  const teksTombol = tombol.textContent;
  tombol.textContent = "Menyimpan…";
  try {
    const hasil = await db.from("user_finance_settings").upsert({
      user_id: pengguna.id, opening_balance, opening_date, updated_at: new Date().toISOString()
    }, { onConflict: "user_id" }).select("opening_balance,opening_date").single();
    if (hasil.error) throw hasil.error;
    pengaturanKeuangan = hasil.data;
    $("#dialog-saldo-awal").close();
    if (await muatSemuaData()) beriPesan("Saldo awal berhasil disimpan. Saldo, anggaran, dan laporan sudah diperbarui.");
    else pesanDataBelumTermuat("Saldo awal");
  } catch (error) {
    beriPesan("Saldo awal gagal disimpan: " + (error.message || "Terjadi kesalahan."), true);
  } finally {
    tombol.disabled = false;
    tombol.textContent = teksTombol;
  }
}

function ringkasanBulan() {
  const bulan = bulanIni();
  const data = transaksi.filter((item) => item.transaction_date >= pengaturanKeuangan.opening_date && item.transaction_date.slice(0, 7) === bulan);
  const masuk = data.filter((item) => item.transaction_type === "pemasukan").reduce((jumlah, item) => jumlah + Number(item.amount), 0);
  const keluar = data.filter((item) => item.transaction_type === "pengeluaran").reduce((jumlah, item) => jumlah + Number(item.amount), 0);
  return { data, masuk, keluar, saldo: masuk - keluar };
}
function gambarRingkasan() {
  const ringkasan = ringkasanBulan();
  const transaksiSejakSaldoAwal = transaksi.filter((item) => item.transaction_date >= pengaturanKeuangan.opening_date);
  const perubahanSaldo = transaksiSejakSaldoAwal.reduce((jumlah, item) => jumlah + (item.transaction_type === "pemasukan" ? 1 : -1) * Number(item.amount), 0);
  const saldoSaatIni = Number(pengaturanKeuangan.opening_balance || 0) + perubahanSaldo + dampakTransferSampai(tanggalIni());
  $("#saldo-bulan").textContent = formatRupiah(saldoSaatIni);
  $("#jumlah-transaksi").textContent = transaksiSejakSaldoAwal.length + " transaksi sejak " + formatTanggal(pengaturanKeuangan.opening_date);
  $("#label-periode").textContent = "Saldo awal " + formatRupiah(pengaturanKeuangan.opening_balance || 0);
  $("#total-pemasukan").textContent = formatRupiah(ringkasan.masuk);
  $("#total-pengeluaran").textContent = formatRupiah(ringkasan.keluar);
  $("#total-tabungan").textContent = formatRupiah(targetTabungan.reduce((jumlah, target) => jumlah + Number(target.current_amount), 0));
  gambarTransaksiTerbaru(transaksi.slice(0, 5));
  gambarDonatPengeluaran(ringkasan.data.filter(item => item.transaction_type === "pengeluaran"));
  gambarTargetRingkas();
  gambarGrafik();
}

function ikonKategori(nama, jenis) {
  const n = String(nama || "").toLocaleLowerCase("id");
  if (/makan|minum|restoran|dapur|grocer/.test(n)) return "🍽";
  if (/transport|bensin|bbm|kendaraan|parkir|tol/.test(n)) return "🚗";
  if (/belanja|pakaian|fashion/.test(n)) return "🛍";
  if (/tagihan|listrik|air|internet|pulsa/.test(n)) return "🧾";
  if (/rumah|tempat tinggal|sewa|properti/.test(n)) return "🏠";
  if (/kesehatan|obat|dokter/.test(n)) return "💊";
  if (/pendidikan|sekolah|kursus/.test(n)) return "📚";
  if (/hiburan|musik|film|game/.test(n)) return "🎬";
  if (/gaji|salary/.test(n)) return "💼";
  if (/usaha|bisnis|freelance/.test(n)) return "💻";
  if (/bonus|hadiah/.test(n)) return "🎁";
  if (/investasi/.test(n)) return "📈";
  return jenis === "pemasukan" ? "💰" : "📌";
}
function gambarDonatPengeluaran(data) {
  const warna = ["#22d3a6","#4f9cf9","#a78bfa","#f6bd60","#fb7185","#38bdf8","#f97316","#84cc16"];
  const total = data.reduce((sum,item) => sum + Number(item.amount), 0);
  const grup = new Map();
  data.forEach(item => {
    const nama = String(item.category || "Tanpa kategori");
    grup.set(nama, (grup.get(nama) || 0) + Number(item.amount));
  });
  const urut = [...grup.entries()].sort((a,b) => b[1] - a[1]);
  const daftar = urut.slice(0,7);
  if (urut.length > 7) {
    daftar.push(["Kategori lain (gabungan)", urut.slice(7).reduce((s,x) => s + x[1], 0)]);
  }
  if (!total) {
    $("#grafik-donat").innerHTML = "<div class='donat-kosong'>Belum ada<br>pengeluaran</div>";
    $("#legenda-donat").innerHTML = "<p class='kosong'>Catat pengeluaran untuk melihat komposisi kategori.</p>";
    return;
  }
  let akumulasi = 0;
  const segmen = daftar.map(([nama,nominal],i) => {
    const awal = akumulasi;
    akumulasi += nominal / total * 100;
    return warna[i % warna.length] + " " + awal + "% " + akumulasi + "%";
  });
  $("#grafik-donat").innerHTML = "<div class='donat-grafik' style='background:conic-gradient(" + segmen.join(",") + ")'><div class='donat-tengah'><small>Total keluar</small><strong>" + formatRupiah(total) + "</strong><span>" + data.length + " transaksi</span></div></div>";
  $("#legenda-donat").innerHTML = daftar.map(([nama,nominal],i) => "<div class='item-legenda-donat'><span><i style='background:" + warna[i % warna.length] + "'></i>" + aman(nama) + "</span><b>" + (nominal / total * 100).toFixed(1) + "% · " + formatRupiah(nominal) + "</b></div>").join("");
}
function gambarTransaksiTerbaru(data) {
  $("#transaksi-terbaru").innerHTML = data.length ? data.map(item =>
    "<article class='item-transaksi-terbaru'><span class='ikon-terbaru " + item.transaction_type + "'>" + ikonKategori(item.category,item.transaction_type) + "</span><span class='detail-terbaru'><b>" + aman(item.description || item.category) + "</b><small>" + aman(item.category) + " · " + formatTanggal(item.transaction_date) + "</small></span><strong class='nominal " + item.transaction_type + "'>" + (item.transaction_type === "pemasukan" ? "+" : "−") + formatRupiah(item.amount) + "</strong></article>"
  ).join("") : "<p class='kosong'>Belum ada transaksi yang tercatat.</p>";
}
function gambarTargetRingkas() {
  $("#target-ringkas").innerHTML = targetTabungan.length ? targetTabungan.slice(0,4).map(target => {
    const persen = Math.min(100, Number(target.current_amount) / Number(target.target_amount) * 100);
    return "<article class='target-ringkas-item'><div class='target-ringkas-atas'><b>🎯 " + aman(target.name) + "</b><strong>" + formatRupiah(target.current_amount) + " <small>/ " + formatRupiah(target.target_amount) + "</small></strong></div><div class='jalur-target'><i style='width:" + persen + "%'></i></div><div class='target-ringkas-bawah'><span>" + persen.toFixed(0) + "% tercapai</span><span>" + (target.target_date ? "Batas " + formatTanggal(target.target_date) : "Tanpa batas waktu") + "</span></div></article>";
  }).join("") : "<p class='kosong'>Belum ada target tabungan. Buat tujuan pertamamu.</p>";
}

function gambarGrafik() {
  const bulan = [];
  for (let i = 11; i >= 0; i--) {
    const tanggal = new Date();
    tanggal.setDate(1);
    tanggal.setMonth(tanggal.getMonth() - i);
    const kunci = `${tanggal.getFullYear()}-${String(tanggal.getMonth() + 1).padStart(2, "0")}`;
    const daftar = transaksi.filter((item) => item.transaction_date.slice(0, 7) === kunci);
    bulan.push({
      nama: tanggal.toLocaleDateString("id-ID", { month: "short" }),
      masuk: daftar.filter((item) => item.transaction_type === "pemasukan").reduce((a, b) => a + Number(b.amount), 0),
      keluar: daftar.filter((item) => item.transaction_type === "pengeluaran").reduce((a, b) => a + Number(b.amount), 0)
    });
  }
  const puncak = Math.max(...bulan.flatMap((item) => [item.masuk, item.keluar]), 1);
  $("#grafik-batang").innerHTML = bulan.map((item) => `<div class="kelompok-batang"><i class="batang masuk" title="Pemasukan: ${formatRupiah(item.masuk)}" style="height:${item.masuk ? Math.max(item.masuk / puncak * 100, 4) : 0}%;${item.masuk ? "" : "min-height:0;visibility:hidden;"}"></i><i class="batang keluar" title="Pengeluaran: ${formatRupiah(item.keluar)}" style="height:${item.keluar ? Math.max(item.keluar / puncak * 100, 4) : 0}%;${item.keluar ? "" : "min-height:0;visibility:hidden;"}"></i><span class="bulan-batang">${aman(item.nama)}</span></div>`).join("");
}
function buatTabel(data, denganAksi = true) {
  if (!data.length) return '<p class="kosong">Belum ada transaksi yang tercatat.</p>';
  return `<table class="tabel"><thead><tr><th>TRANSAKSI</th><th>TANGGAL</th><th>NOMINAL</th>${denganAksi ? "<th>AKSI</th>" : ""}</tr></thead><tbody>${data.map((item) => `<tr><td><div class="jenis-transaksi"><span class="ikon-transaksi ${item.transaction_type}">${item.transaction_type === "pemasukan" ? "↙" : "↗"}</span><span class="nama-transaksi"><b>${aman(item.description || item.category)}</b><small>${aman(item.category)}</small></span></div></td><td>${formatTanggal(item.transaction_date)}</td><td class="nominal ${item.transaction_type}">${item.transaction_type === "pemasukan" ? "+" : "−"} ${formatRupiah(item.amount)}</td>${denganAksi ? `<td><div class="aksi-baris"><button data-ubah="${item.id}">Ubah</button><button data-hapus="${item.id}">Hapus</button></div></td>` : ""}</tr>`).join("")}</tbody></table>`;
}
function gambarDaftarTransaksi() {
  const cari = ($("#cari-transaksi")?.value || "").toLocaleLowerCase("id");
  const jenis = $("#filter-jenis")?.value || "";
  const bulan = $("#filter-bulan")?.value || "";
  const kategoriDipilih = $("#filter-kategori")?.value || "";
  const dari = $("#filter-dari")?.value || "";
  const sampai = $("#filter-sampai")?.value || "";
  const data = transaksi.filter((item) => {
    const cocokCari = (item.description + " " + item.category).toLocaleLowerCase("id").includes(cari);
    return cocokCari && (!jenis || item.transaction_type === jenis) &&
      (!bulan || item.transaction_date.startsWith(bulan)) &&
      (!kategoriDipilih || item.category === kategoriDipilih) &&
      (!dari || item.transaction_date >= dari) &&
      (!sampai || item.transaction_date <= sampai);
  });
  $("#daftar-transaksi").innerHTML = buatTabel(data, true);
}
function gambarTarget() {
  $("#daftar-target").innerHTML = targetTabungan.length ? targetTabungan.map((target) => {
    const persen = Math.min(100, Number(target.current_amount) / Number(target.target_amount) * 100);
    return `<article class="kartu-target"><div class="target-atas"><b>${aman(target.name)}</b><div><button type="button" data-transfer-target="${target.id}">Setor / tarik</button> <button type="button" data-ubah-target="${target.id}">Ubah</button> <button data-hapus-target="${target.id}">Hapus</button></div></div><div class="target-angka"><strong>${formatRupiah(target.current_amount)}</strong><small>${persen.toFixed(0)}%</small></div><div class="jalur-target"><i style="width:${persen}%"></i></div><div class="target-bawah"><span>Target ${formatRupiah(target.target_amount)}</span><span>${target.target_date ? "Batas " + formatTanggal(target.target_date) : "Tanpa batas waktu"}</span></div></article>`;
  }).join("") : '<p class="kosong">Belum ada target tabungan. Buat target pertamamu.</p>';
}
function bukaDialogTransaksi(item = null) {
  $("#form-transaksi").reset();
  $("#id-transaksi").value = item?.id || "";
  $("#judul-dialog-transaksi").textContent = item ? "Ubah transaksi" : "Tambah transaksi";
  const jenis = item?.transaction_type || "pemasukan";
  document.querySelectorAll('input[name="jenis"]').forEach((radio) => radio.checked = radio.value === jenis);
  tampilkanKategori(jenis, item?.category);
  $("#nominal").value = item?.amount ? formatNominalInput(item.amount) : "";
  $("#tanggal-transaksi").value = item?.transaction_date || tanggalIni();
  $("#keterangan").value = item?.description || "";
  $("#dialog-transaksi").showModal();
}
async function simpanTransaksi(event) {
  event.preventDefault();
  const form = $("#form-transaksi");
  const tombol = form.querySelector('button[type="submit"]');
  if (tombol.disabled) return;
  const id = $("#id-transaksi").value;
  const jenis = document.querySelector('input[name="jenis"]:checked');
  const tanggal = $("#tanggal-transaksi").value;
  const nominal = Number($("#nominal").value.replace(/\D/g, ""));
  const kategori = $("#kategori").value.trim();
  if (!jenis) return beriPesan("Pilih jenis transaksi terlebih dahulu.", true);
  if (!Number.isFinite(nominal) || nominal <= 0) return beriPesan("Nominal harus lebih dari nol.", true);
  if (!kategori) return beriPesan("Pilih kategori transaksi.", true);
  if (!tanggal || Number.isNaN(Date.parse(tanggal + "T00:00:00"))) return beriPesan("Pilih tanggal transaksi yang valid.", true);
  if (tanggal > tanggalIni()) return beriPesan("Tanggal transaksi tidak boleh di masa depan.", true);
  if (tanggal < pengaturanKeuangan.opening_date) return beriPesan("Tanggal transaksi tidak boleh sebelum tanggal saldo awal (" + formatTanggal(pengaturanKeuangan.opening_date) + ").", true);
  const data = {
    user_id: pengguna.id,
    transaction_type: jenis.value,
    amount: nominal,
    category: kategori,
    transaction_date: tanggal,
    description: $("#keterangan").value.trim()
  };
  tombol.disabled = true;
  const teksTombol = tombol.textContent;
  tombol.textContent = "Menyimpan…";
  try {
    let hasil, requestKey = null;
    if (id) {
      hasil = await db.from("transactions").update(data).eq("id", id).eq("user_id", pengguna.id).select("id").maybeSingle();
    } else {
      requestKey = ambilKunciPermintaan("transaksi", data);
      hasil = await db.from("transactions")
        .upsert({ ...data, request_key: requestKey }, { onConflict: "user_id,request_key", ignoreDuplicates: true })
        .select("id").maybeSingle();
      if (!hasil.error && !hasil.data?.id) {
        hasil = await db.from("transactions").select("id")
          .eq("user_id", pengguna.id).eq("request_key", requestKey).single();
      }
    }
    if (hasil.error) throw hasil.error;
    if (!hasil.data?.id) throw new Error("Transaksi tidak ditemukan atau tidak memiliki izin untuk diubah.");
    $("#dialog-transaksi").close();
    if (await muatSemuaData()) {
      if (requestKey) hapusKunciPermintaan("transaksi");
      beriPesan(id ? "Transaksi berhasil diperbarui." : "Transaksi berhasil disimpan.");
    } else pesanDataBelumTermuat("Transaksi");
  } catch (error) {
    beriPesan("Transaksi gagal disimpan: " + error.message, true);
  } finally {
    tombol.disabled = false;
    tombol.textContent = teksTombol;
  }
}
async function hapusTransaksi(id) {
  if (!pengguna?.id || !id || transaksiSedangDihapus.has(id)) return;
  if (!confirm("Hapus transaksi ini? Tindakan ini tidak dapat dibatalkan.")) return;
  transaksiSedangDihapus.add(id);
  const tombol = Array.from(document.querySelectorAll("[data-hapus]")).find((item) => item.dataset.hapus === id);
  if (tombol) { tombol.disabled = true; tombol.textContent = "Menghapus…"; }
  try {
    const hasil = await db.from("transactions").delete().eq("id", id).eq("user_id", pengguna.id).select("id");
    if (hasil.error) throw hasil.error;
    if (!hasil.data?.length) throw new Error("Transaksi tidak ditemukan atau tidak memiliki izin untuk dihapus.");
    if (await muatSemuaData()) beriPesan("Transaksi berhasil dihapus.");
    else pesanDataBelumTermuat("Penghapusan transaksi");
  } catch (error) {
    beriPesan("Transaksi gagal dihapus: " + (error.message || "Terjadi kesalahan."), true);
  } finally {
    transaksiSedangDihapus.delete(id);
    if (tombol) { tombol.disabled = false; tombol.textContent = "Hapus"; }
  }
}

function siapkanPeriodeLaporan() {
  if (!$("#periode-bulan").value) $("#periode-bulan").value = bulanIni();
  if (!$("#bulan-catatan").value) $("#bulan-catatan").value = bulanIni();
  const tahunAktif = Number($("#periode-bulan").value.slice(0,4)) || new Date().getFullYear();
  const tahun = [...new Set([tahunAktif, ...transaksi.map((item) => Number(item.transaction_date.slice(0,4)))])].sort((a,b)=>b-a);
  const pilih = $("#periode-tahun"), sebelumnya = pilih.value;
  pilih.innerHTML = tahun.map((angka)=>`<option value="${angka}">${angka}</option>`).join("");
  pilih.value = tahun.includes(Number(sebelumnya)) ? sebelumnya : String(tahunAktif);
  $("#bulan-catatan").value = $("#periode-bulan").value || bulanIni();
}
function dataPeriodeLaporan() {
  const mode=$("#jenis-laporan").value, periode=mode==="bulanan"?$("#periode-bulan").value:$("#periode-tahun").value;
  return transaksi.filter(item=>item.transaction_date >= pengaturanKeuangan.opening_date && (mode==="bulanan"?item.transaction_date.startsWith(periode):item.transaction_date.startsWith(periode+"-")));
}
function gambarLaporan() {
  const mode=$("#jenis-laporan").value, periode=mode==="bulanan"?$("#periode-bulan").value:$("#periode-tahun").value, data=dataPeriodeLaporan();
  const awalPeriode = mode === "bulanan" ? periode + "-01" : periode + "-01-01";
  const saldoAwalTersedia = awalPeriode >= pengaturanKeuangan.opening_date;
  const saldoSebelumnya = saldoAwalTersedia ? Number(pengaturanKeuangan.opening_balance || 0) +
    transaksi.filter(item => item.transaction_date >= pengaturanKeuangan.opening_date && item.transaction_date < awalPeriode)
      .reduce((total,item) => total + (item.transaction_type === "pemasukan" ? 1 : -1) * Number(item.amount), 0) +
    dampakTransferSampai(tanggalSebelum(awalPeriode)) : null;
  $("#laporan-saldo-awal").textContent = saldoAwalTersedia ? formatRupiah(saldoSebelumnya) : "Belum tersedia";
  const tanggalSebelumnya = new Date(awalPeriode + "T00:00:00");
  tanggalSebelumnya.setDate(0);
  $("#laporan-keterangan-saldo-awal").textContent = saldoAwalTersedia ? "Saldo akhir " + tanggalSebelumnya.toLocaleDateString("id-ID",{month:"long",year:"numeric"}) : "Pencatatan dimulai " + formatTanggal(pengaturanKeuangan.opening_date) + ". Saldo awal berlaku sejak tanggal tersebut.";
  const masuk=data.filter(x=>x.transaction_type==="pemasukan").reduce((a,b)=>a+Number(b.amount),0);
  const keluar=data.filter(x=>x.transaction_type==="pengeluaran").reduce((a,b)=>a+Number(b.amount),0);
  $("#laporan-pemasukan").textContent=formatRupiah(masuk); $("#laporan-pengeluaran").textContent=formatRupiah(keluar);
  const [tahunPeriode, bulanPeriode] = mode==="bulanan" ? periode.split("-").map(Number) : [Number(periode),12];
  const hariAkhir = new Date(tahunPeriode,bulanPeriode,0).getDate();
  const tanggalAkhirPeriode = tahunPeriode+"-"+String(bulanPeriode).padStart(2,"0")+"-"+String(hariAkhir).padStart(2,"0");
  const saldoAkhirTersedia = tanggalAkhirPeriode >= pengaturanKeuangan.opening_date;
  const saldoAkhir = Number(pengaturanKeuangan.opening_balance || 0) +
    transaksi.filter(item => item.transaction_date >= pengaturanKeuangan.opening_date &&
      item.transaction_date <= tanggalAkhirPeriode)
       .reduce((total,item)=>total+(item.transaction_type==="pemasukan"?1:-1)*Number(item.amount),0) +
    dampakTransferSampai(tanggalAkhirPeriode);
  $("#laporan-saldo-akhir").textContent = saldoAkhirTersedia ? formatRupiah(saldoAkhir) : "Belum tersedia";
  $("#laporan-keterangan-saldo-akhir").textContent = saldoAkhirTersedia ? "Saldo setelah transaksi sampai akhir periode" : "Saldo awal belum berlaku pada periode ini";
  const topPengeluaran = Object.entries(data.filter(x=>x.transaction_type==="pengeluaran").reduce((acc,x)=>{acc[x.category]=(acc[x.category]||0)+Number(x.amount);return acc;},{})).sort((a,b)=>b[1]-a[1])[0];
  const persenSimpan = masuk>0 ? (masuk-keluar)/masuk*100 : null;
  let pembanding = null;
  if(mode==="bulanan"){
    const prevDate = new Date(Number(periode.slice(0,4)),Number(periode.slice(5,7))-2,1);
    const prevKey = prevDate.getFullYear()+"-"+String(prevDate.getMonth()+1).padStart(2,"0");
    const prevKeluar = transaksi.filter(x=>x.transaction_type==="pengeluaran"&&x.transaction_date.startsWith(prevKey)).reduce((a,b)=>a+Number(b.amount),0);
    if(prevKeluar>0) pembanding = ((keluar-prevKeluar)/prevKeluar)*100;
  }
  $("#analisis-laporan").innerHTML = '<div class="analisis-item"><small>Rasio sisa pemasukan</small><strong>'+(persenSimpan===null?"Belum ada pemasukan":persenSimpan.toFixed(1)+"%")+'</strong><span>'+(persenSimpan!==null&&persenSimpan<0?"Pengeluaran melebihi pemasukan":"Porsi pemasukan setelah pengeluaran")+'</span></div><div class="analisis-item"><small>Pengeluaran terbesar</small><strong>'+(topPengeluaran?aman(topPengeluaran[0]):"Belum ada")+'</strong><span>'+(topPengeluaran?formatRupiah(topPengeluaran[1]):"Belum ada transaksi keluar")+'</span></div><div class="analisis-item"><small>Perbandingan pengeluaran</small><strong>'+(pembanding===null?"Belum cukup data":(pembanding>0?"+":"")+pembanding.toFixed(1)+"%")+'</strong><span>'+(pembanding===null?"Perlu data bulan sebelumnya":pembanding>0?"Lebih tinggi dari bulan lalu":pembanding<0?"Lebih rendah dari bulan lalu":"Sama dengan bulan lalu")+'</span></div>';

  $("#laporan-saldo").textContent=formatRupiah(masuk-keluar); $("#laporan-jumlah").textContent=data.length+" transaksi";
  $("#pilih-periode-bulan").classList.toggle("tersembunyi",mode!=="bulanan");
  $("#pilih-periode-tahun").classList.toggle("tersembunyi",mode!=="tahunan");
  $("#ringkasan-tahunan").classList.toggle("tersembunyi",mode!=="tahunan");
  const label=mode==="bulanan"?new Date(periode+"-01T00:00:00").toLocaleDateString("id-ID",{month:"long",year:"numeric"}):"Tahun "+periode;
  $("#keterangan-periode-laporan").textContent="Periode: "+label;
  const grup={};
  data.forEach(item=>{const key=item.transaction_type+"|"+item.category;if(!grup[key])grup[key]={jenis:item.transaction_type,kategori:item.category,jumlah:0,total:0};grup[key].jumlah++;grup[key].total+=Number(item.amount);});
  const rincian=Object.values(grup).sort((a,b)=>a.jenis.localeCompare(b.jenis)||b.total-a.total);
  $("#rincian-kategori-laporan").innerHTML=rincian.length?`<table class="tabel"><thead><tr><th>JENIS</th><th>KATEGORI</th><th>JUMLAH TRANSAKSI</th><th>TOTAL</th></tr></thead><tbody>${rincian.map(x=>`<tr><td>${x.jenis==="pemasukan"?"Pemasukan":"Pengeluaran"}</td><td>${aman(x.kategori)}</td><td>${x.jumlah}</td><td class="nominal ${x.jenis==="pemasukan"?"masuk":"keluar"}">${formatRupiah(x.total)}</td></tr>`).join("")}</tbody></table>`:'<p class="kosong">Belum ada transaksi pada periode ini.</p>';
  const terlihat=filterRincianLaporan?data.filter(x=>x.transaction_type===filterRincianLaporan):data;
  $("#daftar-transaksi-laporan").innerHTML=buatTabel(terlihat,false);
  if(mode==="tahunan"){
    const perBulan=Array.from({length:12},(_,i)=>{const key=periode+"-"+String(i+1).padStart(2,"0"),list=data.filter(x=>x.transaction_date.startsWith(key));
      const m=list.filter(x=>x.transaction_type==="pemasukan").reduce((a,b)=>a+Number(b.amount),0),k=list.filter(x=>x.transaction_type==="pengeluaran").reduce((a,b)=>a+Number(b.amount),0);
      return {nama:new Date(Number(periode),i,1).toLocaleDateString("id-ID",{month:"long"}),m,k,s:m-k,n:list.length};});
    $("#ringkasan-tahunan").innerHTML=`<h3 class="judul-tabel-laporan">Ringkasan setiap bulan</h3><table class="tabel"><thead><tr><th>BULAN</th><th>PEMASUKAN</th><th>PENGELUARAN</th><th>SELISIH</th><th>TRANSAKSI</th></tr></thead><tbody>${perBulan.map(x=>`<tr><td>${x.nama}</td><td class="nominal masuk">${formatRupiah(x.m)}</td><td class="nominal keluar">${formatRupiah(x.k)}</td><td>${formatRupiah(x.s)}</td><td>${x.n}</td></tr>`).join("")}</tbody></table>`;
  }
}
async function muatCatatanBulanan(){
  const [year,month]=$("#bulan-catatan").value.split("-").map(Number);
  $("#status-catatan").textContent="Memuat catatan…";
  const hasil=await db.from("monthly_notes").select("*").eq("user_id",pengguna.id).eq("note_year",year).eq("note_month",month).maybeSingle();
  if(hasil.error){$("#status-catatan").textContent="Catatan gagal dimuat.";return beriPesan("Gagal memuat catatan: "+hasil.error.message,true);}
  catatanBulananId=hasil.data?.id||null;$("#isi-catatan-bulanan").value=hasil.data?.content||"";
  $("#status-catatan").textContent=hasil.data?"Terakhir disimpan: "+new Date(hasil.data.updated_at).toLocaleString("id-ID"):"Belum ada catatan untuk bulan ini.";
}
async function simpanCatatanBulanan(){
  if (!pengguna?.id) return beriPesan("Sesi masuk tidak ditemukan. Silakan masuk kembali.", true);
  const periode = $("#bulan-catatan").value;
  if (!/^\\d{4}-\\d{2}$/.test(periode)) return beriPesan("Pilih bulan catatan yang valid.", true);
  const [note_year,note_month]=periode.split("-").map(Number);
  const content=$("#isi-catatan-bulanan").value, tombol=$("#simpan-catatan");
  if (tombol.disabled) return;
  tombol.disabled=true;
  const teksAwal=tombol.textContent;
  tombol.textContent="Menyimpan…";
  try {
    const hasil=await db.from("monthly_notes")
      .upsert({user_id:pengguna.id,note_year,note_month,content,updated_at:new Date().toISOString()},{onConflict:"user_id,note_year,note_month"})
      .select().single();
    if(hasil.error) throw hasil.error;
    catatanBulananId=hasil.data.id;
    $("#status-catatan").textContent="Tersimpan pada "+new Date(hasil.data.updated_at).toLocaleString("id-ID");
    beriPesan("Catatan bulanan berhasil disimpan.");
  } catch(error) {
    beriPesan("Catatan gagal disimpan: "+(error.message || "Periksa koneksi lalu coba kembali."),true);
  } finally {
    tombol.disabled=false;
    tombol.textContent=teksAwal;
  }
}


function siapkanKategoriAnggaran() {
  const aktif = semuaKategori.filter(item => item.transaction_type === "pengeluaran" && item.is_active);
  const terpilih = $("#kategori-anggaran").value;
  $("#kategori-anggaran").innerHTML = aktif.map(item => '<option value="'+aman(item.name)+'">'+aman(item.name)+'</option>').join("");
  if (aktif.some(item => item.name === terpilih)) $("#kategori-anggaran").value = terpilih;
}
function hitungPengeluaranKategori(bulan, nama) {
  return transaksi.filter(item => item.transaction_type === "pengeluaran" &&
    item.category === nama && item.transaction_date.startsWith(bulan))
    .reduce((total,item) => total + Number(item.amount),0);
}
async function muatAnggaranBulanan() {
  const bulan = $("#bulan-anggaran").value;
  if (!bulan || !pengguna) return;
  const tombol = $("#form-anggaran").querySelector('button[type="submit"]');
  tombol.disabled = true;
  try {
    const hasil = await db.from("monthly_budgets").select("*").eq("user_id",pengguna.id).eq("budget_month",bulan+"-01").order("category");
    if (hasil.error) throw hasil.error;
    anggaranBulanan = hasil.data || [];
    gambarAnggaran();
  } catch(error) {
    beriPesan("Anggaran gagal dimuat: "+error.message,true);
    $("#daftar-anggaran").innerHTML = '<p class="kosong">Anggaran belum dapat dimuat.</p>';
  } finally { tombol.disabled = false; }
}
function gambarAnggaran() {
  const bulan = $("#bulan-anggaran").value;
  if (!anggaranBulanan.length) {
    $("#daftar-anggaran").innerHTML = '<p class="kosong">Belum ada anggaran untuk bulan ini. Tambahkan batas pengeluaran per kategori di atas.</p>';
    return;
  }
  $("#daftar-anggaran").innerHTML = anggaranBulanan.map(item => {
    const terpakai = hitungPengeluaranKategori(bulan,item.category);
    const persen = terpakai / Number(item.limit_amount) * 100;
    const sisa = Number(item.limit_amount) - terpakai;
    const status = persen >= 100 ? "Melebihi batas" : persen >= 80 ? "Mendekati batas" : "Masih aman";
    return '<article class="kartu-anggaran"><div class="anggaran-atas"><div><b>'+aman(item.category)+'</b><small>'+status+'</small></div><div class="anggaran-aksi"><button type="button" data-ubah-anggaran="'+item.id+'">Ubah</button><button type="button" data-hapus-anggaran="'+item.id+'">Hapus</button></div></div><div class="anggaran-nominal"><strong>'+formatRupiah(terpakai)+'</strong><span>dari '+formatRupiah(item.limit_amount)+'</span></div><div class="jalur-anggaran"><i class="'+(persen>=100?"melewati":persen>=80?"waspada":"aman")+'" style="width:'+Math.min(100,persen)+'%"></i></div><div class="anggaran-bawah"><span>'+persen.toFixed(1)+'% terpakai</span><b class="'+(sisa<0?"nominal keluar":"")+'">'+(sisa>=0?"Sisa ":"Melebihi ")+formatRupiah(Math.abs(sisa))+'</b></div></article>';
  }).join("");
}
function isiFormAnggaran(id) {
  const item = anggaranBulanan.find(x => String(x.id) === String(id));
  if (!item) {
    beriPesan("Data anggaran tidak ditemukan. Muat ulang halaman lalu coba lagi.", true);
    return;
  }
  const form = $("#form-anggaran");
  const kategori = $("#kategori-anggaran");
  const nominal = $("#nominal-anggaran");
  const tombol = form?.querySelector('button[type="submit"]');
  if (!form || !kategori || !nominal || !tombol) {
    beriPesan("Form ubah anggaran tidak ditemukan. Muat ulang halaman.", true);
    return;
  }
  if (![...kategori.options].some(option => option.value === item.category)) {
    beriPesan("Kategori anggaran tidak tersedia. Periksa kategori pengeluaran.", true);
    return;
  }
  kategori.value = item.category;
  nominal.value = formatNominalInput(item.limit_amount);
  form.dataset.editId = String(item.id);
  tombol.textContent = "Simpan perubahan";
  nominal.focus();
}
async function simpanAnggaran(event) {
  event.preventDefault();
  const bulan = $("#bulan-anggaran").value, category = $("#kategori-anggaran").value;
  const limit_amount = Number($("#nominal-anggaran").value.replace(/\\D/g, ""));
  if (!bulan || !category || !Number.isSafeInteger(limit_amount) || limit_amount <= 0) {
    return beriPesan("Lengkapi bulan, kategori, dan batas anggaran yang benar.", true);
  }
  if (!pengguna?.id) return beriPesan("Sesi login tidak ditemukan. Silakan login ulang.", true);

  const form = $("#form-anggaran"), tombol = form.querySelector('button[type="submit"]');
  const editId = form.dataset.editId || "";
  tombol.disabled = true;
  try {
    let idTersimpan = editId;
    const payload = {
      budget_month: bulan + "-01",
      category,
      limit_amount,
      updated_at: new Date().toISOString()
    };

    if (editId) {
      const hasil = await db.from("monthly_budgets")
        .update(payload)
        .eq("id", editId)
        .eq("user_id", pengguna.id)
        .select("id, budget_month, category, limit_amount")
        .maybeSingle();
      if (hasil.error) throw hasil.error;
      if (!hasil.data) throw new Error("Anggaran tidak ditemukan atau perubahan tidak diizinkan. Data belum diubah.");
      idTersimpan = hasil.data.id;
    } else {
      const existing = await db.from("monthly_budgets")
        .select("id")
        .eq("user_id", pengguna.id)
        .eq("budget_month", bulan + "-01")
        .eq("category", category)
        .maybeSingle();
      if (existing.error) throw existing.error;

      if (existing.data) {
        idTersimpan = existing.data.id;
        const hasil = await db.from("monthly_budgets")
          .update(payload)
          .eq("id", idTersimpan)
          .eq("user_id", pengguna.id)
          .select("id")
          .maybeSingle();
        if (hasil.error) throw hasil.error;
        if (!hasil.data) throw new Error("Anggaran yang sudah ada tidak dapat diperbarui.");
      } else {
        const hasil = await db.from("monthly_budgets")
          .insert({ ...payload, user_id: pengguna.id })
          .select("id")
          .single();
        if (hasil.error) throw hasil.error;
        idTersimpan = hasil.data.id;
      }
    }

    const verifikasi = await db.from("monthly_budgets")
      .select("id, budget_month, category, limit_amount")
      .eq("id", idTersimpan)
      .eq("user_id", pengguna.id)
      .single();
    if (verifikasi.error) throw verifikasi.error;
    const data = verifikasi.data;
    if (data.budget_month !== bulan + "-01" || data.category !== category || Number(data.limit_amount) !== limit_amount) {
      throw new Error("Data yang tersimpan tidak sama dengan perubahan. Form tetap dibuka agar bisa diperiksa.");
    }

    form.reset();
    delete form.dataset.editId;
    tombol.textContent = "＋ Simpan anggaran";
    $("#bulan-anggaran").value = bulan;
    siapkanKategoriAnggaran();
    await muatAnggaranBulanan();
    beriPesan(editId ? "Perubahan anggaran berhasil disimpan dan diverifikasi." : "Anggaran berhasil disimpan dan diverifikasi.");
  } catch(error) {
    beriPesan("Anggaran gagal disimpan: " + (error.message || "Periksa koneksi lalu coba lagi."), true);
  } finally {
    tombol.disabled = false;
  }
}
async function hapusAnggaran(id) {
  const item = anggaranBulanan.find(x => x.id === id);
  if (!item || !confirm('Hapus anggaran kategori "'+item.category+'" untuk bulan ini?')) return;
  const hasil = await db.from("monthly_budgets").delete().eq("id",id).eq("user_id",pengguna.id).select("id");
  if (hasil.error) return beriPesan("Anggaran gagal dihapus: "+hasil.error.message,true);
  if (!hasil.data?.length) return beriPesan("Anggaran tidak ditemukan atau tidak memiliki izin.",true);
  await muatAnggaranBulanan(); beriPesan("Anggaran berhasil dihapus.");
}

function bukaDialogTransfer(goalId = "") {
  if (!targetTabungan.length) return beriPesan("Buat target tabungan terlebih dahulu.", true);
  $("#target-transfer-tabungan").innerHTML = targetTabungan.map(item => `<option value="${item.id}">${aman(item.name)} — ${formatRupiah(item.current_amount)}</option>`).join("");
  $("#target-transfer-tabungan").value = targetTabungan.some(x => x.id === goalId) ? goalId : targetTabungan[0].id;
  $("#form-transfer-tabungan").reset();
  $("#target-transfer-tabungan").value = targetTabungan.some(x => x.id === goalId) ? goalId : targetTabungan[0].id;
  $("#jenis-transfer-tabungan").value = "setoran";
  $("#tanggal-transfer-tabungan").value = tanggalIni();
  $("#dialog-transfer-tabungan").showModal();
}
async function simpanTransferTabungan(event) {
  event.preventDefault();
  if (!pengguna?.id) return beriPesan("Sesi masuk tidak ditemukan. Silakan masuk kembali.", true);
  const tombol = $("#simpan-transfer-tabungan");
  if (tombol.disabled) return;
  const goalId = $("#target-transfer-tabungan").value, jenis = $("#jenis-transfer-tabungan").value;
  const nominal = Number($("#nominal-transfer-tabungan").value.replace(/\D/g, ""));
  const tanggal = $("#tanggal-transfer-tabungan").value, catatan = $("#catatan-transfer-tabungan").value.trim();
  if (!targetTabungan.some(x => x.id === goalId)) return beriPesan("Pilih target tabungan yang valid.", true);
  if (!Number.isSafeInteger(nominal) || nominal <= 0) return beriPesan("Nominal harus lebih besar dari Rp0.", true);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return beriPesan("Tanggal transfer tidak valid.", true);
  if (tanggal < pengaturanKeuangan.opening_date) return beriPesan("Tanggal transfer tidak boleh sebelum tanggal saldo awal (" + formatTanggal(pengaturanKeuangan.opening_date) + ").", true);
  if (tanggal > tanggalIni()) return beriPesan("Tanggal transfer tidak boleh di masa depan.", true);
  if (jenis === "penarikan" && nominal > Number(targetTabungan.find(x => x.id === goalId).current_amount)) return beriPesan("Penarikan melebihi saldo target ini.", true);
  tombol.disabled = true;
  const teks = tombol.textContent; tombol.textContent = "Menyimpan…";
  try {
    const payloadKunci = {goalId,jenis,nominal,tanggal,catatan};
    const request_key = ambilKunciPermintaan("transfer-tabungan", payloadKunci);
    const hasil = await db.rpc("catat_transfer_tabungan", {p_goal_id:goalId,p_transfer_type:jenis,p_amount:nominal,p_transfer_date:tanggal,p_description:catatan,p_request_key:request_key});
    if (hasil.error) throw hasil.error;
    $("#dialog-transfer-tabungan").close();
    if (await muatSemuaData()) {
      hapusKunciPermintaan("transfer-tabungan");
      beriPesan(jenis === "setoran" ? "Setoran tabungan berhasil dicatat." : "Penarikan tabungan berhasil dicatat.");
    } else pesanDataBelumTermuat("Transfer tabungan");
  } catch(error) { beriPesan("Transfer gagal dicatat: " + (error.message || "Terjadi kesalahan."), true); }
  finally { tombol.disabled = false; tombol.textContent = teks; }
}
function bukaDialogTarget(target = null) {
  $("#form-target").reset();
  $("#id-target").value = target?.id || "";
  $("#judul-dialog-target").textContent = target ? "Ubah target tabungan" : "Buat target tabungan";
  $("#nama-target").value = target?.name || "";
  $("#nominal-target").value = target?.target_amount || "";
  $("#terkumpul-target").value = target?.current_amount || 0;
  $("#terkumpul-target").readOnly = Boolean(target);
  $("#terkumpul-target").title = target ? "Saldo hanya berubah melalui catatan setor / tarik." : "Target baru dimulai dari Rp0.";
  $("#batas-target").value = target?.target_date || "";
  $("#dialog-target").showModal();
}
async function simpanTarget(event) {
  event.preventDefault();
  if (!pengguna?.id) return beriPesan("Sesi masuk tidak ditemukan. Silakan masuk kembali.", true);
  const form = $("#form-target");
  const tombol = form.querySelector('button[type="submit"]');
  if (tombol.disabled) return;
  const id = $("#id-target").value;
  const nama = $("#nama-target").value.trim();
  const nominal = Number($("#nominal-target").value);
  const targetLama = targetTabungan.find(item => item.id === id);
  const terkumpul = id ? Number(targetLama?.current_amount || 0) : 0;
  const targetDate = $("#batas-target").value;
  if (!nama) return beriPesan("Nama target tidak boleh kosong.", true);
  if (!Number.isFinite(nominal) || nominal <= 0 || !Number.isFinite(terkumpul) || terkumpul < 0 || terkumpul > nominal) {
    return beriPesan("Periksa nominal target dan jumlah terkumpul.", true);
  }
  if (targetDate && (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate) || Number.isNaN(Date.parse(targetDate + "T00:00:00")))) {
    return beriPesan("Tanggal target tidak valid.", true);
  }
  const data = { user_id: pengguna.id, name: nama, target_amount: nominal, target_date: targetDate || null };
  tombol.disabled = true;
  const teksTombol = tombol.textContent;
  tombol.textContent = "Menyimpan…";
  try {
    const hasil = id
      ? await db.from("savings_goals").update(data).eq("id", id).eq("user_id", pengguna.id).select("id").maybeSingle()
      : await db.from("savings_goals").insert(data).select("id").single();
    if (hasil.error) throw hasil.error;
    if (!hasil.data?.id) throw new Error("Target tidak ditemukan atau tidak memiliki izin untuk diubah.");
    $("#dialog-target").close();
    if (await muatSemuaData()) beriPesan(id ? "Target berhasil diperbarui." : "Target berhasil dibuat.");
    else pesanDataBelumTermuat("Target tabungan");
  } catch (error) {
    beriPesan("Target gagal disimpan: " + (error.message || "Terjadi kesalahan."), true);
  } finally {
    tombol.disabled = false;
    tombol.textContent = teksTombol;
  }
}
async function hapusTarget(id) {
  const target = targetTabungan.find((item) => item.id === id);
  if (!target) return beriPesan("Target tidak ditemukan. Muat ulang halaman lalu coba lagi.", true);
  if (!confirm("Hapus target " + target.name + "? Tindakan ini tidak dapat dibatalkan.")) return;
  const tombol = Array.from(document.querySelectorAll("[data-hapus-target]")).find((item) => item.dataset.hapusTarget === id);
  if (tombol) { tombol.disabled = true; tombol.textContent = "Menghapus…"; }
  try {
    const hasil = await db.from("savings_goals").delete().eq("id", id).eq("user_id", pengguna.id).select("id");
    if (hasil.error) {
      if (tombol) { tombol.disabled = false; tombol.textContent = "Hapus"; }
      if (hasil.error.code === "23503") return beriPesan("Target tidak bisa dihapus karena sudah memiliki riwayat setor / tarik. Riwayat keuangan tetap dipertahankan.", true);
      return beriPesan("Target gagal dihapus: " + hasil.error.message, true);
    }
    if (!hasil.data || hasil.data.length === 0) {
      if (tombol) { tombol.disabled = false; tombol.textContent = "Hapus"; }
      return beriPesan("Tidak ada target yang terhapus. Periksa izin database atau kepemilikan data.", true);
    }
    if (await muatSemuaData()) beriPesan("Target berhasil dihapus.");
    else pesanDataBelumTermuat("Penghapusan target");
  } catch (error) {
    if (tombol) { tombol.disabled = false; tombol.textContent = "Hapus"; }
    beriPesan("Terjadi kesalahan saat menghapus target: " + (error.message || error), true);
  }
}

$("#form-masuk").addEventListener("submit", async (event) => {
  event.preventDefault();
  const tombol = $("#tombol-masuk");
  const pesan = $("#pesan-masuk");
  tombol.disabled = true;
  tombol.textContent = "Memeriksa…";
  pesan.textContent = "";
  const email = $("#email").value.trim();
  const password = $("#kata-sandi").value;
  try {
    const hasil = await db.auth.signInWithPassword({ email, password });
    if (hasil.error) {
      pesan.textContent = "Email atau kata sandi tidak sesuai. Periksa kembali lalu coba lagi.";
      return;
    }
    if (hasil.data.user) tampilkanAplikasi(hasil.data.user);
  } catch (error) {
    pesan.textContent = "Login belum berhasil. Periksa koneksi internet lalu coba kembali.";
  } finally {
    tombol.disabled = false;
    tombol.textContent = "Masuk";
  }
});
async function prosesKeluar() {
  if (!confirm("Yakin ingin keluar dari akun MyFinance?")) return;
  try {
    const hasil = await db.auth.signOut();
    if (hasil.error) throw hasil.error;
    tampilkanMasuk();
  } catch (_) {
    beriPesan("Tidak dapat keluar karena koneksi atau sesi bermasalah. Coba kembali.", true);
  }
}
$("#tombol-keluar").addEventListener("click", prosesKeluar);
$("#tombol-keluar-mobile").addEventListener("click", prosesKeluar);
document.querySelectorAll(".nav-item").forEach((tombol) => tombol.addEventListener("click", () => bukaHalaman(tombol.dataset.halaman)));
document.querySelectorAll("[data-buka]").forEach((tombol) => tombol.addEventListener("click", () => bukaHalaman(tombol.dataset.buka)));
$("#tambah-cepat").addEventListener("click", () => bukaDialogTransaksi());
$("#tambah-transaksi").addEventListener("click", () => bukaDialogTransaksi());
$("#tambah-target").addEventListener("click", () => bukaDialogTarget());
$("#tambah-transfer-tabungan").addEventListener("click", () => bukaDialogTransfer());
pasangFormatNominal($("#nominal"));
pasangFormatNominal($("#nominal-transfer-tabungan"));
pasangFormatNominal($("#nominal-anggaran"));
$("#form-transfer-tabungan").addEventListener("submit", simpanTransferTabungan);
$("#form-transaksi").addEventListener("submit", simpanTransaksi);
$("#form-target").addEventListener("submit", simpanTarget);
$("#form-saldo-awal").addEventListener("submit", simpanSaldoAwal);
document.querySelectorAll('input[name="jenis"]').forEach((radio) => radio.addEventListener("change", () => tampilkanKategori(radio.value)));
$("#form-kategori").addEventListener("submit", tambahKategori);
$("#jenis-laporan").addEventListener("change", gambarLaporan);
$("#periode-bulan").addEventListener("change", gambarLaporan);
$("#periode-tahun").addEventListener("change", gambarLaporan);
$("#bulan-catatan").addEventListener("change", muatCatatanBulanan);
$("#bulan-anggaran").addEventListener("change", muatAnggaranBulanan);
$("#form-anggaran").addEventListener("submit", simpanAnggaran);
$("#simpan-catatan").addEventListener("click", simpanCatatanBulanan);
$("#reset-filter-laporan").addEventListener("click",()=>{filterRincianLaporan="";gambarLaporan();});
document.querySelectorAll("[data-filter-laporan]").forEach(button=>button.addEventListener("click",()=>{filterRincianLaporan=filterRincianLaporan===button.dataset.filterLaporan?"":button.dataset.filterLaporan;gambarLaporan();}));
["cari-transaksi", "filter-jenis", "filter-bulan", "filter-kategori", "filter-dari", "filter-sampai"].forEach((id) => $("#" + id).addEventListener("input", gambarDaftarTransaksi));
function siapkanFilterKategori() {
  const sebelumnya = $("#filter-kategori").value;
  const nama = [...new Set(transaksi.map(item => item.category))].sort((a,b)=>a.localeCompare(b,"id"));
  $("#filter-kategori").innerHTML = '<option value="">Semua kategori</option>' + nama.map(n => '<option value="'+aman(n)+'">'+aman(n)+'</option>').join("");
  $("#filter-kategori").value = nama.includes(sebelumnya) ? sebelumnya : "";
}
document.body.addEventListener("click", (event) => {
  const ubah = event.target.closest("[data-ubah]");
  const hapus = event.target.closest("[data-hapus]");
  const ubahTargetButton = event.target.closest("[data-ubah-target]");
  const hapusTargetButton = event.target.closest("[data-hapus-target]");
  const ubahKat = event.target.closest("[data-ubah-kategori]");
  const hapusKat = event.target.closest("[data-hapus-kategori]");
  const hapusBudget = event.target.closest("[data-hapus-anggaran]");
  const ubahBudget = event.target.closest("[data-ubah-anggaran]");
  if (ubah) bukaDialogTransaksi(transaksi.find((item) => item.id === ubah.dataset.ubah));
  if (hapus) hapusTransaksi(hapus.dataset.hapus);
  if (ubahTargetButton) bukaDialogTarget(targetTabungan.find((item) => item.id === ubahTargetButton.dataset.ubahTarget));
  if (hapusTargetButton) hapusTarget(hapusTargetButton.dataset.hapusTarget);
  if (ubahKat) ubahKategori(ubahKat.dataset.ubahKategori);
  if (hapusKat) hapusKategori(hapusKat.dataset.hapusKategori);
  if (hapusBudget) hapusAnggaran(hapusBudget.dataset.hapusAnggaran);

});
$("#daftar-anggaran").addEventListener("click", (event) => {
  const tombolUbah = event.target.closest("button[data-ubah-anggaran]");
  if (!tombolUbah) return;
  event.preventDefault();
  event.stopPropagation();
  isiFormAnggaran(tombolUbah.dataset.ubahAnggaran);
});

document.querySelectorAll("[data-tutup]").forEach((tombol) => tombol.addEventListener("click", () => $("#" + tombol.dataset.tutup).close()));

db.auth.getSession()
  .then(({ data, error }) => {
    if (error) throw error;
    if (data.session?.user && !pengguna) tampilkanAplikasi(data.session.user);
  })
  .catch(() => beriPesan("Sesi belum dapat diperiksa. Periksa koneksi lalu muat ulang halaman.", true));

db.auth.onAuthStateChange((kejadian, sesi) => {
  if (kejadian === "SIGNED_IN" && sesi?.user && !pengguna) tampilkanAplikasi(sesi.user);
  if (kejadian === "TOKEN_REFRESHED" && sesi?.user) pengguna = sesi.user;
  if (kejadian === "SIGNED_OUT") tampilkanMasuk();
});
