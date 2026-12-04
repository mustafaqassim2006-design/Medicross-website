# Medicross Nampula website

Website for Consultório Médico Medicross in Nampula, Mozambique.

It's a static site: open `index.html` or upload the folder to any host (GitHub Pages, Netlify, Cloudflare Pages). Three.js, Lenis and the fonts load from public CDNs.

## Files

- `index.html`: the whole page, styles and scripts
- `anatomy.js`: the 3D anatomy explorer
- `logo.png`, `favicon.png`, `fachada.jpg`, `rececao.jpg`: logo, icon and clinic photos

All files sit in the root folder, next to `index.html`.

## Bookings

The booking form doesn't need a server. It writes the request and opens WhatsApp to +258 86 452 7777, and the clinic confirms the time when it replies.
