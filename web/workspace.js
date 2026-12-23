function marketIdentity(p) {
  return (
    '<div class="companyIdentity"><span class="initial" aria-hidden="true">' +
    (p.round
      ? esc(p.name[0].toUpperCase())
      : '<img src="/company-icon/' +
        encodeURIComponent(p.id) +
        '" width="36" height="36" alt="" loading="lazy">') +
    "</span><div><h3>" +
    esc(p.name) +
    "</h3><small>" +
    esc(p.round ? p.sector : p.id) +
    "</small></div></div>"
  );
}
function explorePreview() {
  const examples = data.filter((p) =>
    ["patientdesk.ai", "larkagents.com", "moltsets.com"].includes(p.id),
  );
  return (
    '<section class="panel previewShelf"><div class="line"><div><h2>Explore the research universe</h2><p class="muted">Dated operating disclosures you can inspect before opening an account.</p></div><a href="/">Full market ↗</a></div><div class="previewGrid">' +
    examples
      .map(
        (p) =>
          '<a class="previewCell" href="/#company/' +
          encodeURIComponent(p.id) +
          '">' +
          marketIdentity(p) +
          '<div class="line"><b>' +
          usd(p.mrr) +
          "</b><small>MRR · " +
          esc(p.date) +
          "</small></div></a>",
      )
      .join("") +
    "</div></section>"
  );
}
function landing() {
  return (
    '<div class="landing"><section class="hero stack"><div class="miniBrand"><span class="orb"></span> Institutional investing</div><h1>Your fund’s research desk.</h1><p>Bring your mandate. Your Twin matches companies, prepares cash-flow scenarios and turns your shortlist into an LP brief.</p><div class="loginMetrics"><span><b>' +
    data.length +
    "</b> revenue disclosures</span><span><b>" +
    roundIndex.filter((p) => p.remaining > 0).length +
    '</b> open local rounds</span></div></section><section class="panel authPanel">' +
    auth() +
    "</section></div>" +
    explorePreview() + '<p class="sampleBrief"><a href="/sample-lp.html">Preview a sample LP brief ↗</a></p>'
  );
}
function testimony(p) {
  if(p.judgments?.length) return p.judgments.map(j=>'<div class="note">Your judgment · '+esc(j.tags.filter(t=>p.tags.includes(t)).join(", "))+'</div><p>“'+esc(j.text)+'”</p>').join("")+'<small>Project evidence</small><p>'+esc(p.desc)+'</p>';

  if (p.pair)
    return (
      "<p>" +
      esc(p.pair.reason) +
      "</p><details><summary>Why this match?</summary><small>Your words</small><p>“" +
      esc(p.pair.criterion) +
      "”</p><small>Company description</small><p>“" +
      esc(p.pair.evidence) +
      "”</p></details>"
    );
  if (p.notes.length) {
    const n = p.notes[0],
      other = allAssets().find((d) => d.id === n.id);
    return (
      '<div class="note">Your prior judgment on ' +
      esc(other?.name || n.id) +
      "</div><p>“" +
      esc(n.reason) +
      "”</p>"
    );
  }
  return (
    "<p>" +
    esc(
      p.match.length
        ? "Matches your confirmed " + p.match.join(" and ") + " interests."
        : "Selected through a confirmed project judgment.",
    ) +
    "</p>"
  );
}
function historyMini(p) {
  const h = p.history || [];
  if (p.round)
    return '<span class="historySingle"><i></i> Issuer record</span>';
  if (h.length < 2)
    return '<span class="historySingle"><i></i> One disclosure</span>';
  const last = h.slice(-36),
    v = last.map((x) => x.amount),
    lo = Math.min(...v),
    hi = Math.max(...v),
    start = Date.parse(last[0].period),
    end = Date.parse(last.at(-1).period);
  const pts = last
    .map((x, i) =>
      [
        end > start
          ? 3 + (116 * (Date.parse(x.period) - start)) / (end - start)
          : 3 + (116 * i) / (last.length - 1),
        hi > lo ? 26 - ((x.amount - lo) * 20) / (hi - lo) : 16,
      ].join(","),
    )
    .join(" ");
  return (
    '<svg width="120" height="32" viewBox="0 0 122 32" role="img" aria-label="Disclosed MRR from ' +
    esc(last[0].period) +
    " to " +
    esc(last.at(-1).period) +
    '"><polyline fill="none" stroke="#347b67" stroke-width="2" points="' +
    pts +
    '"/></svg>'
  );
}
function roundTerms(p) {
  if (!p.round)
    return p.growth == null
      ? ""
      : '<div class="observation"><small>Disclosed growth</small><strong>' +
          esc(p.growth) +
          "%</strong><span>" +
          esc(p.growthBasis || "See original disclosure") +
          "</span></div>";
  const request = positions.find((x) => x.round_id === p.id);
  return (
    '<div class="terms"><span><small>Open allocation</small><strong>' +
    usd(p.remaining) +
    "</strong></span><span><small>Valuation</small><strong>" +
    usd(p.valuation) +
    "</strong></span></div>" +
    (request
      ? '<p class="note">' +
        esc(activityLabel(p)) +
        " · " +
        usd(request.amount) +
        " requested</p>"
      : s.profile.ticket > p.remaining
        ? '<p class="note">Your target ticket exceeds available allocation.</p>'
        : "")
  );
}
function matchCard(p, i) {
  return (
    '<article class="idea"><div class="line"><small>Match ' +
    (i + 1) +
    '</small><span class="tag">' +
    esc(p.round ? (p.sample ? "Practice issuer" : "Local round") : p.tags[0]) +
    "</span></div>" +
    marketIdentity(p) +
    '<p class="description">' +
    esc(p.desc) +
    '</p><div class="revenue"><small>Disclosed monthly revenue</small><div class="line"><b>' +
    usd(p.mrr) +
    "</b>" +
    historyMini(p) +
    '</div><a href="' +
    esc(p.url) +
    '" target="_blank" rel="noopener">' +
    esc(p.date) +
    " · Source ↗</a></div>" +
    roundTerms(p) +
    '<div class="rationale"><small>' +
    (p.pair
      ? "Twin assessment"
      : p.notes.length
        ? "Saved judgment"
        : "Mandate overlap") +
    "</small>" +
    testimony(p) +
    '</div><div class="actions"><button class="primary" onclick="discuss(\'' +
    p.id +
    "')\">Discuss with Twin</button>" +
    (p.round
      ? "<button onclick=\"openOrder('" +
        p.id +
        "')\">" +
        (positions.some((row) => row.round_id === p.id)
          ? "View my request"
          : "Request allocation") +
        "</button>"
      : "<button onclick=\"interest('" +
        p.id +
        "')\">Investment interest</button>") +
    '</div><a class="companyLink" href="/#' +
    (p.round ? "financing/" : "company/") +
    encodeURIComponent(p.id) +
    '">View company record ↗</a></article>'
  );
}
function mandateView() {
  const m = s.profile;
  return (
    '<section class="panel"><div class="line"><div><h2>Confirmed investment mandate</h2><p class="muted">This is the information your Twin uses for ranking.</p></div><button onclick="editMandate()">Revise mandate</button></div><div class="aboutGrid"><div><small>Fund</small><b>' +
    esc(m.name) +
    "</b></div><div><small>Target ticket</small><b>" +
    (m.ticket ? usd(m.ticket) : "Undecided") +
    "</b></div><div><small>Include</small><b>" +
    esc(m.tags.join(" / ") || "Any sector") +
    "</b></div><div><small>Exclude</small><b>" +
    esc(m.avoid?.join(" / ") || "None confirmed") +
    "</b></div></div><details><summary>My words & underwriting requirements</summary><p>" +
    esc(m.focus) +
    "</p><p>" +
    esc(m.proof) +
    "</p></details></section>" +
    memoryShelf()
  );
}
function editMandate() {
  const m = s.profile,
    dialog = document.createElement("dialog");
  dialog.className = "orderDialog";
  dialog.innerHTML =
    '<div class="line"><h2>Revise my mandate</h2><button>×</button></div><form class="stack"><label>Investment direction<textarea name="focus" required maxlength="700">' +
    esc(m.focus) +
    '</textarea></label><label>Required evidence<textarea name="proof" required maxlength="700">' +
    esc(m.proof) +
    '</textarea></label><label>Include tags<input name="tags" value="' +
    esc(m.tags.join(", ")) +
    '"></label><label>Exclude tags<input name="avoid" value="' +
    esc(m.avoid?.join(", ") || "") +
    '"></label><small>' +
    knownTags().join(" · ") +
    '</small><label>Target ticket · USD<input name="ticket" type="number" min="1" max="1000000000" value="' +
    (m.ticket || "") +
    '" placeholder="Optional"></label><button class="primary">Confirm & refresh matches</button><p class="error"></p></form>';
  document.body.append(dialog);
  dialog.querySelector("button").onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
  dialog.querySelector("form").onsubmit = async (e) => {
    e.preventDefault();
    let v = Object.fromEntries(new FormData(e.target));
    const tags = v.tags
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
      avoid = v.avoid
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
    if (
      [...tags, ...avoid].some((x) => !knownTags().includes(x)) ||
      tags.some((x) => avoid.includes(x))
    ) {
      dialog.querySelector(".error").textContent =
        "Use known tags and keep include/exclude distinct.";
      return;
    }
    e.target.querySelector("button").disabled = true;
    const before = picks().map((p) => p.name);
    s.judgments = tags.length ? [{text:v.focus.trim(),tags}] : [];
    Object.assign(s.profile, {
      focus: v.focus.trim(),
      proof: v.proof.trim(),
      tags,
      avoid,
      ticket: v.ticket ? Number(v.ticket) : null,
      confirmedAt: new Date().toISOString(),
    });
    s.mandateChanges = (s.mandateChanges || [])
      .concat({
        before,
        after: picks().map((p) => p.name),
        at: new Date().toISOString(),
      })
      .slice(-8);
    generate();
    await persist();
    dialog.close();
    render();
    requestBrief();
  };
}
function researchBoard() {
  const list=picks();
  const rows=list.map((p,i)=>`<article class="dealRow idea">
    <div class="dealLead"><small>${String(i+1).padStart(2,"0")}</small>${marketIdentity(p)}</div>
    <div class="dealMetric"><small>Disclosed MRR</small><b>${usd(p.mrr)}</b><small>${esc(p.date||"")}</small></div>
    <div class="dealActions"><button onclick="discuss('${esc(p.id)}')">Discuss</button><a href="/#company/${encodeURIComponent(p.id)}">Company ↗</a></div>
    <details class="dealWhy"><summary>Why this matches your judgment</summary>${testimony(p)}</details></article>`).join("");
  const report=s.report;
  const brief=report?.items?.length ? '<section class="briefStrip"><div><small>LP research</small><h2>Cash flow & growth outlook</h2><p>'+report.items.map(p=>esc(p.name)).join(" · ")+'</p></div><div class="tools"><button onclick="go(&quot;LP report&quot;)">Read report</button><a class="btn primary" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text='+encodeURIComponent(socialBlurb({items:report.items})).replace(/'/g,"%27")+'">Share on X ↗</a></div></section>' : "";
  return '<h2>Matched companies</h2><div class="dealRows">'+(rows||'<p>No matches for these preferences yet.</p>')+'</div>'+brief+publicationPanel()+memoryShelf();
}
function publicationPanel(){
 const last=s.socialDrafts?.[0];
 return '<section class="release"><label class="inlineCheck"><input id="autoSocial" type="checkbox" '+(s.autoSocial?'checked':'')+'> Automatically prepare social posts when my shortlist changes</label>'+(last?'<details><summary>Latest social draft</summary><p>'+esc(last.text)+'</p><a target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text='+encodeURIComponent(last.text)+'">Open in X ↗</a></details>':'')+'</section>';
}
function syncSocialDraft(){
 if(!s.autoSocial || !s.report?.items?.length)return;
 const text=socialBlurb({items:s.report.items});
 if(s.socialDrafts?.[0]?.text===text)return;
 s.socialDrafts=[{text,at:new Date().toISOString()},...(s.socialDrafts||[])].slice(0,10);
 return persist();
}
