# Petualangan Koin Tersembunyi

Game petualangan 3D (kamera dari atas) untuk browser PC dan HP.

## Cara menjalankan di VS Code
1. Ekstrak zip, lalu di VS Code pilih **File > Open Folder** dan pilih folder `game-koin`.
2. Pasang ekstensi **Live Server** (Ritwick Dey).
3. Klik kanan `index.html` > **Open with Live Server**.

Klik dua kali `index.html` juga bisa. Tidak perlu internet atau instalasi lain.

## Main di HP
1. HP dan komputer harus satu jaringan Wi-Fi.
2. Cari IP komputer: `ipconfig` (Windows) atau `ifconfig` (Mac/Linux), misalnya `192.168.1.5`.
3. Jalankan Live Server, lalu di HP buka `http://192.168.1.5:5500`.
   Jika tidak terbuka, izinkan VS Code di firewall.

Agar bisa diakses siapa saja, unggah seluruh folder ke Netlify, Vercel, atau GitHub Pages.

## Rintangan map
- Gurun: pasir hisap memperlambat
- Salju: danau es licin
- Gunung Api: lava melukai

## Mencoba semua map
Dengan Live Server, tambahkan `?semua` di akhir alamat (mis. `http://127.0.0.1:5500/index.html?semua`).
Level 1 sampai 6 langsung terbuka. Tanpa `?semua`, level dibuka satu per satu.

## Layar HP
Di HP, game dimainkan **landscape**. Android (Chrome) berputar dan terkunci otomatis saat menekan MAIN.
iPhone (Safari) tidak mengizinkan website memutar layar, jadi aktifkan rotasi layar lalu miringkan HP.

## Skill (F / tombol SKILL)
Arka: Perisai. Zeno: Kilat. Luna: Bola Sihir. Surya: Cahaya. Sakura: Tarian Pedang.

## Radar
Radar menunjukkan arah koin terdekat, lalu cooldown 5 menit (`RADAR_CD` di `js/game.js`, dalam detik).

## Tema notifikasi
Tekan ikon lonceng di lobi (atau **Tema notifikasi** di layar jeda). Ada 6 tema; tema ke-n terbuka di level n:
Panah Biru, Daun Rimba, Kristal Es, Api Ungu, Bara Merah, Mahkota Emas.
Gambar bingkainya ada di folder `img/`. Tampilannya diatur di `css/notif.css`.

## Kontrol
| Aksi | PC | HP | Gamepad |
|---|---|---|---|
| Bergerak | WASD / panah | geser di layar | stik kiri |
| Tebas / gali | Spasi, J, klik | tombol pedang | A |
| Skill | F / L | tombol SKILL | Y |
| Radar | E / Q | tombol kristal | X |
| Lari cepat | Shift / K | tombol >> | B |
| Jeda | Esc / P | tombol II | Start |

## Tempat koin bersembunyi
- Di balik pohon, batu, gedung, mobil, dan pilar
- Di dalam semak, peti, tong, tempat sampah, batu kecil, dan kerang (tebas)
- Terkubur di tanah (cari kilauan kecil, lalu tebas)

Setelah target tercapai, portal terbuka. Masuki untuk naik level.
Level 1 Hutan (10 koin), 2 Kota (13), 3 Dasar Laut (16), 4 Gurun (19), 5 Salju (22), 6 Gunung Api (25), lalu berulang dengan koin lebih banyak
(maksimal 40), map lebih luas, musuh lebih banyak. Mulai level 4 ada batas waktu.

## Mengubah game
- `js/game.js` : karakter (`CHARS`), jumlah koin (`need`), waktu, musuh
- `js/world.js` : bentuk keenam map
- `js/boss.js` : bos penjaga portal (setiap 3 level)
- `js/progress.js` : bintang, rekor, toko, tutorial
- `js/portal.js` : tampilan portal
- `js/assets.js` : potret karakter dan objek
- `js/hero.js` : sprite karakter 4 arah, animasi jalan, efek tebasan
- `css/style.css` : tampilan saat bermain
- `css/lobby.css` : tampilan lobi
- `css/hud.css` : notifikasi, analog, tombol aksi, dan layar jeda
