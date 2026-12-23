// Export a self-contained LP edition; it can travel outside this local preview without an account.
function publicEdition() {
  const r = s.report,
    showManager = $("#releaseManager")?.checked ?? true,
    showMandate = $("#releaseMandate")?.checked ?? false;
  return {
    asof: r.created.slice(0, 10),
    manager: showManager ? r.manager : "Investment team",
    mandate: showMandate ? r.mandate : "",
    activity: { ...r.activity },
    assume: { ...r.assume },
    items: r.items.map((p) => ({
      id: p.id,
      name: p.name,
      round: !!p.round,
      sample: !!p.sample,
      desc: p.desc,
      date: p.date,
      mrr: p.mrr,
      url: p.url,
      growth: p.growth,
      growthBasis: p.growthBasis || "",
      tags: p.tags,
      stages: p.scenarios,
      inputs: p.inputs,
      activityLabel: activityLabel(p),
      managerNote: $("#releaseNotes")?.checked ? s.lpNotes?.[p.id] || "" : "",
      revenueBasis: p.revenueBasis,
      evidenceSummary: p.evidenceSummary,
      question: showMandate
        ? s.analysis?.briefs?.find((b) => b.project_id === p.id)
            ?.diligence_question ||
          "Which contract or collection record would substantiate recurring revenue?"
        : p.publicQuestion ||
          "Which customer receipts and delivery costs substantiate the modeled operating cash?",
      reviewed: s.notes.some((n) => n.id === p.id),
      intent: s.intents.some((n) => n.name === p.name),
    })),
  };
}
function releaseStatus(x) {
  return x.items.some((p) => p.round)
    ? "Local demo round scenarios. Practice issuer figures are fictional. No funds move."
    : "Public research snapshot. Financing availability is unconfirmed.";
}
function fromEdition(x) {
  return [
    x.manager + " · LP research brief · " + x.asof,
    x.mandate,
    "Activity: " +
      x.activity.reviews +
      " project judgments; " +
      x.activity.interests +
      " private investment interests. These are research activities.",
    ...x.items.map((p, i) =>
      [
        i + 1 + ". " + p.name + (" · " + (p.activityLabel || "Twin shortlist")),
        "Reported MRR " + usd(p.mrr) + " · " + p.date,
        p.revenueBasis,
        p.evidenceSummary,
        p.desc,
        p.managerNote ? "Manager commentary: " + p.managerNote : "",
        "Three-month base case: ending monthly revenue " +
          usd(p.stages.base.rev) +
          "; operating cash " +
          cash(p.stages.base.total) +
          ".",
        "Cash downside / upside: " +
          cash(p.stages.down.total) +
          " / " +
          cash(p.stages.up.total) +
          ".",
        assumptionsText(p.inputs || x.assume),
        "Next question: " + p.question,
        p.round ? "Source: local issuer record" : "Source: " + p.url,
      ].join("\n"),
    ),
    assumptionsText(x.assume),
    releaseStatus(x),
  ]
    .filter(Boolean)
    .join("\n\n");
}
function assumptionsText(a) {
  return (
    "Scenario inputs: monthly growth " +
    a.g +
    "%, downside/upside spread " +
    a.band +
    " percentage points, direct cash costs " +
    a.c +
    "%, fixed costs " +
    usd(a.f) +
    "/month, additional working-capital outflow " +
    usd(a.w) +
    "/month. Modeled months follow each disclosed baseline. Collections equal modeled revenue; tax, capex and financing excluded."
  );
}
function editionHTML(x) {
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    esc(x.manager) +
    ' · LP research brief</title><style>body{max-width:850px;margin:auto;padding:32px 20px;background:white;color:#181a20;font:15px/1.55 "Loka Plex",Arial,sans-serif}header{padding:28px;background:white;border:1px solid #e1e4e8;color:#181a20;border-radius:12px}header h1{margin:5px 0}section{border-bottom:1px solid #e1e4e8;padding:20px 0}a{color:#24282f}small{color:#59616d}.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px}.facts b{display:block;font-size:21px}.scenarioChart{width:100%;max-width:640px}.scenarioTable>div{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;padding:6px;border-top:1px solid #ddd}.base{background:#fff}@media print{section{break-inside:avoid}header{padding:5px;color:black;background:none}}</style><header><small style="color:#59616d">Loka · Investor research</small><h1>LP research brief</h1>' +
    esc(x.manager) +
    " · " +
    esc(x.asof) +
    "</header><p>" +
    esc(x.mandate) +
    "</p><p>Activity at publication: " +
    x.activity.reviews +
    " project judgments and " +
    x.activity.interests +
    " indicative tickets.</p>" +
    x.items
      .map(
        (p, i) =>
          "<section><small>0" +
          (i + 1) +
          " · " +
          esc(p.activityLabel || "Twin shortlist") +
          "</small><h2>" +
          esc(p.name) +
          "</h2><p>" +
          esc(p.desc) +
          '</p><div class="facts"><div>Reported MRR<b>' +
          usd(p.mrr) +
          "</b></div><div>As of<b>" +
          esc(p.date) +
          "</b></div></div>" +
          "<p>" +
          esc([p.revenueBasis, p.evidenceSummary].filter(Boolean).join(" · ")) +
          "</p>" +
          "<h3>Monthly revenue</h3>" +
          chart(p, p.stages) +
          "<h3>Monthly operating cash</h3>" +
          chart(p, p.stages, "cash") +
          (p.managerNote
            ? "<blockquote><b>Manager commentary</b><br>" +
              esc(p.managerNote) +
              "</blockquote>"
            : "") +
          caseTable(p, p.stages) +
          "<p>" +
          esc(assumptionsText(p.inputs || x.assume)) +
          "</p>" +
          "<p><b>Next diligence question</b><br>" +
          esc(p.question) +
          "</p>" +
          (p.round
            ? "<small>Source: local issuer record · " +
              (p.sample ? "Practice issuer" : "Local round") +
              "</small>"
            : '<a href="' +
              esc(p.url) +
              '" rel="noreferrer">Original revenue disclosure ↗</a>') +
          "</section>",
      )
      .join("") +
    "<p>" +
    esc(assumptionsText(x.assume)) +
    "</p><small>" +
    esc(releaseStatus(x)) +
    "</small></html>"
  );
}
function exportFile(blob, file) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
function drawShareCard(x) {
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 980;
  const g = c.getContext("2d");
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#565e69";
  g.font = "600 26px Arial";
  g.fillText("Loka  /  Institutional research", 60, 67);
  g.fillStyle = "#181a20";
  g.font = "bold 59px Georgia";
  g.fillText("LP research brief", 60, 156);
  g.font = "25px Arial";
  g.fillText(x.manager + "  ·  " + x.asof, 60, 207, 1080);
  const cols = [60, 480, 740, 985];
  g.fillStyle = "#565e69";
  g.font = "22px Arial";
  ["Company", "Disclosed MRR", "Month 3 revenue*", "3-mo cash*"].forEach(
    (v, i) => g.fillText(v, cols[i], 295),
  );
  for (const [i, p] of x.items.entries()) {
    const y = 365 + i * 132;
    g.strokeStyle = "#56786c";
    g.beginPath();
    g.moveTo(60, y - 40);
    g.lineTo(1140, y - 40);
    g.stroke();
    g.fillStyle = "#181a20";
    g.font = "bold 32px Arial";
    g.fillText(p.name, 60, y, 380);
    g.font = "28px Arial";
    g.fillText(usd(p.mrr), 480, y);
    g.fillText(usd(p.stages.base.rev), 740, y);
    g.fillText(cash(p.stages.base.total), 985, y, 155);
    g.fillStyle = "#565e69";
    g.font = "21px Arial";
    g.fillText(
      "Baseline: " +
        p.date +
        "   ·   " +
        (p.inputs || x.assume).g +
        "% monthly growth  ·  " +
        (p.inputs || x.assume).c +
        "% direct costs",
      60,
      y + 45,
      1050,
    );
  }
  g.fillStyle = "#565e69";
  g.font = "23px Arial";
  g.fillText(
    "* Illustrative base case, starting from each disclosed MRR.",
    60,
    785,
  );
  g.fillText(
    "Fund default growth " +
      x.assume.g +
      "%   ·   Direct costs " +
      x.assume.c +
      "%   ·   Fixed costs " +
      usd(x.assume.f) +
      "/mo",
    60,
    833,
    1080,
  );
  g.fillText(
    "Additional working-capital outflow " +
      usd(x.assume.w) +
      "/mo. Excludes tax, capex and financing.",
    60,
    873,
    1090,
  );
  g.font = "20px Arial";
  g.fillText(releaseStatus(x), 60, 936, 1080);
  return new Promise((res, rej) =>
    c.toBlob(
      (b) => (b ? res(b) : rej(Error("Image unavailable"))),
      "image/png",
    ),
  );
}
function socialBlurb(x) {
  if (x.items.some((p) => p.round))
    return (
      "Local investment simulation: " +
      x.items.map((p) => p.name).join(", ") +
      ". Practice issuer figures are fictional. No live solicitation."
    );
  return (
    "Our LP research watchlist: " +
    x.items
      .map((p) => p.name + " (" + usd(p.mrr) + " disclosed MRR)")
      .join(", ") +
    ". Our brief models growth and operating cash under explicit assumptions. Source: " +
    (x.items[0]?.url || "")
  );
}
function sharePreview() {
  const host = $("#sharebox");
  host.innerHTML =
    '<div class="release"><h3>LP distribution preview</h3><p class="note">Includes disclosed figures, assumptions and public sources. Private conversations and investor email are excluded.</p><label class="inlineCheck"><input id="releaseManager" type="checkbox" checked> Include manager / fund label</label><label class="inlineCheck"><input id="releaseMandate" type="checkbox"> Include mandate and tailored diligence questions</label><label class="inlineCheck"><input id="releaseNotes" type="checkbox"> Include my LP notes</label><details><summary>Read the full share text</summary><textarea id="publicText" rows="8" readonly></textarea></details><div class="tools"><button class="primary" id="shareNative">Share LP brief</button><a class="btn" id="shareX" target="_blank" rel="noopener">Open X draft ↗</a><button id="sharePNG">Download social card</button><button id="shareHTML">Download full LP brief</button><button id="shareCopy">Copy brief</button></div><p id="shareState" role="status"></p><div id="lpLinks"></div></div>';
  let socialFile = null,
    renderVersion = 0;
  function refresh() {
    const x = publicEdition(),
      version = ++renderVersion;
    socialFile = null;
    if (navigator.canShare)
      drawShareCard(x)
        .then((blob) => {
          if (version === renderVersion)
            socialFile = new File([blob], "Loka-LP-research-card.png", {
              type: "image/png",
            });
        })
        .catch(() => {});
    $("#publicText").value = fromEdition(x);
    $("#shareX").href =
      "https://twitter.com/intent/tweet?text=" +
      encodeURIComponent(socialBlurb(x));
  }
  $("#releaseManager").onchange = refresh;
  $("#releaseMandate").onchange = refresh;
  $("#releaseNotes").onchange = refresh;
  refresh();
  editionControls();
  $("#shareHTML").onclick = () =>
    exportFile(
      new Blob([editionHTML(publicEdition())], {
        type: "text/html;charset=utf-8",
      }),
      "Loka-LP-research-brief.html",
    );
  $("#sharePNG").onclick = async () => {
    exportFile(
      await drawShareCard(publicEdition()),
      "Loka-LP-research-card.png",
    );
    $("#shareState").textContent = "Social card downloaded.";
  };
  $("#shareCopy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(fromEdition(publicEdition()));
      $("#shareState").textContent = "LP brief copied.";
    } catch {
      $("#publicText").closest("details").open = true;
      $("#publicText").select();
      $("#shareState").textContent = "Select and copy the preview text.";
    }
  };
  $("#shareNative").onclick = async () => {
    const x = publicEdition(),
      file = new File([editionHTML(x)], "Loka-LP-research-brief.html", {
        type: "text/html",
      });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: "LP research brief", files: [file] });
        $("#shareState").textContent = "Handed to the device share sheet.";
      } else if (socialFile && navigator.canShare?.({ files: [socialFile] })) {
        await navigator.share({
          title: "LP research brief",
          text: fromEdition(x),
          files: [socialFile],
        });
        $("#shareState").textContent =
          "Research card and commentary handed to the device share sheet.";
      } else if (navigator.share) {
        await navigator.share({
          title: "LP research brief",
          text: fromEdition(x),
        });
        $("#shareState").textContent = "Handed to the device share sheet.";
      } else {
        exportFile(file, file.name);
        $("#shareState").textContent =
          "Full LP brief downloaded. It opens offline for your LPs.";
      }
    } catch (e) {
      $("#shareState").textContent =
        e.name === "AbortError"
          ? "Share canceled."
          : "Use Download full LP brief to share the report.";
    }
  };
}
