// ==UserScript==
// @name         GTAO Complete Career Exporter v6.2 (Direct URL + Computed Progress)
// @namespace    https://socialclub.rockstargames.com/
// @version      1.0
// @description  Auto-resuming direct-URL crawler for GTA Online Career Progress (Tiers 1-4 + Awards) with computed progress percentages and live sync to visualize.html.
// @match        https://www.rockstargames.com/*
// @match        https://socialclub.rockstargames.com/*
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

    const STORAGE_KEY = "gtao_career_v1_0_store";
    const BASE_GTAO_URL = "https://www.rockstargames.com/gta-online";
    const ROOT_URL = `${BASE_GTAO_URL}/career-progress`;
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
        if (!cleanData.careerProgress) return null;
        return {
            schemaVersion: "5.6-safe-redirect",
            exportedAt: new Date().toISOString(),
            ...cleanData
        };
    }

    // --- VISUALIZER BRIDGE MODE ---
    if (isVisualizer) {
        const pushCareerData = (rawStoreStr) => {
            try {
                const parsed = typeof rawStoreStr === "string" ? JSON.parse(rawStoreStr) : rawStoreStr;
                const payload = buildCleanPayload(parsed);
                if (payload) {
                    window.postMessage({ type: "GTA_SCRAPE_DATA", payload }, "*");
                }
            } catch { }
        };

        const announceBridge = () => {
            window.postMessage({ type: "GTA_BRIDGE_READY", source: "career" }, "*");
        };

        announceBridge();
        setTimeout(() => {
            announceBridge();
            pushCareerData(getStore());
        }, 350);

        window.addEventListener("message", (event) => {
            if (!event.data || typeof event.data !== "object") return;
            if (event.data.type === "GTA_PING_BRIDGE") {
                announceBridge();
                pushCareerData(getStore());
            }
            if (
                event.data.type === "GTA_TRIGGER_SCRAPE" &&
                (event.data.target === "career" || event.data.target === "both")
            ) {
                GM_openInTab(ROOT_URL + "?autoscrape=1", { active: true });
            }
        });

        GM_addValueChangeListener(STORAGE_KEY, (_name, _oldVal, newVal) => {
            pushCareerData(newVal);
        });
        return;
    }

    // --- CATEGORY BLOCKS & URL BUILDER (WITH OVERRIDES) ---
    const CATEGORY_BLOCKS = [
        {
            section: "contact-missions",
            items: [
                "Oscar Guzman Flies Again",
                "San Andreas Mercenaries",
                "A Safehouse in the Hills",
                { name: "The Cluckin’ Bell Farm Raid", slug: "cluckin-bell-farm-raid" },
                "Operation Paper Trail",
                { name: "A Superyacht Life", slug: "superyacht-life" },
                { name: "Gerald's Last Play", slug: "last-play" },
                { name: "Premium Deluxe Repo", slug: "premium-deluxe-repo" },
                { name: "Madrazo Dispatch Services", slug: "dispatch-services" },
                "Lowriders"
            ]
        },
        {
            section: "heists",
            items: [
                "The Kortz Center Heist",
                "Cayo Perico Heist",
                { name: "The Diamond Casino Heist", slug: "diamond-casino-heist" },
                { name: "The Doomsday Heist", slug: "doomsday-heist" },
                { name: "Heists", slug: "original-heists" }
            ]
        },
        {
            section: "recreation",
            items: [
                { name: "Diamond Casino and Resort", slug: "diamond-casino-resort" },
                "Los Santos Tuners"
            ]
        },
        {
            section: "businesses",
            items: [
                "Money Fronts",
                "Agents of Sabotage",
                { name: "The Chop Shop", slug: "chop-shop" },
                "The Contract",
                "After Hours",
                "Smuggler's Run",
                "Gunrunning",
                { name: "Further Adventures in Finance and Felony", slug: "finance-and-felony" },
                "Import/Export",
                "Bottom Dollar Bounties",
                { name: "Los Santos Drug Wars", slug: "drug-wars" },
                "Bikers"
            ]
        },
        {
            section: "series-modes",
            items: [
                "Arena War",
                "Racing",
                "Adversary Modes",
                "Survivals",
                "Deathmatches"
            ]
        },
        {
            section: "special-interests",
            items: [
                { name: "Vehicle Enthusiast", slug: "vehicles-enthusiast" },
                "Weapons Expert"
            ]
        }
    ];

    function slugify(name) {
        return name
            .toLowerCase()
            .replace(/[’']/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "");
    }

    const ALL_TARGETS = CATEGORY_BLOCKS.flatMap((block) =>
        block.items.map((item) => {
            const name = typeof item === "string" ? item : item.name;
            const slug = typeof item === "string" ? slugify(item) : item.slug;
            return {
                name,
                section: block.section,
                slug,
                url: `${BASE_GTAO_URL}/${block.section}/${slug}`
            };
        })
    );

    let isLoopRunning = false;

    function saveStore(patch) {
        const next = { ...getStore(), ...patch, updatedAt: new Date().toISOString() };
        GM_setValue(STORAGE_KEY, JSON.stringify(next));
        return next;
    }

    function realClick(el) {
        if (!el) return;
        el.scrollIntoView({ behavior: "instant", block: "center" });
        for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
            el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
        }
        if (typeof el.click === "function") el.click();
    }

    function parseCareerDetailLines(rawText) {
        const lines = rawText
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean);

        const cpIdx = lines.findIndex((l) => /^Career Progress$/i.test(l));
        const endIdx = lines.findIndex((l) => /^Share Your Feedback$/i.test(l));
        const slice = lines.slice(cpIdx >= 0 ? cpIdx : 0, endIdx >= 0 ? endIdx : lines.length);

        let section = null;
        let tierProgressPercent = null;
        const result = {
            tierProgressPercent: null,
            challenges: [],
            rewards: [],
            awardsSummary: null,
            awards: []
        };

        for (let i = 0; i < slice.length; i++) {
            const line = slice[i];

            const cpPctMatch = line.match(/^Current progress\s+([\d.]+)%/i);
            if (cpPctMatch && tierProgressPercent === null) {
                tierProgressPercent = Number(Number(cpPctMatch[1]).toFixed(2));
                result.tierProgressPercent = tierProgressPercent;
                continue;
            }

            if (/^Challenges$/i.test(line)) {
                section = "challenges";
                continue;
            }
            if (/^Rewards$/i.test(line)) {
                section = "rewards";
                continue;
            }
            if (/^Awards$/i.test(line)) {
                section = "awards";
                continue;
            }
            if (/^VIEW ALL$/i.test(line)) continue;

            if (section === "challenges") {
                if (/^Current progress\s+[\d.]+%/i.test(line)) continue;
                if (/out of \d+ challenges? completed$/i.test(line)) continue;

                if (
                    i + 3 < slice.length &&
                    /^\d+$/.test(slice[i + 1]) &&
                    /^\d+$/.test(slice[i + 2]) &&
                    /out of .* challenge/i.test(slice[i + 3])
                ) {
                    const current = Number(slice[i + 1]);
                    const target = Number(slice[i + 2]);
                    result.challenges.push({
                        title: line,
                        current,
                        target,
                        completed: current >= target
                    });
                    i += 3;
                }
            } else if (section === "rewards") {
                if (!/^(CLAIMED|LOCKED|UNLOCKED)$/i.test(line)) {
                    const status = /^(CLAIMED|LOCKED|UNLOCKED)$/i.test(slice[i + 1] || "")
                        ? slice[i + 1]
                        : null;
                    result.rewards.push({ name: line, status });
                    if (status) i += 1;
                }
            } else if (section === "awards") {
                if (/out of [\d,]+ awards completed$/i.test(line) && !result.awardsSummary) {
                    result.awardsSummary = line;
                    continue;
                }
                if (
                    i + 3 < slice.length &&
                    /^\d+$/.test(slice[i + 1]) &&
                    /^\d+$/.test(slice[i + 2]) &&
                    /out of .* award/i.test(slice[i + 3])
                ) {
                    const current = Number(slice[i + 1]);
                    const target = Number(slice[i + 2]);
                    const pctLine = slice[i + 4] || "";
                    const pctMatch = pctLine.match(/Current progress (\d+)%/i);
                    result.awards.push({
                        title: line,
                        current,
                        target,
                        percent: pctMatch ? Number(pctMatch[1]) : current >= target ? 100 : 0,
                        completed: current >= target
                    });
                    i += pctMatch ? 4 : 3;
                }
            }
        }

        return result;
    }

    function computeCategoryStats(tiersObj) {
        const tierKeys = ["tier1", "tier2", "tier3", "tier4"];
        let tierPctSum = 0;
        let completedTiers = 0;
        let totalChallenges = 0;
        let completedChallenges = 0;

        for (const key of tierKeys) {
            const t = tiersObj[key];
            if (!t) continue;

            const tTotal = t.challenges.length;
            const tCompleted = t.challenges.filter((c) => c.completed).length;
            totalChallenges += tTotal;
            completedChallenges += tCompleted;

            let tierPct = t.progressPercent;
            if (tierPct === null || tierPct === undefined) {
                tierPct = tTotal > 0 ? Number(((tCompleted / tTotal) * 100).toFixed(2)) : 0;
                t.progressPercent = tierPct;
            }

            tierPctSum += tierPct;
            if (tierPct >= 100 || (tTotal > 0 && tCompleted === tTotal)) {
                completedTiers += 1;
            }
        }

        const progressPercent = Number((tierPctSum / 4).toFixed(2));
        const completed = completedTiers === 4 || progressPercent >= 100;

        return {
            progressPercent,
            completedTiers,
            totalTiers: 4,
            completedChallenges,
            totalChallenges,
            completed
        };
    }

    function computeOverallStats(categories) {
        const valid = categories.filter((c) => c && c.found);
        if (valid.length === 0) {
            return {
                computedOverallPercent: 0,
                exactOverallPercent: 0,
                completedTiers: 0,
                totalTiers: 0,
                completedChallenges: 0,
                totalChallenges: 0
            };
        }

        let catPctSum = 0;
        let completedTiers = 0;
        let totalTiers = 0;
        let completedChallenges = 0;
        let totalChallenges = 0;

        for (const cat of valid) {
            const stats =
                typeof cat.progressPercent === "number"
                    ? cat
                    : computeCategoryStats(cat.tiers || {});
            catPctSum += stats.progressPercent || 0;
            completedTiers += stats.completedTiers || 0;
            totalTiers += stats.totalTiers || 4;
            completedChallenges += stats.completedChallenges || 0;
            totalChallenges += stats.totalChallenges || 0;
        }

        const exactOverallPercent = Number((catPctSum / valid.length).toFixed(2));
        const computedOverallPercent = Math.round(exactOverallPercent);

        return {
            computedOverallPercent,
            exactOverallPercent,
            completedTiers,
            totalTiers,
            completedChallenges,
            totalChallenges
        };
    }

    function isDetailViewReady() {
        const text = document.body.innerText || "";
        return /TIER\s*1/i.test(text) && /Challenges/i.test(text);
    }

    function isNotFoundPage() {
        const text = document.body.innerText || "";
        return /404|Page Not Found|We couldn’t find that page/i.test(text);
    }

    async function waitForPageRender(timeoutMs = 7000) {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
            if (isDetailViewReady()) return "ready";
            if (isNotFoundPage()) return "404";
            await sleep(250);
        }
        return isDetailViewReady() ? "ready" : "timeout";
    }

    async function runCrawlLoop(setStatus, updateCounters) {
        if (isLoopRunning) return;
        isLoopRunning = true;

        try {
            let store = getStore();
            let state = store.crawlState || {
                active: true,
                index: 0,
                categories: []
            };
            state.active = true;

            if (location.pathname.includes("/career-progress")) {
                const overallMatch = document.body.innerText.match(/(\d+)%\s*Complete/i);
                if (overallMatch) {
                    state.gridOverallPercent = Number(overallMatch[1]);
                }
            }

            saveStore({ crawlState: state });

            if (state.index >= ALL_TARGETS.length) {
                state.active = false;
                saveStore({ crawlState: state });
                updateCounters();
                setStatus(`Done! Synced ${state.categories.length} categories.`);
                return;
            }

            const target = ALL_TARGETS[state.index];
            const expectedPath = `/gta-online/${target.section}/${target.slug}`;
            const currentPath = location.pathname.replace(/\/+$/, "");

            if (currentPath !== expectedPath) {
                setStatus(`(${state.index + 1}/${ALL_TARGETS.length}) Navigating to ${target.name}...`);
                location.assign(target.url);
                return;
            }

            setStatus(`(${state.index + 1}/${ALL_TARGETS.length}) Scraping ${target.name}...`);
            const pageState = await waitForPageRender(7000);

            let record;
            if (pageState !== "ready") {
                record = {
                    name: target.name,
                    section: target.section,
                    url: target.url,
                    found: false,
                    reason: pageState
                };
            } else {
                await sleep(350);

                const tiers = {};
                for (const tierNum of [1, 2, 3, 4]) {
                    const tierTab = [...document.querySelectorAll("button, a, [role='tab'], [role='button']")].find(
                        (el) =>
                            !el.closest("#gtao-v5-ui") &&
                            new RegExp(`^TIER\\s*${tierNum}$`, "i").test((el.innerText || "").trim())
                    );
                    if (tierTab) {
                        realClick(tierTab);
                        await sleep(350);
                    }
                    tiers[`tier${tierNum}`] = parseCareerDetailLines(document.body.innerText);
                }

                const parsedDetail = parseCareerDetailLines(document.body.innerText);

                const tiersFormatted = {
                    tier1: {
                        progressPercent: tiers.tier1?.tierProgressPercent ?? null,
                        challenges: tiers.tier1?.challenges || [],
                        rewards: tiers.tier1?.rewards || []
                    },
                    tier2: {
                        progressPercent: tiers.tier2?.tierProgressPercent ?? null,
                        challenges: tiers.tier2?.challenges || [],
                        rewards: tiers.tier2?.rewards || []
                    },
                    tier3: {
                        progressPercent: tiers.tier3?.tierProgressPercent ?? null,
                        challenges: tiers.tier3?.challenges || [],
                        rewards: tiers.tier3?.rewards || []
                    },
                    tier4: {
                        progressPercent: tiers.tier4?.tierProgressPercent ?? null,
                        challenges: tiers.tier4?.challenges || [],
                        rewards: tiers.tier4?.rewards || []
                    }
                };

                const catStats = computeCategoryStats(tiersFormatted);

                record = {
                    name: target.name,
                    section: target.section,
                    url: target.url,
                    found: true,
                    completed: catStats.completed,
                    progressPercent: catStats.progressPercent,
                    completedTiers: catStats.completedTiers,
                    totalTiers: catStats.totalTiers,
                    completedChallenges: catStats.completedChallenges,
                    totalChallenges: catStats.totalChallenges,
                    tiers: tiersFormatted,
                    awardsSummary: parsedDetail.awardsSummary,
                    awards: parsedDetail.awards
                };
            }

            const latestState = getStore().crawlState;
            if (latestState && !latestState.active) {
                isLoopRunning = false;
                return;
            }

            state.categories.push(record);
            state.index += 1;

            const isFinished = state.index >= ALL_TARGETS.length;
            if (isFinished) state.active = false;

            const overallStats = computeOverallStats(state.categories);
            const overallPercent =
                state.gridOverallPercent ?? overallStats.computedOverallPercent;

            saveStore({
                crawlState: state,
                careerProgress: {
                    capturedAt: new Date().toISOString(),
                    overallPercent,
                    computedOverallPercent: overallStats.computedOverallPercent,
                    exactOverallPercent: overallStats.exactOverallPercent,
                    completedTiers: overallStats.completedTiers,
                    totalTiers: overallStats.totalTiers,
                    completedChallenges: overallStats.completedChallenges,
                    totalChallenges: overallStats.totalChallenges,
                    totalCategories: state.categories.length,
                    completedCount: state.categories.filter((c) => c.completed).length,
                    categories: state.categories
                }
            });
            updateCounters();

            if (!isFinished) {
                const nextTarget = ALL_TARGETS[state.index];
                setStatus(`(${state.index + 1}/${ALL_TARGETS.length}) Loading ${nextTarget.name}...`);
                await sleep(250);
                location.assign(nextTarget.url);
            } else {
                setStatus(
                    `Done! ${overallStats.computedOverallPercent}% overall across ${state.categories.length} categories.`
                );
            }
        } finally {
            isLoopRunning = false;
        }
    }

    function captureSocialClubView(setStatus, updateCounters) {
        const blocks = [];
        document
            .querySelectorAll('script.update-settings, script[type="application/json"]')
            .forEach((sc) => {
                try {
                    blocks.push(JSON.parse(sc.textContent.trim()));
                } catch { }
            });

        const current = getStore();
        const scViews = current.socialClubViews || {};
        scViews[location.pathname] = {
            path: location.pathname,
            capturedAt: new Date().toISOString(),
            jsonBlocks: blocks,
            bodyText: document.body.innerText
        };
        saveStore({ socialClubViews: scViews });
        updateCounters();
        setStatus(`Saved SC view: ${location.pathname}`);
    }

    function downloadStore() {
        const store = getStore();
        const { crawlState, ...cleanData } = store;
        const payload = {
            schemaVersion: "5.6-safe-redirect",
            exportedAt: new Date().toISOString(),
            ...cleanData
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `gtao-career-v6.2-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
    }

    function mountUI() {
        if (!document.body || document.getElementById("gtao-v5-ui")) return;
        const isSC = location.hostname.includes("socialclub");

        const box = document.createElement("div");
        box.id = "gtao-v5-ui";
        box.style.cssText =
            "position:fixed;bottom:16px;right:16px;z-index:999999;background:#141414;color:#fff;border:1px solid #555;border-radius:8px;padding:10px 12px;font:12px/1.4 sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.6);min-width:255px;";

        box.innerHTML = `
      <div style="font-weight:bold;margin-bottom:6px;color:#f5a623;">GTAO Exporter v6.2</div>
      <div id="gtao-v5-status" style="color:#ccc;margin-bottom:8px;">Initializing...</div>
      <button id="gtao-v5-action" style="width:100%;padding:6px;margin-bottom:6px;background:#2e7d32;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:bold;"></button>
      <button id="gtao-v5-reset" style="width:100%;padding:5px;margin-bottom:6px;background:#555;color:#fff;border:none;border-radius:4px;cursor:pointer;">Reset Crawl State</button>
      <button id="gtao-v5-dl" style="width:100%;padding:6px;background:#1565c0;color:#fff;border:none;border-radius:4px;cursor:pointer;">Download JSON</button>
    `;

        document.body.appendChild(box);
        const statusEl = document.getElementById("gtao-v5-status");
        const actionBtn = document.getElementById("gtao-v5-action");
        const setStatus = (m) => (statusEl.textContent = m);

        const updateCounters = () => {
            const s = getStore();
            const scCount = Object.keys(s.socialClubViews || {}).length;
            const cpCount = s.careerProgress?.categories?.length || 0;
            const pct = s.careerProgress?.overallPercent ?? 0;
            const active = !!s.crawlState?.active;
            setStatus(`SC: ${scCount} | CP: ${cpCount}/${ALL_TARGETS.length} (${pct}%)`);
            if (isSC) {
                actionBtn.textContent = "Capture Current SC Page";
                actionBtn.style.background = "#2e7d32";
            } else if (active) {
                actionBtn.textContent = "Stop Crawl";
                actionBtn.style.background = "#c62828";
            } else {
                actionBtn.textContent =
                    cpCount > 0 && cpCount < ALL_TARGETS.length
                        ? "Resume Crawl"
                        : `Crawl All ${ALL_TARGETS.length} CP Categories`;
                actionBtn.style.background = "#2e7d32";
            }
        };

        updateCounters();

        actionBtn.onclick = async () => {
            if (isSC) {
                captureSocialClubView(setStatus, updateCounters);
                return;
            }
            const s = getStore();
            if (s.crawlState?.active) {
                saveStore({ crawlState: { ...s.crawlState, active: false } });
                isLoopRunning = false;
                updateCounters();
                setStatus("Crawl paused.");
            } else {
                await runCrawlLoop(setStatus, updateCounters);
            }
        };

        document.getElementById("gtao-v5-reset").onclick = () => {
            isLoopRunning = false;
            saveStore({
                crawlState: { active: false, index: 0, categories: [] },
                careerProgress: null
            });
            updateCounters();
            setStatus("Crawl state reset.");
        };

        document.getElementById("gtao-v5-dl").onclick = downloadStore;

        const currentStore = getStore();
        const urlParams = new URLSearchParams(location.search);
        const autoStart = urlParams.get("autoscrape") === "1";

        if (!isSC && (currentStore.crawlState?.active || autoStart)) {
            if (autoStart) {
                history.replaceState(null, "", location.pathname);
                const overallMatch = document.body.innerText.match(/(\d+)%\s*Complete/i);
                saveStore({
                    crawlState: {
                        active: true,
                        index: 0,
                        categories: [],
                        gridOverallPercent: overallMatch ? Number(overallMatch[1]) : null
                    },
                    careerProgress: null
                });
            }
            setTimeout(() => runCrawlLoop(setStatus, updateCounters), 700);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => setTimeout(mountUI, 500));
    } else {
        setTimeout(mountUI, 500);
    }

    setInterval(() => {
        if (!document.getElementById("gtao-v5-ui")) {
            mountUI();
        }
    }, 2000);
})();
