const PAGE_SIZE = 20;
const REMOTE_FILE_PATH = "curation/mobile-queue.json";
const KEYS = {
  approved: "realui_mobile_approved_v1",
  skipped: "realui_mobile_skipped_v1",
  custom: "realui_mobile_custom_v1",
  cfg: "realui_mobile_gh_cfg_v1",
  dirty: "realui_mobile_dirty_v1",
  lastSync: "realui_mobile_last_sync_v1",
};

let baseCandidates = [];
let approvedMap = new Map(
  JSON.parse(localStorage.getItem(KEYS.approved) || "[]").map((item) => [item.slug, item])
);
let skippedSet = new Set(JSON.parse(localStorage.getItem(KEYS.skipped) || "[]"));
let customList = JSON.parse(localStorage.getItem(KEYS.custom) || "[]");
let ghCfg = JSON.parse(
  localStorage.getItem(KEYS.cfg) ||
    JSON.stringify({ repo: "Danish-Ahmed24/realui-dataset", branch: "main", token: "" })
);
let unsyncedCount = Number(localStorage.getItem(KEYS.dirty) || "0");
let activeCategory = "all";
let currentPage = 0;

function saveState(incrementDirty = false) {
  localStorage.setItem(KEYS.approved, JSON.stringify([...approvedMap.values()]));
  localStorage.setItem(KEYS.skipped, JSON.stringify([...skippedSet]));
  localStorage.setItem(KEYS.custom, JSON.stringify(customList));
  localStorage.setItem(KEYS.cfg, JSON.stringify(ghCfg));
  if (incrementDirty) unsyncedCount += 1;
  localStorage.setItem(KEYS.dirty, String(unsyncedCount));
  updateSyncPill();
}

function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2200);
}

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function updateSyncPill() {
  const btn = document.getElementById("quickSyncBtn");
  const label = document.getElementById("syncLabel");
  btn.classList.toggle("dirty", unsyncedCount > 0);
  label.textContent = unsyncedCount > 0 ? `Sync (${unsyncedCount})` : "Synced";
  document.getElementById("navApprovedCount").textContent = String(approvedMap.size);
  document.getElementById("approvedCountTitle").textContent = String(approvedMap.size);
  document.getElementById("skippedCount").textContent = String(skippedSet.size);
  const last = localStorage.getItem(KEYS.lastSync);
  if (last) {
    document.getElementById("lastSyncStatus").textContent = `Last synced: ${last}`;
  }
}

// Bottom nav switching
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`view-${btn.dataset.view}`).classList.add("active");
    if (btn.dataset.view === "approved") renderApproved();
  });
});

function getAllCandidates() {
  return [...customList, ...baseCandidates];
}

function renderCategoryChips() {
  const cats = ["all", ...Array.from(new Set(getAllCandidates().map((c) => c.category))).sort()];
  const box = document.getElementById("catChips");
  box.innerHTML = cats
    .map(
      (c) =>
        `<button type="button" class="chip ${c === activeCategory ? "active" : ""}" data-cat="${esc(c)}">${c === "all" ? "All" : esc(c)}</button>`
    )
    .join("");
}

document.getElementById("catChips").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  activeCategory = chip.dataset.cat;
  currentPage = 0;
  renderCategoryChips();
  renderBrowse();
});

function renderBrowse() {
  updateSyncPill();
  const q = document.getElementById("searchInput").value.trim().toLowerCase();
  const showSkipped = document.getElementById("showSkippedToggle").checked;

  const filtered = getAllCandidates().filter((c) => {
    if (approvedMap.has(c.slug)) return false;
    const isSkipped = skippedSet.has(c.slug);
    if (showSkipped ? !isSkipped : isSkipped) return false;
    if (activeCategory !== "all" && c.category !== activeCategory) return false;
    if (q && !`${c.title} ${c.url} ${c.category} ${c.niche}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (currentPage >= totalPages) currentPage = totalPages - 1;
  if (currentPage < 0) currentPage = 0;

  const slice = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  document.getElementById("browseMeta").textContent = `${filtered.length} sites remaining`;
  document.getElementById("pageLabel").textContent = `${currentPage + 1} / ${totalPages}`;
  document.getElementById("prevBtn").disabled = currentPage === 0;
  document.getElementById("nextBtn").disabled = currentPage >= totalPages - 1;

  const stack = document.getElementById("cardsStack");
  if (slice.length === 0) {
    stack.innerHTML = `<p class="sub">No sites in this view.</p>`;
    return;
  }

  stack.innerHTML = slice
    .map(
      (c) => `
      <article class="site-card">
        <div class="card-top">
          <div>
            <h3 class="card-title">${esc(c.title)}</h3>
            <div class="card-url">${esc(c.url)}</div>
          </div>
          <span class="cat-tag">${esc(c.category)}</span>
        </div>
        <div class="card-actions">
          <a class="act-btn" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">&#8599; Open</a>
          ${
            showSkipped
              ? `<button type="button" class="act-btn act-approve" data-restore="${esc(c.slug)}">&#8635; Restore</button>`
              : `<button type="button" class="act-btn act-approve" data-approve="${esc(c.slug)}">&#10003; Approve</button>
                 <button type="button" class="act-btn act-skip" data-skip="${esc(c.slug)}">&times; Skip</button>`
          }
        </div>
      </article>
    `
    )
    .join("");
}

document.getElementById("cardsStack").addEventListener("click", (e) => {
  const appBtn = e.target.closest("[data-approve]");
  if (appBtn) {
    const slug = appBtn.dataset.approve;
    const found = getAllCandidates().find((c) => c.slug === slug);
    if (found) {
      approvedMap.set(slug, {
        slug: found.slug,
        title: found.title,
        url: found.url,
        category: found.category,
        niche: found.niche || found.category,
        tags: found.tags || [found.category],
      });
      skippedSet.delete(slug);
      saveState(true);
      renderBrowse();
      toast(`Approved "${found.title}"`);
    }
    return;
  }

  const skipBtn = e.target.closest("[data-skip]");
  if (skipBtn) {
    const slug = skipBtn.dataset.skip;
    skippedSet.add(slug);
    saveState(true);
    renderBrowse();
    toast(`Skipped "${slug}"`);
    return;
  }

  const resBtn = e.target.closest("[data-restore]");
  if (resBtn) {
    const slug = resBtn.dataset.restore;
    skippedSet.delete(slug);
    saveState(true);
    renderBrowse();
    toast(`Restored "${slug}"`);
  }
});

document.getElementById("searchInput").addEventListener("input", () => { currentPage = 0; renderBrowse(); });
document.getElementById("showSkippedToggle").addEventListener("change", () => { currentPage = 0; renderBrowse(); });
document.getElementById("prevBtn").addEventListener("click", () => { currentPage--; renderBrowse(); window.scrollTo(0, 0); });
document.getElementById("nextBtn").addEventListener("click", () => { currentPage++; renderBrowse(); window.scrollTo(0, 0); });

// Approved view
function renderApproved() {
  updateSyncPill();
  const stack = document.getElementById("approvedStack");
  const items = [...approvedMap.values()].reverse();
  if (items.length === 0) {
    stack.innerHTML = `<p class="sub">No sites approved yet. Browse and tap Approve on sites you like.</p>`;
    return;
  }
  stack.innerHTML = items
    .map(
      (c) => `
      <article class="site-card">
        <div class="card-top">
          <div>
            <h3 class="card-title">${esc(c.title)}</h3>
            <div class="card-url">${esc(c.url)}</div>
          </div>
          <span class="cat-tag">${esc(c.category)}</span>
        </div>
        <div class="card-actions two-col">
          <a class="act-btn" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">&#8599; Open</a>
          <button type="button" class="act-btn act-skip" data-unapprove="${esc(c.slug)}">&times; Remove</button>
        </div>
      </article>
    `
    )
    .join("");
}

document.getElementById("approvedStack").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-unapprove]");
  if (!btn) return;
  const slug = btn.dataset.unapprove;
  approvedMap.delete(slug);
  saveState(true);
  renderApproved();
  renderBrowse();
  toast(`Removed "${slug}"`);
});

document.getElementById("copyApprovedBtn").addEventListener("click", async () => {
  await navigator.clipboard.writeText(JSON.stringify([...approvedMap.values()], null, 2));
  toast(`Copied ${approvedMap.size} approved sites!`);
});

// Add custom site
document.getElementById("addForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = document.getElementById("addTitle").value.trim();
  const url = document.getElementById("addUrl").value.trim();
  const category = document.getElementById("addCategory").value;
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!slug) return;
  const item = { slug, title, url, category, niche: "custom", tags: [category, "custom"] };
  if (!getAllCandidates().some((c) => c.slug === slug)) {
    customList.unshift(item);
  }
  approvedMap.set(slug, item);
  saveState(true);
  e.target.reset();
  renderBrowse();
  toast(`Added & approved "${title}"!`);
});

// --------------------------------------------------------------------------
// Direct GitHub Contents API Sync (talks straight from phone -> api.github.com)
// --------------------------------------------------------------------------
function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const bin = atob(b64.replace(/\s/g, ""));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function ghHeaders() {
  if (!ghCfg.token || !ghCfg.repo) {
    throw new Error("Open Sync tab and enter your GitHub token first.");
  }
  return {
    Authorization: `Bearer ${ghCfg.token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
  };
}

async function pullFromGithub() {
  const headers = await ghHeaders();
  const url = `https://api.github.com/repos/${ghCfg.repo}/contents/${REMOTE_FILE_PATH}?ref=${encodeURIComponent(ghCfg.branch || "main")}`;
  const res = await fetch(url, { headers });
  if (res.status === 404) {
    toast("No remote mobile queue yet — push your first picks!");
    return;
  }
  if (!res.ok) throw new Error(`GitHub pull failed (HTTP ${res.status})`);
  const data = await res.json();
  const parsed = JSON.parse(base64ToUtf8(data.content));
  for (const item of parsed.approved || []) approvedMap.set(item.slug, item);
  for (const s of parsed.skipped || []) skippedSet.add(s);
  unsyncedCount = 0;
  localStorage.setItem(KEYS.lastSync, new Date().toLocaleString());
  saveState(false);
  renderBrowse();
  renderApproved();
  toast(`Pulled ${approvedMap.size} approved sites from GitHub!`);
}

async function pushToGithub() {
  const headers = await ghHeaders();
  const apiUrl = `https://api.github.com/repos/${ghCfg.repo}/contents/${REMOTE_FILE_PATH}`;

  // Fetch existing file SHA if present
  let sha;
  const check = await fetch(`${apiUrl}?ref=${encodeURIComponent(ghCfg.branch || "main")}`, { headers });
  if (check.ok) {
    const existing = await check.json();
    sha = existing.sha;
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    approved: [...approvedMap.values()],
    skipped: [...skippedSet],
  };

  const putRes = await fetch(apiUrl, {
    method: "PUT",
    headers,
    body: JSON.stringify({
      message: `curation: sync ${approvedMap.size} approved sites from mobile`,
      content: utf8ToBase64(JSON.stringify(payload, null, 2)),
      branch: ghCfg.branch || "main",
      ...(sha ? { sha } : {}),
    }),
  });

  if (!putRes.ok) {
    const errText = await putRes.text();
    throw new Error(`GitHub push failed (${putRes.status}): ${errText.slice(0, 120)}`);
  }

  unsyncedCount = 0;
  localStorage.setItem(KEYS.lastSync, new Date().toLocaleString());
  saveState(false);
  toast(`Synced ${approvedMap.size} approved sites to GitHub!`);
}

document.getElementById("cfgRepo").value = ghCfg.repo || "Danish-Ahmed24/realui-dataset";
document.getElementById("cfgBranch").value = ghCfg.branch || "main";
document.getElementById("cfgToken").value = ghCfg.token || "";

document.getElementById("syncConfigForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  ghCfg = {
    repo: document.getElementById("cfgRepo").value.trim(),
    branch: document.getElementById("cfgBranch").value.trim() || "main",
    token: document.getElementById("cfgToken").value.trim(),
  };
  saveState(false);
  try {
    await pullFromGithub();
  } catch (err) {
    toast(err.message);
  }
});

async function handlePushClick() {
  if (!ghCfg.token) {
    document.querySelector('[data-view="setup"]').click();
    return toast("Paste your GitHub token in Sync tab once.");
  }
  try {
    await pushToGithub();
  } catch (err) {
    toast(err.message);
  }
}

document.getElementById("quickSyncBtn").addEventListener("click", handlePushClick);
document.getElementById("pushApprovedBtn").addEventListener("click", handlePushClick);
document.getElementById("pushGithubBtn").addEventListener("click", handlePushClick);
document.getElementById("pullGithubBtn").addEventListener("click", async () => {
  try {
    await pullFromGithub();
  } catch (err) {
    toast(err.message);
  }
});

// Boot
fetch("candidates.json")
  .then((r) => r.json())
  .then((data) => {
    baseCandidates = data;
    renderCategoryChips();
    renderBrowse();
  });
