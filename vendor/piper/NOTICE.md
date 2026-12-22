# Piper TTS untuk peramban — berkas pihak ketiga

Berkas di folder ini adalah pustaka jadi (bukan tulisan proyek ini) yang
menjalankan model suara neural Piper di dalam peramban.

| Berkas | Isi |
| --- | --- |
| `piper-tts-web.js` | pembungkus TtsSession, unduh model, cache OPFS |
| `piper-o91UDS6e.js` | perekat piper_phonemize (espeak-ng → fonem) |
| `voices_static-D_OtJDHM.js` | daftar suara cadangan dari paket asli |

Sumber: `@realtimex/piper-tts-web@1.1.1` (fork dari `@mintplex-labs/piper-tts-web`,
yang berasal dari `@diffusion-studio/vits-web`), lisensi MIT — lihat `LICENSE`.

## Perubahan lokal (dua baris saja)

1. `HF_BASE` diarahkan ke repositori kanonik
   `https://huggingface.co/rhasspy/piper-voices/resolve/main`
   (paket asli memakai cermin `diffusionstudio/piper-voices` yang tidak punya
   suara Indonesia).
2. Satu entri baru di `PATH_MAP`:
   `"id_ID-news_tts-medium": "id/id_ID/news_tts/medium/id_ID-news_tts-medium.onnx"`.

Selain itu tidak ada yang diubah, jadi pembaruan hulu bisa ditimpa ulang dengan
menerapkan dua suntingan di atas.

## Yang diunduh saat dipakai (bukan disimpan di repo)

- Model suara `id_ID-news_tts-medium` (≈63 MB) dari `rhasspy/piper-voices` — MIT,
  oleh Michael Hansen / komunitas Piper. Disimpan di OPFS peramban setelah unduhan pertama.
- `onnxruntime-web@1.22.0` (CDN jsDelivr) — MIT, Microsoft.
- `@diffusionstudio/piper-wasm@1.0.0` (CDN jsDelivr, 18 MB, memuat data espeak-ng) — MIT.
