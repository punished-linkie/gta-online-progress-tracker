# gta-online-progress-tracker

A client-side dashboard (`visualize.html`) paired with two Tampermonkey user scripts (`career.js` and `stats.js`) to export GTA Online Career Progress and Awards data from Rockstar web pages, sync it live to the visualizer, and enrich award thresholds and icons using GTA Wiki data.

## Files

- **`visualize.html`**: Standalone single-page dashboard supporting JSON file uploads, live `postMessage` sync from the user scripts, filtering by category/search/status, and GTA Wiki medal tier/icon enrichment.
- **`career.js`**: Tampermonkey script (*GTAO Complete Career Exporter*) that crawls GTA Online Career Progress categories across Tiers 1–4 (challenges, rewards, and awards), supports pause/resume/reset and JSON export, and bridges data to the visualizer.
- **`stats.js`**: Tampermonkey script (*GTAO Complete Stats Exporter*) that scrapes GTA Online Awards from Social Club (`career/awards`), supports JSON export, and syncs live to the visualizer.

## Setup & Usage

1. **Install the User Scripts**: Install `career.js` and `stats.js` into a user script manager such as Tampermonkey.
2. **Sign In**: Log into your Rockstar account in your browser before scraping.
3. **Open `visualize.html`**: Open the HTML file via a local web server (`localhost` / `127.0.0.1`) e.g. `python3 -m http.server 8080`.
4. **Sync or Load Data**:
  - **Live Sync**: Click **Sync From Account** (or **Scrape Career Progress** / **Scrape Awards**) to trigger scraping and stream results via `GM_setValue` / `window.postMessage`.
  - **Manual Scrape & JSON Import**: Use the floating on-page controls in the user scripts to run a scrape and **Download JSON**, then load the exported file(s) via **+ Load JSON File(s)** in `visualize.html`.

## Notes

- **Web vs. In-Game Discrepancies**: The Rockstar web pages being scraped are notoriously flaky and frequently fail to match what is actually shown in-game—including outdated/lowered award target thresholds (which `visualize.html` attempts to patch using GTA Wiki data), delayed stat syncing, and intermittent page load failures.
- Award medal tiers, unlock notes, and icons are fetched from the GTA Wiki API and cached in `localStorage` (`gta_wiki_awards_tiers_v3`), with a **Refresh Wiki Tiers** button in the UI.
- Both user scripts store state via `GM_setValue` (`gtao_career_v1_0_store` and `gtao_stats_v1_0_store`) and strip internal crawl state when building export payloads.
