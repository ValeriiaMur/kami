# Kami 紙

A slow practice with brush, ink and paper: a touch-first web app for exploring
Japanese papers by writing on them. Each paper takes ink differently.

<img width="1689" height="828" alt="Screenshot 2026-12-22 at 3 28 33 PM" src="https://github.com/user-attachments/assets/8dce1514-83f2-4947-9dc3-669eadb4ed90" />
https://valeriiamur.github.io/kami/

## Two ways in

- **Ritual:** grind the ink, write today's character once on today's paper,
  seal it, and keep it in the box.
- **Desk:** any paper, any brush size, for as long as you like.

Handmade sheets have feathered, untrimmed edges. Ink can be full black or
thinned to a pale grey that darkens where strokes cross. Your seal is yours to
design: one or two characters, square or round, white on red or red on white.

## Papers so far

- **Hanshi** (半紙): the half-sheet used for calligraphy practice
- **Kōzo** (楮): long-fibred paper mulberry; bleeds the most
- **Gampi** (雁皮): smooth and glossy; bleeds the least

Paper textures are generated in code and sounds are synthesised. Both are
stand-ins until real scans and recordings exist. Which paper bleeds more or
less follows published sources; how much is tuned by eye.

## Run it

```sh
npm install
npm run dev
```

Open the "Network" address on a tablet or phone on the same Wi-Fi. Everything
you write is stored on your own device.

## Build

```sh
npm run build
```
