# Sami Ali — portfolio

Personal site: a one-page slide layout with a three.js particle scene.

- `index.html`, `js/`, `fonts/`, `img/`, `icons/` are the built site. Serve the folder as is.
- Source is in `src/` (`main.js`, `scene.js`, `index.html`).

Rebuild after editing the source. The build also copies the finished site into
`public/`, which is the folder Vercel serves (it is not committed).

```
npm install
npm run build              # or: SITE=https://your-domain npm run build
```
