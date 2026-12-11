# GravityLab 3D — Real-Time WebGL N-Body Orbital Simulator

**GravityLab 3D** is an interactive 3D astrophysical sandbox built with Three.js and WebGL. It simulates real-time N-Body gravitational interactions using Velocity Verlet integration, inelastic momentum-conserving collisions, HDR post-processing bloom, and an interactive Raycaster slingshot launcher.

**Live Demo:** [https://jmanuelric8-max.github.io/gravitylab-3d/](https://jmanuelric8-max.github.io/gravitylab-3d/)

## Engineering Highlights

- **Velocity Verlet Integrator (`js/physics.js`):** Conserves orbital energy and angular momentum across sub-stepped frames (`O(N^2)` pairwise gravity with softening to prevent singularities).
- **Momentum-Conserving Collisions:** Absorbs smaller bodies upon impact, updates linear velocity via `(m1*v1 + m2*v2) / (m1 + m2)`, scales volume proportionally (`r^3`), and spawns 3D particle shockwaves.
- **HDR Post-Processing Pipeline:** Uses `EffectComposer`, `RenderPass`, `UnrealBloomPass`, and `OutputPass` for real emissive star glow.
- **Interactive Slingshot Launcher:** Raycasts onto the orbital plane (`y = 0`) to spawn asteroids, planets, or dwarf stars with live 3D velocity vector arrows.
- **Follow Camera & Telemetry Inspector:** Click any orbiting body to lock the camera onto its frame of reference and inspect real-time speed, distance, mass, and radius.
- **Zero-Bundler ES Modules:** Powered by native browser `importmap` (`three@0.186.1`), ready for instant deployment on GitHub Pages.

## Project Structure

```text
gravitylab-3d/
├── index.html
├── README.md
├── css/
│   └── styles.css
└── js/
    ├── physics.js
    ├── presets.js
    └── app.js