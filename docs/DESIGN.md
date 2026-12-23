# Bahasa visual CaturLab

Arah baru: **tenang, presisi, dan terasa mahal** — pelajaran yang diambil dari
halaman produk Apple, bukan dengan meniru bentuknya. Yang ditiru adalah
disiplinnya: ruang kosong yang lega, satu aksen warna, tipografi rapat dengan
ketebalan sedang, bayangan berlapis yang hampir tak terlihat, dan gerak yang
selalu lebih lambat dari yang Anda duga.

Sumber kebenaran tetap `assets/app.css`. Berkas `docs/design-tokens.json`
dibangun dari CSS itu (`node tools/build-tokens.js`) dan bisa diimpor langsung
ke Figma lewat plugin **Tokens Studio for Figma** (Import → JSON), sehingga
variabel warna, radius, jarak, ukuran teks, dan bayangan di Figma persis sama
dengan yang dipakai situs. `tests/tokens.test.js` gagal kalau keduanya berbeda.

## Lima prinsip

1. **Satu aksen.** Hijau hanya untuk penanda aktif, tautan, dan fokus. Tombol
   utama berwarna tinta pekat, bukan hijau — mata tidak boleh bingung mana yang
   bisa diklik dan mana yang penting.
2. **Kanvas netral.** Latar `#f5f5f7` (bukan putih, bukan berwarna), kartu putih
   murni di atasnya. Semua warna lain hanya muncul sebagai isyarat kecil.
3. **Bayangan berlapis, bukan garis tebal.** Tiga tingkat elevasi; tidak ada
   `border` gelap yang mencolok. Pemisah memakai garis rambut 1px.
4. **Tipografi rapat.** Huruf sistem (SF Pro di Apple), tracking negatif pada
   ukuran besar, ketebalan 600–700 hanya untuk judul.
5. **Gerak pelan.** 160 ms untuk sentuhan, 260 ms untuk perubahan permukaan,
   easing `cubic-bezier(.32,.72,0,1)`. Semua mati saat `prefers-reduced-motion`.

## Warna

| Token | Terang | Gelap | Dipakai untuk |
| --- | --- | --- | --- |
| `--bg` | `#f5f5f7` | `#0b0b0d` | kanvas halaman |
| `--paper` | `#ffffff` | `#161618` | kartu, dialog, kepala bilah |
| `--soft` | `#f0f0f3` | `#1c1c1f` | bidang sekunder, isian, hover |
| `--text` | `#1d1d1f` | `#f5f5f7` | teks utama, tombol utama |
| `--sub` | `#66666b` | `#a1a1a6` | keterangan, label |
| `--line` / `--hairline` | `#d6d6db` / `#e5e5ea` | `#33333a` / `#26262b` | pemisah |
| `--green` | `#0a7d5f` | `#3ad9ab` | tautan, penanda aktif, fokus |
| `--accent` + `--accent-ink` | `#1d1d1f` + putih | `#f5f5f7` + hitam | tombol utama (tinta) |
| `--fill` + `--fill-ink` | `#0a7d5f` + putih | `#1f7f66` + putih | chip terisi |
| `--danger` | `#b42318` | `#ff8f85` | pesan galat |
| `--sq-ink` | `#1b2b26` | `#12211d` | angka/huruf koordinat papan |

Papan memakai tiga warna kotak tetap: terang `#eef1ee`, gelap `#7e9c92`,
sorot `#e6eaa4` / `#b8c266`. Kontras `--sq-ink` di atas ketiganya ≥ 4,5:1
(diuji). Semua pasangan teks/latar wajib lolos ambang di `tests/design.test.js`
(teks utama 7:1, teks sekunder 4,5:1, tombol 4,5:1).

## Tipografi

| Token | Nilai | Contoh pemakaian |
| --- | --- | --- |
| `--fs-xs` | 12.5px | label, kredit, catatan kaki |
| `--fs-sm` | 13.5px | tombol kecil, meta langkah |
| `--fs-base` | 15.5px | isi paragraf, kontrol |
| `--fs-md` | 17px | paragraf pengantar |
| `--fs-lg` | 22px | judul kartu |
| `--fs-xl` | 28px | judul bagian |

Judul hero memakai `clamp(38px, 5.6vw, 74px)` dengan `letter-spacing:-.048em`,
baris kedua diberi gradien hijau→teal yang dipotong ke bentuk teks, dengan
cadangan warna solid bila `background-clip:text` tidak ada. Huruf selalu
tumpukan sistem — tidak ada font pihak ketiga yang diunduh.

## Ruang, radius, elevasi

- Jarak: 4 · 8 · 12 · 16 · 24 · 32 · 48 (`--s1`…`--s7`). Isi kartu memakai
  `clamp(20px, 2.5vw, 34px)` supaya lega di desktop dan tidak boros di ponsel.
- Radius: 10 · 12 · 16 · 22 · 30 · pill. Kartu 30px, kontrol 12–16px, tombol
  bulat 50%.
- Elevasi: `--e1` (kontrol, 2 lapis tipis), `--e2` (kartu, 2 lapis), `--e3`
  (kartu hero & dialog, 2 lapis dengan blur 88px). Tidak ada bayangan berwarna.

## Resep komponen

| Komponen | Aturan |
| --- | --- |
| Kepala halaman | bilah kaca selebar layar, 56px, `blur(22px)` + saturasi, garis rambut bawah, tanpa bayangan. Menempel saat menggulir. |
| Merek | ubin hitam 31px (gradien tipis) dengan kuda putih, wordmark 18,5px/600, tracking −0.022em |
| Menu | butir 13,5px/500; aktif = bidang `--soft` + teks pekat; panel lipat di < 959px, butir ≥ 46px |
| Tombol utama | tinta penuh, tinggi 56px, radius 16px, naik 1px saat hover, mengecil 0,99 saat ditekan |
| Tombol sekunder | `--soft` + garis rambut; tautan = hijau dengan garis bawah saat hover |
| Kartu | `--paper`, garis rambut, radius 30px, `--e2`; kartu hero `--e3` |
| Bidang isian | `--soft` di dalam, fokus = garis hijau + cincin 4px tipis |
| Segmented control | wadah `--soft` radius 13px, butir terpilih putih + `--e1` (tab, kedalaman, sumber impor) |
| Papan | radius 14px, klip, bayangan jatuh; kotak memakai `--sq-ink`; langkah terakhir disorot |
| Daftar langkah | monospace 13px, baris terpilih bertinta penuh dengan teks kertas |
| Panel coach | catatan pendek (judul tebal + satu baris) di atas bidang `--soft`, PV monospace |
| Dialog | radius 30px, `--e3`, latar belakang `--backdrop` + `blur(8px)` |
| Kaki halaman | garis rambut atas, 12px, dua kelompok rata kiri-kanan |

## Gerak

- `--dur-fast` 160 ms untuk hover/press, `--dur` 260 ms untuk permukaan.
- Animasi masuk hanya di beranda (`rise` 0,72 s, berjenjang 0/50/100/140 ms) dan
  `fadeIn` 0,4 s saat berpindah bagian.
- Di bawah `prefers-reduced-motion:reduce`, semua transisi dan animasi dipaksa
  mati (`none!important`) — bukan dipercepat.
- **Gerak antarmuka** (lapisan paling akhir CSS + `src/16-gerak.js`): sorot
  radial 140 px mengikuti penunjuk (`--mx`/`--my`), riak 14 px→26× pada titik
  tekan (580 ms), percikan 6–18 butir 820 ms saat puzzle/latihan berhasil,
  halaman masuk berjenjang 55 ms/anak (maks. 8 anak, 520 ms), kilau teks judul
  7 dtk, dan maskot progres melayang 3,4 dtk. Sorot, riak, dan percikan hanya
  digambar oleh JS bila `prefers-reduced-motion` tidak aktif; jeda berjenjang
  ditulis inline (bukan `!important`) supaya tidak mengalahkan pemadam gerak.

## Cahaya, bahan, dan kedalaman

Lapisan paling akhir CSS (judulnya "EDISI ESTETIKA") mengurus kesan material,
bukan tata letak — grid, ukuran papan, dan tinggi kontrol tidak disentuh.

- **Aurora**: tiga radial-gradient hijau di `body:before` (pojok kiri atas,
  kanan atas, dan bawah) memberi halaman arah cahaya, bukan latar rata.
- **Butir halus**: `body:after` memakai noise SVG (`feTurbulence`) dengan
  `mix-blend-mode:multiply` di tema terang dan `screen` di tema gelap, opasitas
  ±0,4 × 0,14. Tujuannya membunuh "pita" gradien dan memberi tekstur kertas.
- **Bahan kaca**: `.panel` dan `dialog` memakai garis rambut bergradasi
  (dua lapis `background-image` dengan `background-clip:padding-box,border-box`)
  dan, bila peramban mendukung `backdrop-filter`, isi 74% putih + blur 16 px.
  Tanpa dukungan itu, isinya tetap `var(--paper)` pekat.
- **Kedalaman**: bingkai papan (`#board`), bilah evaluasi, dan chip angka
  memakai bayangan berlapis + sorot dalam 1 px di tepi atas; tombol kontrol
  menjadi cakram, kartu pemain menjadi kartu, dan ucapan Maou menjadi gelembung
  (`border-radius:15px 15px 15px 5px`).
- **Garis kemajuan gulir**: `#gulir` di kepala halaman diskalakan `scaleX(0..1)`
  oleh `src/16-gerak.js` (satu pembaruan per bingkai), dan kepala halaman
  mendapat bayangan begitu halaman bergulir.

## Gerak papan & bidak

Dipasang `src/17-papan.js` setelah papan digambar (`sesudah()`): bidak masuk
berurutan 45 ms per lajur dengan sapuan cahaya 820 ms, kilat petak asal/tujuan
900 ms, serpihan tangkapan 620 ms, goyang raja 640 ms + cincin berdenyut,
cincin promosi 720 ms, guncangan papan 900 ms saat skakmat. Cahaya papan
(`.board::after`, radial 190 px, `soft-light`) mengikuti penunjuk lewat dua
variabel CSS, satu pembaruan per bingkai. Gerak langkah memakai Web Animations:
kuda mendapat satu bingkai puncak sehingga melengkung, bidak lain mendarat
dengan pantulan 2%. Sidik langkah mencegah efek terulang saat papan digambar
ulang karena pemilihan bidak.

## Aksesibilitas yang dijaga otomatis

- Kontras: lihat tabel ambang di `tests/design.test.js` (termasuk koordinat papan).
- Cincin fokus `:focus-visible` 2px hijau + cincin 4px, terlihat di semua kontrol.
- Target sentuh: 44px pada `pointer:coarse`, minimal 40px untuk tombol kepala.
- `@supports not (backdrop-filter)` menyediakan latar padat bila kaca tak didukung.

## Alur Figma

1. `node tools/build-tokens.js` → `docs/design-tokens.json`.
2. Di Figma: plugin **Tokens Studio** → Import → pilih berkas itu. Dua tema
   ("Terang", "Gelap") sudah terdefinisi di dalamnya.
3. Gaya teks, radius, dan bayangan langsung tersedia sebagai variabel; komponen
   boleh dibuat bebas, tetapi nilainya harus memakai variabel tersebut.

Koneksi Figma di ruang kerja ini bersifat **baca** (file, komentar, style,
webhook) — tidak bisa membuat atau mengubah berkas desain. Karena itu token
diatas yang menjadi jembatannya: beri tautan berkas Figma bila ingin saya
memetakan style-nya menjadi CSS yang sama.
