# Finance Report

Aplikasi pencatatan keuangan pribadi dengan antarmuka Bahasa Indonesia dan mata uang Rupiah (IDR).

## Fitur saat ini

- Masuk dan pendaftaran akun melalui Supabase.
- Ringkasan saldo bersih bulanan, pemasukan, dan pengeluaran.
- Pencatatan, perubahan, dan penghapusan transaksi.
- Kategori pemasukan dan pengeluaran.
- Riwayat transaksi dengan pencarian dan penyaring.
- Grafik arus keuangan enam bulan terakhir.
- Target tabungan dan perkembangan jumlah terkumpul.
- Data setiap akun dilindungi oleh kebijakan Row Level Security (RLS).

## Teknologi

- HTML, CSS, dan JavaScript.
- Supabase Auth dan PostgreSQL.
- GitHub Pages untuk penerbitan situs.

## Pengaturan Supabase

Proyek: `finance-report`

Alamat API:
`https://wquhcectynbnswjstddr.supabase.co`

Aplikasi menggunakan kunci **publishable** di sisi peramban. Kunci rahasia / service role tidak boleh dimasukkan ke dalam kode situs.

Tabel yang digunakan:
- `public.transactions`
- `public.savings_goals`

Kedua tabel mengaktifkan RLS. Pengguna yang masuk hanya dapat membaca dan mengelola baris dengan `user_id` miliknya.

## Pengaturan alamat masuk

Sebelum pendaftaran akun dipakai, buka Supabase Dashboard → Authentication → URL Configuration. Atur:

- Site URL: `https://mralde.github.io/myfinance/`
- Redirect URLs: tambahkan `https://mralde.github.io/myfinance/**`

Jika alamat situs berubah, perbarui pengaturan ini.

## Penerbitan

Kode pengembangan berada di branch `finance-report-rebuild`. Perubahan belum menggantikan situs utama. Setelah pengujian selesai, branch ini dapat diterbitkan ke branch utama agar GitHub Pages menampilkan aplikasi baru.

## Catatan

Saldo bersih pada ringkasan dihitung dari total pemasukan dikurangi total pengeluaran pada bulan berjalan. Target tabungan dicatat terpisah dan tidak otomatis mengurangi saldo transaksi.
