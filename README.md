# Mini Mart Demo

First-person walkable mini supermarket built with [Three.js](https://threejs.org/) and [Vite](https://vite.dev/). Uses the [Kenney Mini Market](https://kenney.nl/) asset pack.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## Controls

**Desktop:** WASD to move, mouse to look (click to start), Space to jump, T for top-down debug view, Escape to unlock mouse.

**Mobile:** Tap to start, left joystick to move, drag right side to look.

## Project Structure

```
src/
  main.js        # Scene, renderer, lighting, render loop
  layout.js      # Store layout — model loading, placement, procedural ceiling/floor
  player.js      # First-person controller (desktop + mobile)
  collision.js   # AABB collision detection
public/
  assets/models/ # Kenney Mini Market GLB files + colormap texture
```

## Assets

All GLB models are from the [Kenney Mini Market](https://kenney.nl/) pack and share a single `colormap.png` texture. The floor and ceiling use procedural canvas textures.

## Key Features

- First-person WASD + mouse look (PointerLockControls)
- Mobile touch controls (virtual joystick + swipe look)
- AABB collision detection with wall sliding
- Jump + land on surfaces
- Procedural ceiling (drop ceiling tiles with LED panels)
- Procedural floor (checkered VCT vinyl tiles)
- Shadow mapping (directional light, PCF soft shadows)
- Raycaster model identification (crosshair labels on desktop)
- Top-down debug camera (T key)
- Vercel Analytics

## Building

```bash
npm run build   # outputs to dist/
```
