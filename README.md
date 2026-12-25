# MyFinance — Catatan Keuangan Pribadi

Aplikasi pencatatan keuangan pribadi berbasis HTML, CSS, JavaScript, dan Supabase. Antarmuka menggunakan Bahasa Indonesia dan mata uang Rupiah (IDR).

## Fitur

- Login pengguna melalui Supabase Auth.
- Ringkasan saldo, pemasukan, pengeluaran, dan grafik keuangan.
- Tambah, ubah, hapus, cari, dan filter transaksi.
- Kelola kategori pemasukan dan pengeluaran.
- Target tabungan dengan satu rekening tabungan bersama.
- Pencatatan setoran dan penarikan tabungan beserta riwayatnya.
- Anggaran bulanan per kategori.
- Laporan bulanan dan tahunan.
- Catatan bulanan.
- Perlindungan data pengguna melalui Row Level Security (RLS) di Supabase.

## Teknologi

- HTML, CSS, JavaScript.
- Supabase Auth dan PostgreSQL.
- GitHub Pages.

## Konfigurasi Supabase

Proyek Supabase: `finance-report`

URL API:
`https://wquhcectynbnswjstddr.supabase.co`

Aplikasi menggunakan publishable key di sisi peramban. Jangan pernah memasukkan service role key atau secret key ke dalam file frontend.

## Catatan keamanan dan data

- Data transaksi dan tabungan disimpan di Supabase.
- Kebijakan RLS harus tetap aktif pada tabel yang menyimpan data pengguna.
- Setoran dan penarikan tabungan di aplikasi hanya mencatat perpindahan dana yang sudah dilakukan secara nyata melalui rekening bank; aplikasi tidak mengirim transfer ke bank.
- Jangan menghapus tabel, kebijakan, fungsi database, atau data Supabase saat membersihkan file frontend.

## Pengembangan

File utama aplikasi:
- `index.html` — struktur halaman.
- `style.css` — tampilan dan responsivitas.
- `script.js` — logika aplikasi dan integrasi Supabase.

Pastikan perubahan diuji sebelum diterbitkan ke situs utama.
