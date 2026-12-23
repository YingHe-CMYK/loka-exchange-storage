const scenarioLabels = { down: "Downside", base: "Base case", up: "Upside" };
function projectScenarios(p, a) {
  // Monthly effective growth assumptions are independent of disclosed historical growth.
  const result = {};
  for (const [k, delta] of Object.entries({
    down: -a.band,
    base: 0,
    up: a.band,
  })) {
    const rate = Math.max(-99, a.g + delta) / 100;
    let rev = p.mrr,
      total = 0;
    const months = Array.from({ length: 3 }, (_, i) => {
      rev = rev * (1 + rate);
      const cash = rev * (1 - a.c / 100) - a.f - a.w;
      total += cash;
      return { month: i + 1, rev, cash, total };
    });
    result[k] = { months, rate: rate * 100, rev, total };
  }
  return result;
}
function cash(v) {
  return v < 0 ? "−" + usd(Math.abs(v)) : usd(v);
}
function chart(project, series, metric = "rev") {
  const isCash = metric === "cash",
    title = isCash ? "Monthly operating cash" : "Monthly revenue";
  const W = 520,
    H = 170,
    L = 63,
    R = 510,
    T = 14,
    B = 136;
  const keys = ["up", "down", "base"],
    colors = { up: "#39815d", down: "#916319", base: "#255b79" };
  const sequence = (k) =>
    isCash
      ? series[k].months.map((m) => m.cash)
      : [project.mrr, ...series[k].months.map((m) => m.rev)];
  const values = keys.flatMap(sequence);
  const hi = Math.max(0, ...values),
    lo = Math.min(0, ...values),
    range = Math.max(1, hi - lo);
  const y = (v) => T + ((hi - v) / range) * (B - T);
  const labels = isCash
    ? ["Month 1", "Month 2", "Month 3"]
    : ["Disclosure", "Month 1", "Month 2", "Month 3"];
  const x = (i) => L + ((R - L) * i) / (labels.length - 1);
  const compact = new Intl.NumberFormat("en", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  });
  const grid = [
    ...new Set([hi, (hi + lo) / 2, lo, ...(lo < 0 && hi > 0 ? [0] : [])]),
  ]
    .map(
      (v) =>
        '<line x1="' +
        L +
        '" x2="' +
        R +
        '" y1="' +
        y(v) +
        '" y2="' +
        y(v) +
        '" stroke="' +
        (v === 0 ? "#9bad9f" : "#e1e9e4") +
        '"/><text x="' +
        (L - 6) +
        '" y="' +
        (y(v) + 4) +
        '" text-anchor="end" font-size="11" fill="#506257">' +
        esc(compact.format(v)) +
        "</text>",
    )
    .join("");
  const lines = keys
    .map((k) => {
      const points = sequence(k);
      return (
        '<polyline fill="none" stroke="' +
        colors[k] +
        '" stroke-width="' +
        (k === "base" ? 3 : 2) +
        '" ' +
        (k === "base" ? "" : 'stroke-dasharray="5 4"') +
        ' points="' +
        points.map((v, i) => x(i) + "," + y(v)).join(" ") +
        '"/>' +
        points
          .map(
            (v, i) =>
              '<circle cx="' +
              x(i) +
              '" cy="' +
              y(v) +
              '" r="3" fill="' +
              colors[k] +
              '"><title>' +
              scenarioLabels[k] +
              " · " +
              labels[i] +
              " · " +
              cash(v) +
              "</title></circle>",
          )
          .join("")
      );
    })
    .join("");
  const axis = labels
    .map(
      (label, i) =>
        '<text x="' +
        x(i) +
        '" y="159" text-anchor="' +
        (i === 0 ? "start" : i === labels.length - 1 ? "end" : "middle") +
        '" font-size="12" fill="#465c50">' +
        label +
        "</text>",
    )
    .join("");
  return (
    '<svg class="scenarioChart" viewBox="0 0 ' +
    W +
    " " +
    H +
    '" role="img" aria-label="' +
    title +
    ' scenarios in USD">' +
    grid +
    lines +
    axis +
    "</svg>"
  );
}
function scenarioPlot(project) {
  const el = document.createElement("div");
  el.className = "plot";
  const title = document.createElement("div");
  title.className = "tools scope";
  title.setAttribute("aria-label", "Forecast metric");
  el.append(title);
  const graph = document.createElement("div"),
    inspect = document.createElement("p");
  inspect.className = "note";
  el.append(graph, inspect);
  const tabs = [
    ["rev", "Revenue"],
    ["cash", "Operating cash"],
  ];
  function draw(metric) {
    graph.innerHTML = chart(project, project.scenarios, metric);
    title
      .querySelectorAll("button")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.metric === metric)),
      );
    const value = metric === "cash" ? "cash" : "rev";
    inspect.textContent =
      "Base case · " +
      project.scenarios.base.months
        .map((m) => "M" + m.month + " " + cash(m[value]))
        .join("  /  ");
  }
  tabs.forEach(([k, label]) => {
    const button = document.createElement("button");
    button.textContent = label;
    button.dataset.metric = k;
    button.onclick = () => draw(k);
    title.append(button);
  });
  draw("rev");
  return el;
}
function historyLabel(p) {
  if (p.round) return "Local issuer-provided terms";
  return p.history.length === 1
    ? "1 dated observation"
    : p.history.length + " dated observations";
}
function sourceCard(p) {
  return (
    '<div class="item stack"><div class="line"><b>Operating evidence</b><a href="' +
    esc(p.url) +
    '" target="_blank" rel="noopener">Source ↗</a></div><div class="facts"><div><small>As reported</small><b>' +
    usd(p.mrr) +
    " MRR</b></div><div><small>Disclosure date</small><b>" +
    esc(p.date) +
    "</b></div><div><small>Historical growth</small><b>" +
    (p.growth == null ? "Undisclosed" : esc(p.growth) + "%") +
    '</b></div></div><p class="note">' +
    esc(p.revenueBasis) +
    " · " +
    historyLabel(p) +
    (p.growthBasis ? " · " + esc(p.growthBasis) : "") +
    "</p></div>"
  );
}
function caseTable(p, series) {
  return (
    '<div class="scenarioTable"><div><small>Scenario</small><small>Monthly growth</small><small>Month 3 revenue</small><small>3-month cash*</small></div>' +
    Object.keys(scenarioLabels)
      .map(
        (k) =>
          '<div class="' +
          k +
          '"><b>' +
          scenarioLabels[k] +
          "</b><span>" +
          series[k].rate.toFixed(1) +
          "%</span><span>" +
          usd(series[k].rev) +
          "</span><span>" +
          cash(series[k].total) +
          "</span></div>",
      )
      .join("") +
    "</div>"
  );
}
function updateModel(el, projectID = "") {
  const inputs = s.companyAssumptions?.[projectID] || s.assume;
  const company = allAssets().find((p) => p.id === projectID);
  const summary = company
    ? "Adjust scenario for " + esc(company.name)
    : "Scenario assumptions · edit & recalculate";
  el.innerHTML =
    "<details><summary>" +
    summary +
    '</summary><form class="modelGrid">' +
    [
      ["g", "Base monthly growth (%)", -99, 100],
      ["band", "Down / up spread (percentage points)", 0, 100],
      ["c", "Direct cash costs (% of receipts)", 0, 200],
      ["f", "Monthly fixed cash costs (USD)", 0, 100000000],
      ["w", "Additional monthly working-capital outflow (USD)", 0, 100000000],
    ]
      .map(
        ([k, l, min, max]) =>
          "<label>" +
          l +
          '<input required type="number" step="any" min="' +
          min +
          '" max="' +
          max +
          '" name="' +
          k +
          '" value="' +
          inputs[k] +
          '"></label>',
      )
      .join("") +
    '<button class="primary">' +
    (company ? "Recalculate company" : "Apply fund assumptions") +
    "</button></form>" +
    (company && s.companyAssumptions?.[projectID]
      ? "<button data-defaults>Use fund assumptions</button>"
      : "") +
    "</details>";
  const f = el.querySelector("form");
  const reset = el.querySelector("[data-defaults]");
  if (reset)
    reset.onclick = async () => {
      delete s.companyAssumptions[projectID];
      generate();
      await persist();
      render();
    };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const revised = Object.fromEntries(
      [...new FormData(f)].map(([k, v]) => [k, Number(v)]),
    );
    if (company) (s.companyAssumptions ??= {})[projectID] = revised;
    else s.assume = revised;
    generate();
    await persist();
    render();
  };
}
function reportPage() {
  const r = s.report;
  if (!r.items.length)
    return '<section class="panel stack"><h2>No projects in this brief</h2><p>Your exclusions and decisions currently leave no eligible companies. Revise your mandate or switch between research and open rounds.</p><button onclick="go(\'Matches\')">Return to matches</button></section>';
  return (
    '<section class="panel stack">' +
    (roundScope === "open"
      ? '<p class="notice">Local round scenarios. Sample issuers use fictional financial inputs; no funds move.</p>'
      : "") +
    '<div class="line"><div><small>Research & distribution</small><h2>LP research brief</h2></div><span class="tag">Private draft</span></div><p>' +
    esc(r.manager) +
    " · " +
    esc(r.created.slice(0, 10)) +
    "</p><p>" +
    esc(r.mandate) +
    '</p><div class="notice"><b>Investment team activity</b><br>' +
    r.activity.reviews +
    " project judgments · " +
    r.activity.interests +
    " indicative tickets · " +
    r.activity.requests +
    ' submitted local requests.</div><p class="note" id="analysisStatus">' +
    (s.analysis?.sig ===
    JSON.stringify([s.profile.focus, s.profile.proof, picks().map((x) => x.id)])
      ? "Local Twin commentary is ready."
      : "Financial scenarios are ready; the local Twin prepares research questions separately.") +
    '</p><div id="modelslot"></div><p class="note">* Fund assumptions apply unless a company has its own inputs. Three months following the disclosed baseline, not necessarily today. Customer cash collection is assumed equal to modeled MRR. Direct costs, fixed cash costs and additional working capital are deducted. Tax, capex and financing excluded.</p><button class="primary" onclick="sharePreview()">Preview LP distribution</button><div id="sharebox"></div></section>' +
    r.items
      .map(
        (p, i) =>
          '<article class="panel reportArticle"><div class="line"><div><small>Project ' +
          (i + 1) +
          " of " +
          r.items.length +
          "</small><h2>" +
          esc(p.name) +
          '</h2></div><span class="tag">' +
          esc(p.tags.join(" / ")) +
          "</span></div><p>" +
          esc(p.desc) +
          '</p><div class="grid"><div>' +
          "<p><b>Manager activity</b> · " +
          esc(activityLabel(p)) +
          "</p>" +
          sourceCard(p) +
          '<p class="notice"><b>Why it is on the desk</b><br>' +
          esc(why(p)) +
          (s.analysis?.briefs?.find((x) => x.project_id === p.id)
            ? "<p>" +
              esc(
                s.analysis.briefs.find((x) => x.project_id === p.id)
                  .reason_to_review,
              ) +
              "</p>"
            : "") +
          '</p><p class="note"><b>Next diligence question</b><br>' +
          esc(
            s.analysis?.briefs?.find((x) => x.project_id === p.id)
              ?.diligence_question || r.evidence,
          ) +
          "</p>" +
          lpNoteForm(p) +
          "</div><div><h3>Revenue & operating cash outlook</h3>" +
          '<div data-plot-for="' +
          esc(p.id) +
          '"></div>' +
          caseTable(p, p.scenarios) +
          '<div class="projectModel" data-scenario-id="' +
          esc(p.id) +
          '"></div>' +
          "</div></div></article>",
      )
      .join("")
  );
}
