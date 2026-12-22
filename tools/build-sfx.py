#!/usr/bin/env python3
"""Bangun ulang assets/sfx/*.wav dari rekaman asli (butuh numpy + soundfile).

Berkas mentah TIDAK disimpan di repo; ambil dulu dari dua repo sumber (lihat
assets/sfx/CREDITS.md untuk lisensi dan URL-nya), lalu jalankan:

    python3 tools/build-sfx.py --src /tmp/sfx

Nama berkas mentah yang diharapkan ada di --src:

    c_move.wav        paldegoldo/chessing   src/sfx/move.wav
    c_capture.wav     paldegoldo/chessing   src/sfx/capture.wav
    c_good.wav        paldegoldo/chessing   src/sfx/good.wav
    c_wrong.wav       paldegoldo/chessing   src/sfx/wrong.wav
    f_check.mp3       flawchess/flawchess   frontend/public/sound/Check.mp3
    f_partial.mp3     flawchess/flawchess   frontend/public/sound/PartialScore.mp3
    f_checkmate.mp3   flawchess/flawchess   frontend/public/sound/Checkmate.mp3
    f_winchime.mp3    flawchess/flawchess   frontend/public/sound/WinChime.mp3

Pengolahan yang sama diterapkan ke semua cuplikan: potong senyap, resample ke
22050 Hz mono, fade masuk 1,5 ms + fade keluar 12 ms (anti klik), lalu
normalisasi puncak per peran supaya langkah biasa tidak menenggelamkan aksi.
"""

import argparse
import pathlib

import numpy as np
import soundfile as sf

SR = 22050
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'sfx'

# nama keluaran -> (berkas sumber, batas detik, puncak)
PLAN = {
    'move.wav': ('c_move.wav', None, 0.42),
    'capture.wav': ('c_capture.wav', None, 0.80),
    'check.wav': ('f_check.mp3', None, 0.60),
    'promote.wav': ('f_winchime.mp3', 0.60, 0.72),
    'mate.wav': ('f_checkmate.mp3', 0.85, 0.85),
    'correct.wav': ('c_good.wav', 0.32, 0.62),
    'wrong.wav': ('c_wrong.wav', 0.42, 0.55),
}


def load(path):
    x, sr = sf.read(str(path), always_2d=True)
    x = x.mean(axis=1).astype(np.float64)
    if sr != SR:
        n = int(round(len(x) * SR / sr))
        x = np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x)
    return x


def trim(x, rel=0.02):
    idx = np.where(np.abs(x) > np.abs(x).max() * rel)[0]
    return x[max(0, idx[0] - int(SR * 0.003)): idx[-1] + int(SR * 0.004)]


def fade(x, fin=0.0015, fout=0.012):
    a, b = max(1, int(SR * fin)), max(1, int(SR * fout))
    w = np.ones(len(x))
    w[:a] = np.linspace(0, 1, a) ** 0.5
    w[-b:] = np.linspace(1, 0, b) ** 1.6
    return x * w


def write(name, x, peak):
    x = np.clip(fade(trim(x)), -0.999, 0.999)
    x = x * (peak / np.abs(x).max())
    sf.write(str(OUT / name), x.astype(np.float32), SR, subtype='PCM_16')
    print(f'{name:<13} {len(x) / SR * 1000:5.0f} ms  {len(x) * 2 / 1024:5.1f} KB')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', required=True, help='folder berisi berkas mentah')
    args = ap.parse_args()
    src = pathlib.Path(args.src)
    OUT.mkdir(parents=True, exist_ok=True)

    for name, (raw, cap, peak) in PLAN.items():
        x = load(src / raw)
        if cap:
            x = x[: int(SR * cap)]
        write(name, x, peak)

    # benteng: dua ketukan langkah dengan jeda 55 ms, ketukan kedua lebih pelan
    move = trim(load(src / 'c_move.wav'))
    gap = np.zeros(int(SR * 0.055))
    write('castle.wav', np.concatenate([move, gap, move * 0.78]), 0.72)


if __name__ == '__main__':
    main()
