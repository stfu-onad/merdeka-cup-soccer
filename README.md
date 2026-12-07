[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/stfu-onad/merdeka-cup-soccer/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/stfu-onad/merdeka-cup-soccer/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

# Merdeka Cup

Sepak bola 5 lawan 5 di browser desktop, dimainkan offline dari file lokal:
Garuda Merah melawan Biru Samudra dalam satu pertandingan penuh 3 menit,
2 babak, di Stadion Utama yang penuh penonton.

## Cara main

```sh
node serve.ts
# buka http://localhost:8080
```

- **WASD / panah** — bergerak
- **Shift** — sprint (menguras stamina)
- **Spasi (tahan, lalu lepas)** — tembak; tahan penuh sampai ~900 px/s
- **X / klik** — oper ke rekan setim
- **Q / Tab** — ganti pemain yang dikendalikan
- **P** — jeda, **R** — ulang pertandingan

## Isi game

- Lapangan bergaris dengan tribun, penonton, 2 gawang + jaring, pemain
  bernomor, bola dengan bayangan, lift, dan trail
- Scoreboard + jam pertandingan, banner gol, paruh waktu, dan full time
- AI lawan: pressing, marking, support run, operan & tembakan, kiper yang
  dive menyelamatkan tembakan keras
- Stamina, tackle, operan yang tak bisa diblok, dan tembakan keras yang bisa
  diblok kiper/bek
- Suara sintetis WebAudio: peluit, tendangan, sorak penonton

## Struktur

- `game/index.html`, `game/style.css` — halaman dan bingkai
- `game/src/config.js` — semua angka: lapangan, tim, fisika, stamina
- `game/src/random.js` — RNG seeded (mulberry32) untuk replay yang sama
- `game/src/audio.js` — efek suara sintetis
- `game/src/physics.js` — gerak bola, dinding, garis gawang, dribble, tendangan
- `game/src/ai.js` — pressing, marking, support run, kiper + dive
- `game/src/match.js` — state machine, jam 180 detik, gol, tackle, operan
- `game/src/render.js` — semua gambar di canvas 1280x800
- `game/src/input.js` — keyboard + mouse
- `game/src/main.js` — loop frame, scaling canvas, mode `?shot=`
- `main.ts` — menyerahkan game + screenshot ke `/output/dossier.json`
- `serve.ts` — server statis lokal (port 8080)

## Screenshot

Empat adegan diambil dari preset `?shot=` dengan seed 5: title, tengah
pertandingan, momen gol, dan full time. Lihat `screenshots/` dan `shots.json`.

Dibangun untuk kompetisi [best-soccer-game-20261207-1600](https://make.fun/c/best-soccer-game-20261207-1600) di make.fun.
