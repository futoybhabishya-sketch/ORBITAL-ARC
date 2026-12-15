# ORBITAL ARC — Space Mission Control & Earth Network View

ORBITAL ARC is an interactive space mission control and launch intelligence platform featuring a real-time 3D **Earth Network View**, an interactive azimuth trajectory ring, global launch manifest, live news dispatch wire, vehicle comparisons, telemetry console, and persistent mission watchlists.

## Implemented Features (Earth Network View & Platform)

- **Real Interactive 3D Earth (`Three.js`):**
  - Procedural Blue Marble-style ocean bathymetry, continents, specular ocean/land roughness separation, terrain bump relief, and rotating atmospheric cloud layer.
  - Real-time solar illumination vector (`satellite.js` `sunPos`) driving a dynamic day/night terminator shader (`onBeforeCompile`) with golden night-side city lights.
  - Custom Fresnel atmospheric blue limb glow (`ShaderMaterial`).
  - Multi-spectral deep-space starfield.
- **Live Satellite Data & SGP4 Propagation (`/api/satellites`):**
  - Backend Express proxy fetching GP/OMM orbital elements from public **CelesTrak** catalogs (`stations`, `science`, `weather`, `gps-ops`, `galileo`, `geo`) with a 15-minute server-side cache.
  - Real-time SGP4 propagation via `satellite.js` computing live geodetic latitude, longitude, altitude (`km`), and orbital velocity (`km/s`).
  - Explicit feed status indicator (`LIVE DATA`, `SIMULATION`, or `DATA UNAVAILABLE`) and last successful UTC sync timestamp.
- **Orbital Layers & Satellite Network:**
  - Multi-shell satellite visualization (`LEO`, `MEO`, `GEO`, plus real launch pad surface pins).
  - Orbital trajectory paths, glowing satellite nodes, and dynamic inter-satellite network connecting lines.
  - Interactive satellite & launch pad inspection panel showing verified catalog metadata (`name`, `operator/agency` when known, `orbit category`, real SGP4 `altitude`, and verified `status`).
- **Mission-Control Controls:**
  - Drag to rotate, scroll-wheel / pinch zoom, Zoom In/Out, Reset View, Auto Rotate toggle, Focus Earth, Satellite/Orbit/Network visibility toggles, Orbit layer filters, Live/Simulation switch, and Fullscreen mode.
- **Preserved ORBITAL ARC Capabilities:**
  - Rotating Hero Azimuth Trajectory Ring, Mission Control Dashboard, Ascent Telemetry Simulation Console, Launch Manifest filters, Mission Comparison, Exploration Timeline, News & Alerts, Command Palette (`Ctrl/Cmd + K`), Dark/Light page mode switcher, and Watchlist persistence.

## Setup & Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables (optional):**
   Copy `.env.example` to `.env` if deploying standalone:
   ```bash
   cp .env.example .env
   ```
   - `PORT`: Server port (defaults to `3000`).
   - `N2YO_API_KEY` *(optional)*: Server-side key if extending with N2YO endpoints. Primary orbital elements load automatically from public CelesTrak GP/OMM feeds with zero API keys required.
3. **Run development server:**
   ```bash
   npm run dev
   ```
4. **Typecheck & production build:**
   ```bash
   npm run lint
   npm run build
   npm start
   ```

## API Configuration Notes

- **CelesTrak GP/OMM Proxy (`/api/satellites`):** Runs on the Express backend (`server.ts`) so upstream requests are cached cleanly (15-minute TTL) and browser CORS limits do not block live satellite loading.
- **Launch Library 2 & Spaceflight News API v4:** Used directly by `src/services/spaceApi.ts` with 10-minute session caching and graceful offline backup data.

## Known Limitations

- **Illustrative Network Topology & Altitude Scaling:** Inter-satellite connecting lines represent visual constellation routing links rather than physical RF/optical crosslink telemetry. Physical orbital radii (`LEO`, `MEO`, `GEO`) are visually compressed relative to Earth's radius so all shells remain legible within one viewport, while the Telemetry Inspection Panel always displays exact unscaled SGP4 altitude in kilometers.
- **Operator Metadata Coverage:** CelesTrak GP/OMM elements include NORAD ID, COSPAR designator, and orbital parameters; operator/agency names are only displayed for verified cataloged spacecraft families and otherwise labeled `"Not disclosed in GP catalog"`.
- **Procedural Earth Imagery:** Planetary continents, clouds, and night lights are generated procedurally in-browser via HTML5 Canvas (`earthTextures.ts`) to guarantee zero broken external texture URLs.
