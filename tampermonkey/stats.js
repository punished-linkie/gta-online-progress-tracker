// ==UserScript==
// @name         GTAO Complete Stats Exporter (Visualizer Live Sync)
// @namespace    https://socialclub.rockstargames.com/
// @version      1.0
// @description  Scrapes GTA Online Awards from Social Club and syncs live to visualize.html.
// @match        https://socialclub.rockstargames.com/games/gtav/pcalt/career/*
// @match        http://localhost:*/*
// @match        http://127.0.0.1:*/*
// @match        file:///*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addValueChangeListener
// @grant        GM_openInTab
// ==/UserScript==

(function () {
    "use strict";

    const STORAGE_KEY = "gtao_stats_v1_0_store";
    const AWARDS_URL = "https://socialclub.rockstargames.com/games/gtav/pcalt/career/awards";
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    const isVisualizer = !location.hostname.includes("rockstargames.com");

    function getStore() {
        try {
            return JSON.parse(GM_getValue(STORAGE_KEY, "{}"));
        } catch {
            return {};
        }
    }

    function buildCleanPayload(storeObj) {
        const { crawlState, ...cleanData } = storeObj || getStore();
        if (!cleanData.awards) return null;
        return {
            schemaVersion: "1.0",
            exportedAt: new Date().toISOString(),
            ...cleanData
        };
    }

    // --- VISUALIZER BRIDGE MODE ---
    if (isVisualizer) {
        const pushAwardsData = (rawStoreStr) => {
            try {
                const parsed = typeof rawStoreStr === "string" ? JSON.parse(rawStoreStr) : rawStoreStr;
                const payload = buildCleanPayload(parsed);
                if (payload) {
                    window.postMessage({ type: "GTA_SCRAPE_DATA", payload }, "*");
                }
            } catch { }
        };

        const announceBridge = () => {
            window.postMessage({ type: "GTA_BRIDGE_READY", source: "awards" }, "*");
        };

        announceBridge();
        setTimeout(() => {
            announceBridge();
            pushAwardsData(getStore());
        }, 350);

        window.addEventListener("message", (event) => {
            if (!event.data || typeof event.data !== "object") return;
            if (event.data.type === "GTA_PING_BRIDGE") {
                announceBridge();
                pushAwardsData(getStore());
            }
            if (event.data.type === "GTA_TRIGGER_SCRAPE" && (event.data.target === "awards" || event.data.target === "both")) {
                GM_openInTab(AWARDS_URL + "?autoscrape=1", { active: true });
            }
        });

        GM_addValueChangeListener(STORAGE_KEY, (_name, _oldVal, newVal) => {
            pushAwardsData(newVal);
        });
        return;
    }

    // --- SOCIAL CLUB AWARDS SCRAPER MODE ---
    function saveStore(patch) {
        const next = { ...getStore(), ...patch, updatedAt: new Date().toISOString() };
        GM_setValue(STORAGE_KEY, JSON.stringify(next));
        return next;
    }

    async function scrapeAwards(setStatus) {
        if (!location.href.startsWith(AWARDS_URL)) {
            location.assign(AWARDS_URL + (location.search.includes("autoscrape=1") ? "?autoscrape=1" : ""));
            return;
        }

        // Wait up to 10s for the awards dropdown to render
        let dropdown = document.querySelector("select.awards-dropdown");
        const start = Date.now();
        while (!dropdown && Date.now() - start < 10000) {
            await sleep(250);
            dropdown = document.querySelector("select.awards-dropdown");
        }

        if (!dropdown) {
            setStatus("Error: awards dropdown not found.");
            return;
        }

        const fetchCategoryAwards = async (name) => {
            const cat_awards = [];
            const cat = document.getElementById(`awardsList_${name}`);
            if (!cat) return cat_awards;

            for (let index = 0; index < cat.children.length; index++) {
                const award = cat.children[index];
                cat_awards.push({
                    name: award.dataset.name,
                    award: award.dataset.award,
                    description: award.dataset.comment,
                    value: award.dataset.value,
                    target: award.dataset.target,
                    complete: award.dataset.complete
                });
            }
            return cat_awards;
        };

        const awards = {};
        let totalCount = 0;

        for (let index = 0; index < dropdown.children.length; index++) {
            const cat = dropdown.children[index].value;
            const cat_awards = await fetchCategoryAwards(cat);
            awards[cat] = cat_awards;
            totalCount += cat_awards.length;
            setStatus(`Scanned ${cat}: ${cat_awards.length} awards`);
            await sleep(10);
        }

        saveStore({ awards });
        setStatus(`Done! Synced ${totalCount} awards to Visualizer.`);
    }

    function downloadStore() {
        const payload = buildCleanPayload(getStore()) || {
            schemaVersion: "1.0",
            exportedAt: new Date().toISOString(),
            awards: {}
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `gtao-stats-v1.0-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
    }

    function mountUI() {
        if (document.getElementById("gtao-stats-ui")) return;

        const box = document.createElement("div");
        box.id = "gtao-stats-ui";
        box.style.cssText =
            "position:fixed;bottom:16px;right:16px;z-index:999999;background:#141414;color:#fff;border:1px solid #555;border-radius:8px;padding:10px 12px;font:12px/1.4 sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.6);min-width:245px;";

        box.innerHTML = `
      <div style="font-weight:bold;margin-bottom:6px;color:#f5a623;">GTAO Stats Exporter</div>
      <div id="gtao-stats-status" style="color:#ccc;margin-bottom:8px;">Idle</div>
      <button id="gtao-stats-action" style="width:100%;padding:6px;margin-bottom:6px;background:#2e7d32;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:bold;">Start scraping</button>
      <button id="gtao-stats-dl" style="width:100%;padding:6px;background:#1565c0;color:#fff;border:none;border-radius:4px;cursor:pointer;">Download JSON</button>
    `;

        document.body.appendChild(box);
        const statusEl = document.getElementById("gtao-stats-status");
        const actionBtn = document.getElementById("gtao-stats-action");
        const setStatus = (m) => (statusEl.textContent = m);

        actionBtn.onclick = async () => {
            await scrapeAwards(setStatus);
        };

        document.getElementById("gtao-stats-dl").onclick = downloadStore;

        if (new URLSearchParams(location.search).get("autoscrape") === "1") {
            setTimeout(() => scrapeAwards(setStatus), 800);
        }
    }

    window.addEventListener("load", () => setTimeout(mountUI, 1000));
})();
