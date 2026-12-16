# ORBITAL ARC — Space Mission Control & Earth Network View

ORBITAL ARC is an interactive space mission control and launch intelligence platform featuring a real-time 3D **Earth Network View**, an interactive azimuth trajectory ring, global launch manifest, live news dispatch wire, vehicle comparisons, telemetry console, and persistent mission watchlists.

## Implemented Features (Live Mission Control & Earth Network View)

- **LIVE MISSION CONTROL (`Real-time intelligence. Every mission. Every launch.`):**
  - Featured launch spotlight with live `T-DD:HH:MM:SS` countdown, UTC & local timestamps, payload & weather telemetry, launch site coordinate projection, and **Official Live Coverage (`WATCH LIVE`)** attribution without unauthorized stream embedding.
  - Automated approaching-window highlighting (`< 48h` or schedule-change advisories) and **10 strict mission statuses** (`UPCOMING`, `COUNTDOWN ACTIVE`, `SCHEDULED`, `DELAYED`, `POSTPONED`, `SCRUBBED`, `LAUNCHED`, `COMPLETED`, `FAILED`, `STATUS UNKNOWN`), never claiming liftoff simply because scheduled T-0 arrived.
  - Integrated intelligence modules: **Mission Event Timeline**, **Global Launch Calendar**, **Launch History**, and **API Monitoring Panel**.
- **Automated Background Scheduler & Persistence (`/api/live-control/state`, `/api/live-control/sync`):**
  - Server-side scheduled polling job (`10 min` cadence + `30 min` history refresh + HTTP `429` backoff) detecting schedule changes, delays/scrubs, new flights, and launch confirmations while preserving last-known-good intelligence in `data/launch-intelligence.json`.
  - Portable SQL reference scripts included in `/database/schema.sql` and `/database/seed.sql`.
- **Notification Centre & Space Audio System:**
  - Navbar bell drawer monitoring schedule shifts, holds/scrubs, countdown milestones (`T-1 Hour`, `T-10 Mins`), and optional browser `Notification` API alerts alongside Web Audio synthesized space interface cues.
- **Real Interactive 3D Earth (`Three.js`):**
  - Procedural Blue Marble-style ocean bathymetry, continents, specular roughness separation, terrain bump relief, cloud layer, day/night solar terminator, Fresnel atmospheric glow, and deep-space starfield.
  - Real-time SGP4 propagation (`satellite.js`) from live **CelesTrak** GP/OMM catalogs (`LEO`, `MEO`, `GEO`), active launch complex beacon highlighting, and toggleable illustrative ascent trajectory arcs from the selected launch pad.
- **Preserved ORBITAL ARC Capabilities:**
  - Rotating Hero Azimuth Trajectory Ring, Mission Control Dashboard, Ascent Telemetry Simulation Console, Launch Manifest filters, Mission Comparison, Exploration Timeline, News & Alerts, Command Palette (`Ctrl/Cmd + K`), Dark/Light page mode switcher, and Watchlist persistence.

## Setup & Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables (optional):**
   ```bash
   cp .env.example .env
   ```
   - `PORT`: Server port (defaults to `3000`).
   - `N2YO_API_KEY` *(optional)*: Server-side key if extending with N2YO endpoints. Primary orbital elements and launch intelligence load automatically from public CelesTrak and Launch Library 2 feeds with zero API keys required.
3. **Optional SQL Database Setup:**
   Initialize any PostgreSQL/SQL-compatible database using the provided portable schema and default alert seed:
   ```bash
   psql "$DATABASE_URL" -f database/schema.sql
   psql "$DATABASE_URL" -f database/seed.sql
   ```
4. **Run development server:**
   ```bash
   npm run dev
   ```
5. **Typecheck & production build:**
   ```bash
   npm run lint
   npm run build
   npm start
   ```

## Known Limitations

- **Illustrative Network Topology & Ascent Arcs:** Inter-satellite connecting lines and the 3D globe's `"Sim. Launch Arc"` curve represent illustrative orbital geometry rather than real-time rocket flight telemetry.
- **Official Livestream Policy:** Live webcast links are only enabled when an official provider URL is published in upstream Launch Library 2 metadata; unauthorized embeds are never rendered.
- **Operator Metadata Coverage:** CelesTrak GP/OMM elements only expose operator metadata for verified spacecraft families and label unmapped objects `"Not disclosed in GP catalog"`.
