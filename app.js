/* Zero-Day Alpha · Season 1 Cyber-Quant Scoreboard (Vanilla JS, zero dependencies) */
"use strict";

const COLORS = {
  sp500: "#94a3b8",
  moonshot: "#38bdf8",
  aggressive: "#f97316",
  steady: "#10b981",
  cautious: "#eab308",
  whale: "#ec4899",
  crystal: "#22d3ee",
  claude: "#a78bfa",
};

const BUCKET_META = {
  moonshot: { label: "Moonshot", icon: "🚀", pts: 2 },
  active_alpha: { label: "Active Alpha", icon: "🧠", pts: 3 },
  real_money: { label: "Real-Money", icon: "🏦", pts: 3 },
  prediction: { label: "Prediction", icon: "🔮", pts: 1 },
};

const $ = (id) => document.getElementById(id);
const fmtUsd = (v) => "$" + Number(v || 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
const fmtPct = (v) => (v >= 0 ? "+" : "") + (v * 100).toFixed(2) + "%";
const clsSign = (v) => (v > 0.0005 ? "up" : v < -0.0005 ? "down" : "flat");

const STATE = {
  ours: null,
  rivals: [],        // [{ name, data }]
  seasonId: null,
  basis: "after_tax",
  curves: {},        // bot_id -> [{ t, equity, after_tax }]
  hidden: new Set(),
  activeBucket: "active_alpha",
  lastCup: null,
};

async function fetchJson(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

function getSeason(data, id) {
  if (!data || !data.seasons) return null;
  const match = data.seasons.find((s) => s.id === id);
  if (match) return match;
  if (id === "rehearsal") {
    return data.seasons.find((s) => s.mode === "rehearsal" || s.id === "practice") || data.seasons[0];
  }
  return data.seasons.find((s) => s.mode === "official") || data.seasons[0];
}

function normBucket(c) {
  if (c.benchmark || c.id === "sp500") return "bench";
  const b = (c.bucket || "").toLowerCase().replace(/[\s-]+/g, "_");
  if (b in BUCKET_META) return b;
  return null;
}

function maxDrawdownForBot(c, startCash) {
  // Prefer v5 daily pre-tax closing equity array [[date, pretax, after_tax], ...]; fallback to spark
  const series = Array.isArray(c.daily) && c.daily.length
    ? c.daily.map((r) => Number(r[1]))
    : (c.spark || []).map(Number);
  if (!series.length) return 0;
  let peak = startCash || 100000;
  let mdd = 0;
  for (const v of series) {
    if (!Number.isFinite(v)) continue;
    if (v > peak) peak = v;
    if (peak > 0) {
      const dd = v / peak - 1;
      if (dd < mdd) mdd = dd;
    }
  }
  return mdd;
}

function realMoneyScore(ret, mdd) {
  if (ret <= 0) return ret;
  return ret / Math.max(0.05, Math.abs(mdd));
}

function computeCup(teams) {
  // teams: [{ name, ours, spyRet, bots: [{ id, name, team, bucket, after_tax, equity, return_pct, mdd }] }]
  const pts = Object.fromEntries(teams.map((t) => [t.name, 0]));
  const spyRet = teams[0]?.spyRet ?? 0;

  const awardMax = (items, points, metricFn) => {
    const valid = items.filter((x) => Number.isFinite(metricFn(x)));
    if (!valid.length) return { winner: "—", detail: "No eligible bots", rows: [] };
    valid.sort((a, b) => metricFn(b) - metricFn(a));
    const best = metricFn(valid[0]);
    const topTeams = [...new Set(valid.filter((x) => Math.abs(metricFn(x) - best) < 1e-9).map((x) => x.team))];
    const share = points / topTeams.length;
    topTeams.forEach((tn) => { pts[tn] = (pts[tn] || 0) + share; });
    return {
      winner: topTeams.join(" / "),
      bestBot: valid[0],
      rows: valid,
    };
  };

  const allBots = teams.flatMap((t) => t.bots);
  const res = {};

  // 1. Moonshot (2 pts)
  res.moonshot = awardMax(allBots.filter((b) => b.bucket === "moonshot"), 2, (b) => b.after_tax);

  // 2. Active Alpha (3 pts)
  res.active_alpha = awardMax(allBots.filter((b) => b.bucket === "active_alpha"), 3, (b) => b.after_tax);

  // 3. Real-Money (3 pts, must beat its own season SPY; display every Real-Money bot)
  const rmAll = allBots.filter((b) => b.bucket === "real_money").sort((a, b) => realMoneyScore(b.return_pct, b.mdd) - realMoneyScore(a.return_pct, a.mdd));
  const rmEligible = rmAll.filter((b) => b.return_pct > b.teamSpyRet);
  res.real_money = rmEligible.length
    ? { ...awardMax(rmEligible, 3, (b) => realMoneyScore(b.return_pct, b.mdd)), rows: rmAll }
    : { winner: "Unclaimed (0 pts)", bestBot: null, rows: rmAll };

  // 4. Prediction (1 pt if >=2 teams have a prediction bot)
  const predBots = allBots.filter((b) => b.bucket === "prediction");
  const predTeams = new Set(predBots.map((b) => b.team));
  res.prediction = predTeams.size >= 2
    ? awardMax(predBots, 1, (b) => b.after_tax)
    : { winner: "Pending (<2 teams)", bestBot: predBots[0] || null, rows: predBots };

  // 5. Bonuses (2 pts: +1 % beating SPY, +1 avg after-tax across real_money + active_alpha, min 3 bots)
  const teamStats = teams.map((t) => {
    const core = t.bots.filter((b) => b.bucket === "real_money" || b.bucket === "active_alpha");
    const qual = core.length >= 3;
    const beatPct = qual ? core.filter((b) => b.return_pct > t.spyRet).length / core.length : -1;
    const avgVal = qual ? core.reduce((s, b) => s + b.after_tax, 0) / core.length : -1;
    return { team: t.name, n: core.length, qual, beatPct, avgVal };
  });
  const qTeams = teamStats.filter((x) => x.qual);
  if (qTeams.length) {
    const maxBeat = Math.max(...qTeams.map((x) => x.beatPct));
    const beatWin = qTeams.filter((x) => Math.abs(x.beatPct - maxBeat) < 1e-9);
    beatWin.forEach((x) => { pts[x.team] += 1 / beatWin.length; });

    const maxAvg = Math.max(...qTeams.map((x) => x.avgVal));
    const avgWin = qTeams.filter((x) => Math.abs(x.avgVal - maxAvg) < 1e-9);
    avgWin.forEach((x) => { pts[x.team] += 1 / avgWin.length; });
  }
  res.bonuses = { teamStats, maxPts: predTeams.size >= 2 ? 11 : 10 };
  return { pts, res };
}

function renderStatus() {
  const tick = STATE.ours.tick || {};
  const gen = STATE.ours.generated ? new Date(STATE.ours.generated) : null;
  const mins = gen ? Math.max(0, Math.round((Date.now() - gen.getTime()) / 60000)) : null;
  const age = mins === null ? "" : mins < 60 ? `${mins}m ago` : `${Math.round(mins / 60)}h ago`;
  const src = (tick.quote_source || "live").toUpperCase();
  const sess = tick.session ? ` · ${tick.session}` : "";
  $("status-text").textContent = `${src}${sess} · Updated ${age}`;
  $("status-dot").className = "dot" + (mins !== null && mins > 420 ? " warn" : "");
}

function renderSeasonNav() {
  const nav = $("season-nav");
  const list = (STATE.ours.seasons || []).filter((s) => s.id === "rehearsal" || s.id === "season-1");
  nav.innerHTML = "";
  for (const s of list) {
    const btn = document.createElement("button");
    btn.textContent = s.id === "rehearsal" ? "Practice" : "Season 1";
    if (s.id === STATE.seasonId) btn.setAttribute("aria-current", "page");
    btn.onclick = async () => {
      STATE.seasonId = s.id;
      await loadCurvesForSeason(s.id);
      renderAll();
    };
    nav.appendChild(btn);
  }
}

function buildTeams() {
  const teams = [];
  const addTeam = (name, data, ours) => {
    const s = getSeason(data, STATE.seasonId);
    if (!s || !s.competitors) return;
    const start = s.starting_cash || 100000;
    const spy = s.competitors.find((c) => c.benchmark || c.id === "sp500");
    const spyRet = spy ? (spy.return_pct ?? (spy.after_tax / start - 1)) : 0;
    const bots = s.competitors
      .filter((c) => !c.benchmark && c.id !== "sp500")
      .map((c) => ({
        id: c.id,
        name: c.name,
        team: name,
        ours,
        bucket: normBucket(c),
        after_tax: Number(c.after_tax ?? start),
        equity: Number(c.equity ?? c.after_tax ?? start),
        return_pct: Number(c.return_pct ?? ((c.after_tax ?? start) / start - 1)),
        teamSpyRet: spyRet,
        spark: c.spark || [],
        daily: c.daily || [],
        mdd: maxDrawdownForBot(c, start),
      }));
    teams.push({ name, ours, spyRet, spyVal: spy ? spy.after_tax : start, bots });
  };
  addTeam("Zero-Day Alpha", STATE.ours, true);
  for (const rv of STATE.rivals) addTeam(rv.name, rv.data, false);
  return teams;
}

function renderBucketInspector(res) {
  const tabsEl = $("insp-tabs");
  const bodyEl = $("insp-body");
  const bonusEl = $("insp-bonus");
  if (!tabsEl || !bodyEl) return;

  const defs = [
    ["moonshot", "BKT.01", "Moonshot", "2 PTS", res.moonshot],
    ["active_alpha", "BKT.02", "Active Alpha", "3 PTS", res.active_alpha],
    ["real_money", "BKT.03", "Real-Money", "3 PTS", res.real_money],
    ["prediction", "BKT.04", "Prediction", "1 PT", res.prediction],
  ];

  tabsEl.innerHTML = defs.map(([key, code, title, pStr, r]) => `
    <button type="button" class="insp-tab" role="tab" data-bkt="${key}" aria-selected="${String(STATE.activeBucket === key)}">
      <span class="insp-tab-top"><span>${code} · ${title}</span><span class="insp-tab-pts">${pStr}</span></span>
      <span class="insp-tab-lead">${r.winner}</span>
    </button>`).join("");

  tabsEl.querySelectorAll(".insp-tab").forEach((btn) => {
    btn.onclick = () => {
      STATE.activeBucket = btn.dataset.bkt;
      renderBucketInspector(res);
      if (window.CyberAudio) window.CyberAudio.sfxSwitch();
    };
  });

  const active = defs.find(([k]) => k === STATE.activeBucket) || defs[0];
  const [key, code, title, pStr, r] = active;
  const maxAbs = Math.max(0.01, ...(r.rows || []).map((b) => Math.abs(b.return_pct || 0)));
  const rows = (r.rows || []).map((b) => {
    const belowSpy = key === "real_money" && b.return_pct <= (b.teamSpyRet ?? 0);
    const spyTag = belowSpy ? `<span class="spy-tag">behind SPY</span>` : "";
    const val = key === "real_money"
      ? `${fmtPct(b.return_pct)} · sc ${realMoneyScore(b.return_pct, b.mdd).toFixed(2)}`
      : fmtPct(b.return_pct);
    const barW = Math.max(5, Math.min(100, Math.round((Math.abs(b.return_pct || 0) / maxAbs) * 100)));
    const sgn = clsSign(b.return_pct);
    return `
      <div class="bcard-row-wrap ${belowSpy ? "dim" : ""}">
        <div class="bcard-row"><span class="bcard-bot"><strong>${b.name}</strong><span class="tbadge">${b.team}</span>${spyTag}</span><span class="bcard-val ${sgn}">${val}</span></div>
        <div class="bcard-track"><div class="bcard-track-fill ${sgn}" style="width:${barW}%"></div></div>
      </div>`;
  }).join("");

  bodyEl.innerHTML = `
    <div class="insp-banner">
      <div class="insp-winner">${r.winner}</div>
      <div class="insp-sub">${r.bestBot ? `${r.bestBot.name} · ${fmtUsd(r.bestBot.after_tax)}` : "Must beat S&P 500"}</div>
    </div>
    <div class="insp-rows">${rows || '<div class="bcard-row"><span>Waiting for trades</span><span>—</span></div>'}</div>`;

  if (bonusEl) {
    bonusEl.innerHTML = `<div class="insp-bonus-title">DEPTH &amp; CONSISTENCY BONUSES (2 PTS)</div>` +
      res.bonuses.teamStats.map((x) => `
        <div class="insp-bonus-row">
          <strong>${x.team}</strong>
          <span>${x.qual ? `${Math.round(x.beatPct * 100)}% beat SPY · ${fmtUsd(x.avgVal)} avg` : `Need ≥3 core (${x.n})`}</span>
        </div>`).join("");
  }
}

function renderCupAndBuckets(teams) {
  const { pts, res } = computeCup(teams);
  STATE.lastCup = res;
  const maxPts = res.bonuses.maxPts;
  const sortedTeams = [...teams].sort((a, b) => (pts[b.name] || 0) - (pts[a.name] || 0));

  const capEl = $("cup-cap");
  if (capEl) capEl.textContent = `${maxPts} PTS`;

  const strip = $("cup-strip");
  strip.innerHTML = sortedTeams.map((t, idx) => {
    const p = pts[t.name] || 0;
    const best = [...t.bots].sort((a, b) => b.after_tax - a.after_tax)[0];
    const core = t.bots.filter((b) => b.bucket === "real_money" || b.bucket === "active_alpha");
    const avg = core.length ? core.reduce((s, b) => s + b.after_tax, 0) / core.length : 100000;
    const pips = Array.from({ length: maxPts }, (_, i) => {
      const cls = p >= i + 1 ? "on" : p >= i + 0.5 ? "half" : "";
      return `<span class="pip ${cls}"></span>`;
    }).join("");
    return `
      <div class="team-tile ${t.ours ? "ours" : ""} ${idx === 0 && p > 0 ? "leader" : ""}">
        <div class="team-top">
          <span class="team-label">#${idx + 1} ${t.name}${t.ours ? " (YOU)" : ""}</span>
          <span class="team-pts-inline"><span class="count-num" data-kind="pts" data-val="${p}">${Number.isInteger(p) ? p : p.toFixed(1)}</span> <small>/ ${maxPts}</small></span>
        </div>
        <div class="pip-bar" style="grid-template-columns:repeat(${maxPts},1fr)">${pips}</div>
        <div class="team-meta">
          <span>Top: ${best ? `${best.name} (${fmtPct(best.return_pct)})` : "—"}</span>
          <span>Core: ${fmtUsd(avg)}</span>
        </div>
      </div>`;
  }).join("");

  const tb = $("tower-bonus");
  if (tb) {
    const bLeader = [...res.bonuses.teamStats].filter((x) => x.qual).sort((a, b) => b.beatPct - a.beatPct)[0];
    const aLeader = [...res.bonuses.teamStats].filter((x) => x.qual).sort((a, b) => b.avgVal - a.avgVal)[0];
    tb.innerHTML = `
      <div><strong>+1 PT % BEAT SPY:</strong> ${bLeader ? `${bLeader.team} (${Math.round(bLeader.beatPct * 100)}%)` : "—"}</div>
      <div><strong>+1 PT CORE AVG:</strong> ${aLeader ? `${aLeader.team} (${fmtUsd(aLeader.avgVal)})` : "—"}</div>`;
  }

  renderBucketInspector(res);
}

function drawSpark(vals, color) {
  if (!vals || vals.length < 2) return `<svg class="bot-spark" viewBox="0 0 120 30"></svg>`;
  const mn = Math.min(...vals), mx = Math.max(...vals);
  const span = mx - mn || 1;
  const pts = vals.map((v, i) => `${((i / (vals.length - 1)) * 120).toFixed(1)},${(27 - ((v - mn) / span) * 24).toFixed(1)}`).join(" ");
  return `<svg class="bot-spark" viewBox="0 0 120 30" preserveAspectRatio="none"><polyline class="spark-line" pathLength="100" fill="none" stroke="${color}" stroke-width="2" points="${pts}"/></svg>`;
}

function renderBotCards() {
  const s = getSeason(STATE.ours, STATE.seasonId);
  const grid = $("bot-grid");
  if (!s) return;
  const spy = s.competitors.find((c) => c.benchmark || c.id === "sp500");
  const spyRet = spy ? spy.return_pct : 0;
  const order = ["moonshot", "active_alpha", "real_money", "prediction", "bench"];
  const comps = [...s.competitors].sort((a, b) => {
    const ba = order.indexOf(normBucket(a) || "bench");
    const bb = order.indexOf(normBucket(b) || "bench");
    return ba !== bb ? ba - bb : b.after_tax - a.after_tax;
  });

  grid.innerHTML = comps.map((c, idx) => {
    const b = normBucket(c) || "bench";
    const bLabel = b === "bench" ? "Benchmark" : BUCKET_META[b].label;
    const col = COLORS[c.id] || "#38bdf8";
    const val = STATE.basis === "equity" ? c.equity : c.after_tax;
    const ret = (val / (s.starting_cash || 100000)) - 1;
    const diff = ret - spyRet;
    const mdd = maxDrawdownForBot(c, s.starting_cash || 100000);
    return `
      <div class="bot-card" data-bot="${c.id}">
        <div class="bot-top">
          <span class="bot-title"><span class="leg-dot ${b === "bench" ? "dash" : ""}" style="background:${col}"></span>${c.name}</span>
          <span class="btag ${b}">${bLabel}</span>
        </div>
        <div class="bot-val count-num" data-kind="usd" data-val="${val}">${fmtUsd(val)}</div>
        <div class="bot-ret ${clsSign(ret)}">${fmtPct(ret)} ${b === "bench" ? "" : `<span class="muted">(${diff >= 0 ? "+" : ""}${(diff * 100).toFixed(2)}% vs SPY)</span>`}</div>
        ${drawSpark(c.spark || [], col)}
        <div class="bot-stats">
          <span>Max DD: ${(mdd * 100).toFixed(1)}%</span>
          <span>${c.started ? "Live" : "Starts Jan 4"}</span>
        </div>
      </div>`;
  }).join("");

  grid.querySelectorAll(".bot-card").forEach((card) => {
    card.onclick = () => {
      const id = card.dataset.bot;
      const allIds = s.competitors.map((x) => x.id).filter((x) => x !== "sp500");
      const alreadySolo = STATE.hidden.size === allIds.length - 1 && !STATE.hidden.has(id);
      STATE.hidden.clear();
      if (!alreadySolo && id !== "sp500") {
        allIds.forEach((x) => { if (x !== id) STATE.hidden.add(x); });
      }
      grid.querySelectorAll(".bot-card").forEach((c) => c.classList.toggle("spot", !alreadySolo && c.dataset.bot === id));
      renderMainChart();
      if (window.CyberAudio) window.CyberAudio.sfxClick();
    };
  });
}

function drawMultiLineChart(container, seriesList, onHover) {
  const valid = seriesList.filter((s) => s.pts && s.pts.length >= 2);
  if (!valid.length) {
    container.innerHTML = `<div style="padding:80px 0;text-align:center;color:var(--muted);font-family:var(--mono);font-size:13px">Waiting for Season 1 opening bell (Jan 4, 9:30 AM ET)</div>`;
    return;
  }
  const W = 1000, H = 280, padL = 62, padR = 16, padT = 14, padB = 26;
  const allT = [...new Set(valid.flatMap((s) => s.pts.map((p) => p.t)))].sort();
  const allV = valid.flatMap((s) => s.pts.map((p) => p.v));
  let mn = Math.min(...allV, 100000), mx = Math.max(...allV, 100000);
  const pad = (mx - mn) * 0.08 || 1000;
  mn -= pad; mx += pad;

  const xOf = (t) => padL + (allT.indexOf(t) / Math.max(1, allT.length - 1)) * (W - padL - padR);
  const yOf = (v) => padT + (1 - (v - mn) / (mx - mn)) * (H - padT - padB);

  const ticks = 4;
  let gridSvg = "";
  for (let i = 0; i <= ticks; i++) {
    const v = mn + (i / ticks) * (mx - mn);
    const y = yOf(v);
    gridSvg += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#1b2842" stroke-dasharray="2 3"/>`;
    gridSvg += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#8b9ebc" font-size="11" font-family="var(--mono)">${fmtUsd(v)}</text>`;
  }
  const y100 = yOf(100000);
  gridSvg += `<line x1="${padL}" y1="${y100}" x2="${W - padR}" y2="${y100}" stroke="#334155" stroke-width="1.2"/>`;

  const xLabels = [0, Math.floor(allT.length / 2), allT.length - 1].filter((v, i, a) => a.indexOf(v) === i);
  for (const idx of xLabels) {
    const t = allT[idx];
    gridSvg += `<text x="${xOf(t)}" y="${H - 6}" text-anchor="middle" fill="#8b9ebc" font-size="11" font-family="var(--mono)">${t.slice(5, 10)}</text>`;
  }

  let paths = "";
  for (const s of valid) {
    const d = s.pts.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(p.t).toFixed(1)},${yOf(p.v).toFixed(1)}`).join(" ");
    const dash = s.dash ? 'class="chart-line-dash" stroke-dasharray="5 5"' : 'class="chart-line" pathLength="100"';
    paths += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.dash ? 2 : 2.5}" stroke-linejoin="round" ${dash}/>`;
  }

  container.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${gridSvg}${paths}<line id="xhair" x1="-10" y1="${padT}" x2="-10" y2="${H - padB}" stroke="#38bdf8" stroke-width="1" stroke-dasharray="3 3" opacity="0"/></svg>`;

  const svg = container.querySelector("svg");
  const xhair = svg.querySelector("#xhair");
  const tip = $("tip");
  svg.onmousemove = (e) => {
    const rect = svg.getBoundingClientRect();
    const rx = ((e.clientX - rect.left) / rect.width) * W;
    const frac = Math.max(0, Math.min(1, (rx - padL) / (W - padL - padR)));
    const t = allT[Math.round(frac * (allT.length - 1))];
    xhair.setAttribute("x1", xOf(t));
    xhair.setAttribute("x2", xOf(t));
    xhair.setAttribute("opacity", "0.8");
    const snap = valid.map((s) => {
      const pt = [...s.pts].reverse().find((p) => p.t <= t) || s.pts[0];
      return { name: s.name, color: s.color, v: pt.v };
    }).sort((a, b) => b.v - a.v);
    tip.hidden = false;
    tip.innerHTML = `<div class="tip-head">${t.replace("T", " ").slice(0, 16)}</div>` +
      snap.map((x) => `<div class="tip-row"><span style="color:${x.color}">${x.name}</span><span>${fmtUsd(x.v)}</span></div>`).join("");
    tip.style.left = Math.min(window.innerWidth - 220, e.clientX + 14) + "px";
    tip.style.top = Math.max(12, e.clientY - 24) + "px";
    if (onHover) onHover(t, snap);
  };
  svg.onmouseleave = () => {
    xhair.setAttribute("opacity", "0");
    tip.hidden = true;
  };
}

function seriesForBot(c) {
  const raw = STATE.curves[c.id] || [];
  if (raw.length >= 2) {
    return raw.map((p) => {
      if (Array.isArray(p)) {
        const val = STATE.basis === "equity" ? p[1] : (p[2] ?? p[1]);
        return { t: String(p[0]), v: Number(val) };
      }
      return { t: String(p.t), v: Number(STATE.basis === "equity" ? p.equity : (p.after_tax ?? p.equity)) };
    }).filter((p) => p.t && Number.isFinite(p.v));
  }
  const sp = c.spark || [];
  return sp.map((v, i) => ({ t: `Day ${String(i + 1).padStart(2, "0")}`, v: Number(v) })).filter((p) => Number.isFinite(p.v));
}

function renderMainChart() {
  const s = getSeason(STATE.ours, STATE.seasonId);
  if (!s) return;
  const leg = $("main-legend");
  leg.innerHTML = "";
  const series = [];
  for (const c of s.competitors) {
    const col = COLORS[c.id] || "#38bdf8";
    const isBench = c.benchmark || c.id === "sp500";
    const btn = document.createElement("button");
    btn.className = "leg-btn" + (STATE.hidden.has(c.id) ? " dim" : "");
    btn.innerHTML = `<span class="leg-dot ${isBench ? "dash" : ""}" style="background:${col}"></span>${c.name}`;
    btn.onclick = () => {
      if (STATE.hidden.has(c.id)) STATE.hidden.delete(c.id);
      else STATE.hidden.add(c.id);
      renderMainChart();
    };
    leg.appendChild(btn);
    if (!STATE.hidden.has(c.id)) {
      series.push({ id: c.id, name: c.name, color: col, dash: isBench, pts: seriesForBot(c) });
    }
  }
  drawMultiLineChart($("main-chart"), series, (t, snap) => {
    const top = snap[0];
    $("main-readout").textContent = `${t.replace("T", " ").slice(0, 16)} · Leader: ${top.name} at ${fmtUsd(top.v)}`;
  });
}

function renderRivalsTable(teams) {
  const spyRet = teams[0]?.spyRet ?? 0;
  const spyVal = teams[0]?.spyVal ?? 100000;
  const rows = teams.flatMap((t) => t.bots).filter((b) => b.bucket).concat([{
    name: "S&P 500 (Benchmark)", team: "Index", bucket: "bench",
    after_tax: spyVal, return_pct: spyRet, ours: false, isBench: true,
  }]).sort((a, b) => b.after_tax - a.after_tax);

  $("rivals-tbody").innerHTML = rows.map((r, i) => {
    const b = r.bucket || "bench";
    const bLabel = b === "bench" ? "Benchmark" : (BUCKET_META[b]?.label || "Untagged");
    const diff = r.return_pct - spyRet;
    return `
      <tr class="${r.ours ? "mine" : ""} ${r.isBench ? "bench-row" : ""}">
        <td>${i + 1}</td>
        <td>${r.name}</td>
        <td>${r.team}</td>
        <td><span class="btag ${b}">${bLabel}</span></td>
        <td>${fmtUsd(r.after_tax)}</td>
        <td class="${clsSign(r.return_pct)}">${fmtPct(r.return_pct)}</td>
        <td class="${r.isBench ? "flat" : clsSign(diff)}">${r.isBench ? "—" : fmtPct(diff)}</td>
      </tr>`;
  }).join("");
}

function renderAll() {
  const s = getSeason(STATE.ours, STATE.seasonId);
  $("page-title").textContent = s && s.id === "rehearsal"
    ? "Autonomous Quant Arena · Pre-Season Practice"
    : "Autonomous Quant Arena · Season 1 Championship";
  $("page-sub").textContent = s && s.id === "rehearsal"
    ? "Live rehearsal on real Alpaca quotes · All bots reset to $100,000 on January 4, 2027."
    : "Official Season 1 · Jan 4 to Apr 2, 2027 (62 trading days) · Real quotes, fees & taxes.";
  renderSeasonNav();
  renderStatus();
  const teams = buildTeams();
  renderCupAndBuckets(teams);
  renderMainChart();
  renderBotCards();
  renderRivalsTable(teams);
  armHudAnimations();
}

let HUD_OBSERVER = null;
function animateCount(el) {
  const target = Number(el.dataset.val);
  const kind = el.dataset.kind;
  if (!Number.isFinite(target) || el.dataset.done === "1") return;
  el.dataset.done = "1";
  const startVal = kind === "usd" ? 100000 : 0;
  if (Math.abs(target - startVal) < 1e-6) return;
  const dur = 1400;
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    const ease = 1 - Math.pow(1 - p, 3);
    const cur = startVal + (target - startVal) * ease;
    if (kind === "usd") {
      el.textContent = fmtUsd(cur);
    } else {
      el.textContent = p < 1 ? cur.toFixed(1) : (Number.isInteger(target) ? String(target) : target.toFixed(1));
    }
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function armHudAnimations() {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const els = [...document.querySelectorAll(".hud-w")];
  if (HUD_OBSERVER) HUD_OBSERVER.disconnect();

  const reveal = (el) => {
    if (el.classList.contains("hud-in")) return;
    el.classList.add("hud-in");
    el.querySelectorAll(".count-num").forEach(animateCount);
  };

  if (reduced || !("IntersectionObserver" in window)) {
    els.forEach(reveal);
    return;
  }

  els.forEach((el) => el.classList.remove("hud-in"));

  HUD_OBSERVER = new IntersectionObserver((entries) => {
    let batchIdx = 0;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.style.setProperty("--i", String(batchIdx++));
      reveal(entry.target);
      HUD_OBSERVER.unobserve(entry.target);
    }
  }, { threshold: 0.22, rootMargin: "0px 0px -14% 0px" });

  requestAnimationFrame(() => {
    const vh = window.innerHeight || 900;
    let initIdx = 0;
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.top < vh * 0.85 && r.bottom > 0) {
        el.style.setProperty("--i", String(initIdx++));
        reveal(el);
      } else {
        HUD_OBSERVER.observe(el);
      }
    }
  });
}

function initHudClock() {
  const el = $("hud-clock");
  if (!el) return;
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const tick = () => { el.textContent = fmt.format(new Date()) + " ET"; };
  tick();
  setInterval(tick, 1000);
}

function initAtmosphere() {
  const canvas = $("atmo-canvas");
  if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");
  let w = 0, h = 0;
  const resize = () => {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
  };
  resize();
  window.addEventListener("resize", resize);

  const motes = Array.from({ length: 38 }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    r: 0.7 + Math.random() * 1.6,
    vx: (Math.random() - 0.5) * 0.18,
    vy: -0.08 - Math.random() * 0.22,
    a: 0.12 + Math.random() * 0.32,
    primary: Math.random() > 0.25,
  }));

  const frame = () => {
    ctx.clearRect(0, 0, w, h);
    for (const m of motes) {
      m.x += m.vx;
      m.y += m.vy;
      if (m.y < -8) { m.y = h + 8; m.x = Math.random() * w; }
      if (m.x < -8) m.x = w + 8;
      if (m.x > w + 8) m.x = -8;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fillStyle = (m.primary ? "rgba(103, 232, 249, " : "rgba(52, 211, 153, ") + m.a + ")";
      ctx.fill();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

async function loadCurvesForSeason(sid) {
  STATE.curves = {};
  const s = getSeason(STATE.ours, sid);
  if (!s) return;
  await Promise.all(s.competitors.map(async (c) => {
    if (!c.detail) return;
    try {
      const det = await fetchJson("data/" + c.detail);
      if (det && Array.isArray(det.curve)) STATE.curves[c.id] = det.curve;
    } catch (_) {}
  }));
}

function createBootController() {
  const screen = $("boot-screen");
  const bar = $("boot-bar");
  const pct = $("boot-pct");
  const log = $("boot-log");
  if (!screen || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    if (screen) screen.remove();
    return { setStep() {}, finish: () => Promise.resolve() };
  }

  let val = 4;
  let target = 24;
  let dismissed = false;
  const startMs = performance.now();

  const update = (v, msg) => {
    if (v > target) target = Math.min(100, v);
    if (msg && log) log.textContent = msg;
  };

  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    if (bar) bar.style.width = "100%";
    if (pct) pct.textContent = "100%";
    screen.classList.add("done");
    setTimeout(() => screen.remove(), 480);
  };

  screen.addEventListener("click", dismiss, { once: true });

  // Deliberate paced boot crawl so visitors can appreciate the reticle & telemetry sequence
  const tick = () => {
    if (dismissed) return;
    const elapsed = performance.now() - startMs;
    const paceCap = Math.min(96, 8 + (elapsed / 2150) * 90);
    const desired = Math.min(target, paceCap);
    if (val < desired) val += Math.max(0.35, (desired - val) * 0.12);
    const n = Math.min(100, Math.round(val));
    if (bar) bar.style.width = n + "%";
    if (pct) pct.textContent = String(n).padStart(2, "0") + "%";
    if (n < 100) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  return {
    setStep(v, msg) { update(v, msg); },
    finish() {
      update(100, "[OK] TELEMETRY LOCKED // LAUNCHING HUD");
      if (dismissed) return Promise.resolve();
      const elapsed = performance.now() - startMs;
      const hold = Math.max(350, 2250 - elapsed);
      return new Promise((resolve) => {
        setTimeout(() => {
          if (bar) bar.style.width = "100%";
          if (pct) pct.textContent = "100%";
          setTimeout(() => {
            dismiss();
            setTimeout(resolve, 260);
          }, 220);
        }, hold);
      });
    },
  };
}

function initDeckTabs() {
  const tabs = [...document.querySelectorAll(".deck-tab")];
  const panels = [...document.querySelectorAll(".deck-panel")];
  if (!tabs.length) return;
  const activate = (deck) => {
    tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.deck === deck)));
    panels.forEach((p) => {
      p.hidden = deck !== "all" && p.dataset.panel !== deck;
    });
    armHudAnimations();
  };
  tabs.forEach((t) => {
    t.addEventListener("click", () => {
      activate(t.dataset.deck);
      if (window.CyberAudio) window.CyberAudio.sfxSwitch();
    });
  });
}

async function init() {
  const boot = createBootController();
  initHudClock();
  initAtmosphere();
  document.querySelectorAll(".seg button").forEach((btn) => {
    btn.onclick = () => {
      STATE.basis = btn.dataset.basis;
      document.querySelectorAll(".seg button").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      renderMainChart();
      renderBotCards();
      armHudAnimations();
    };
  });

  boot.setStep(38, "[OK] SYNCING ZERO-DAY ALPHA LIVE FEED");
  STATE.ours = await fetchJson("data/summary.json");
  const liveS1 = (STATE.ours.seasons || []).find((s) => s.id === "season-1" && s.status === "live");
  STATE.seasonId = liveS1 ? "season-1" : "rehearsal";

  boot.setStep(68, "[OK] VERIFYING CTO ARENA & OSPREY FEEDS");
  const rivalDefs = STATE.ours.rivals || [];
  const loadedRivals = await Promise.all(rivalDefs.map(async (rv) => {
    try {
      const base = rv.scoreboard_url.replace(/\/+$/, "");
      const data = await fetchJson(base + "/data/summary.json");
      return { name: rv.name, data };
    } catch (_) {
      return null;
    }
  }));
  STATE.rivals = loadedRivals.filter(Boolean);

  boot.setStep(88, "[OK] LOADING EQUITY CURVES & CUP MATRIX");
  await loadCurvesForSeason(STATE.seasonId);
  await boot.finish();
  renderAll();
}

init().catch((err) => {
  const bs = $("boot-screen");
  if (bs) bs.remove();
  $("status-text").textContent = "Feed unavailable";
  $("status-dot").className = "dot warn";
  console.error(err);
});
