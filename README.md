# SimVerse — Virtual Engineering Mechanics Lab

A zero-bundler, 100% procedural 3D interactive virtual classroom built with **Three.js**, **GSAP + ScrollTrigger**, and **Lenis** for showcasing interactive Engineering Mechanics simulations.

## Included Lab Stations
1. **Coefficient of Friction** — `https://frictions.vercel.app`
2. **Coefficient of Restitution** — `https://restitution-sim.vercel.app`
3. **Law of Polygon of Forces** (Pushkar · `Mechanics_project`) — `https://law-of-polygon-forces.vercel.app`
4. **Your Project Here** — Open contribution slot with built-in submission modal

## Interactive Features
- **Back-of-Classroom Entrance** + live chalk writing on the greenboard
- **Open Lab Index File** with clickable project links and an interactive **3D #2 Wooden Pencil** for live graphite scribbling
- **Classroom Mini-Interactions**: click the **Wall Clock** to switch Morning / Sunset lighting, click the **Corridor Light Switch** to toggle ceiling fluorescent tubes, and click any **Brass Desk Lamp** in Ultra mode
- **Hidden Ultra Realism Mode**: press `Shift + U` or triple-click `SimVerse®` for a full-restart high-fidelity render (4K shadows, 2× DPR, clearcoat varnished wood, contact AO, articulated brass desk lamps)

## Deploy to Vercel (Zero Build Step)
1. Push this folder to a GitHub repository.
2. Import the repository in [Vercel](https://vercel.com/new).
3. Leave **Framework Preset** as **Other** and **Build Command** empty (static ES modules).
4. Click **Deploy** — live in ~10 seconds.

## Local Preview
```bash
npx serve .
```
