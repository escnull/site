# Sami Ali — Portfolio

My personal portfolio site: about me, skills and selected projects.

## Projects featured

- **[EVAC SIM](https://github.com/escnull/evac-simulator)**: a 3D crowd evacuation simulator in the browser ([live demo](https://evac-simulator.vercel.app/))
- **[Taylor-Made Events](https://github.com/escnull/TMsite)**: website for my photo booth and video rental business ([taylor-madeevents.com](https://www.taylor-madeevents.com/))

## Built with

- HTML, CSS and vanilla JavaScript, with no framework and no build step
- [Three.js](https://threejs.org/) for the animated 3D background, loaded on demand
- Google Fonts

## Structure

```
site/
├── index.html                      # Page content: hero, about, skills, projects
├── css/style.css                   # All styles
├── js/main.js                      # Custom cursor, navbar, scroll reveal, Three.js background
└── assets/evac-sim-screenshot.jpg  # Project screenshot
```

## Run locally

Open `index.html` in a browser, or serve the folder with any static server:

```bash
npx serve .
# or
python3 -m http.server 8000
```

## Contact

- GitHub: [escnull](https://github.com/escnull)
- LinkedIn: [samialican](https://www.linkedin.com/in/samialican/)
