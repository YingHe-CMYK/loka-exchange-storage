// Reuse the exchange's existing request and Portfolio records in the local demo.
let roundIndex = [],
  positions = [],
  roundScope = "research";
async function syncRounds() {
  const res = await fetch("/lab/open-projects");
  if (!res.ok) throw Error("Could not load open rounds");
  roundIndex = (await res.json()).projects;
  if (!user) positions = [];
  if (user) {
    const response = await fetch("/api/rounds/mine");
    if (response.ok) positions = (await response.json()).requests || [];
  }
}
function activityLabel(p) {
  const position = positions.find((x) => x.round_id === p.id);
  if (position)
    return position.received
      ? "Payment verified locally"
      : position.confirmed
        ? "Allocation confirmed locally"
        : "Subscription requested locally";
  if (s.intents.some((n) => n.name === p.name)) return "Interest recorded";
  return s.notes.some((n) => n.id === p.id)
    ? "Manager reviewed"
    : "Twin shortlist";
}
function roundPanel() {
  const list = picks();
  return (
    '<div class="line sectionTitle"><div><h2>Your top open rounds</h2><p class="note">Eligible ticket sizes first, then mandate fit. Sample issuers are labeled.</p></div><button onclick="go(\'LP report\')">View round brief ↗</button></div>' +
    (list.length
      ? '<div class="ideaGrid">' + list.map(matchCard).join("") + "</div>"
      : '<p class="notice">No local rounds currently match your mandate. <a href="/#cashflow-market">Browse all open rounds ↗</a></p>') +
    mandateView()
  );
}
async function openOrder(id) {
  const res = await fetch("/api/rounds/" + encodeURIComponent(id));
  const detail = await res.json();
  if (!res.ok) throw Error(detail.error);
  const r = detail.round,
    mine = detail.mine,
    root = document.createElement("dialog");
  root.className = "orderDialog";
  root.innerHTML =
    '<div class="line"><h2>Review subscription</h2><button aria-label="Close">×</button></div><h3>' +
    esc(r.name) +
    '</h3><span class="tag">Local demo · no money moves</span><div class="item line"><span>Round valuation</span><b>' +
    usd(r.valuation) +
    '</b></div><div class="item line"><span>Available allocation</span><b>' +
    usd(r.available) +
    '</b></div><p class="note">An application reserves no shares. The issuer confirms allocation; cash received is tracked separately.</p>' +
    (mine
      ? '<p class="notice">You requested ' +
        usd(mine.amount) +
        ". Confirmed " +
        usd(mine.confirmed) +
        ".</p>"
      : '<form class="stack"><label>Requested investment · USD<input name="amount" type="number" min="1" max="' +
        r.available +
        '" step="1" required value="' +
        (s.profile.ticket ? Math.min(s.profile.ticket, r.available) : "") +
        '"></label><label>Condition or question<textarea name="question" maxlength="300">' +
        esc(s.profile.proof.slice(0, 300)) +
        '</textarea></label><button class="primary">Submit subscription request</button></form>') +
    '<p class="result" role="status"></p><a href="/#portfolio">View in exchange Portfolio ↗</a>';
  document.body.append(root);
  root.querySelector("button").onclick = () => root.close();
  root.onclose = () => root.remove();
  root.showModal();
  const f = root.querySelector("form");
  if (!f) return;
  f.onsubmit = async (e) => {
    e.preventDefault();
    const submit = f.querySelector("button");
    submit.disabled = true;
    let input = new FormData(f);
    try {
      const result = await fetch(
        "/api/rounds/" + encodeURIComponent(id) + "/apply",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Loka-Account": user,
          },
          body: JSON.stringify({
            amount: Number(input.get("amount")),
            question: input.get("question"),
          }),
        },
      );
      const j = await result.json();
      if (!result.ok) throw Error(j.error);
      f.remove();
      root.querySelector(".result").textContent =
        "Request recorded. Awaiting issuer allocation. Your Portfolio now shows requested, allocated and received separately.";
      await syncRounds();
    } catch (err) {
      root.querySelector(".result").textContent = err.message;
      submit.disabled = false;
    }
  };
}
async function flipScope(value) {
  await syncRounds();
  roundScope = value;
  s.universe = value;
  generate();
  await persist();
  render();
  requestBrief();
}
function localPositions() {
  return (
    '<section id="local-positions" class="panel stack sheet"><div class="line"><h2>My subscription requests</h2><a href="/#portfolio">Exchange Portfolio ↗</a></div>' +
    (!positions.length
      ? "<p>No local subscription requests yet.</p>"
      : positions
          .map(
            (p) =>
              '<div class="item"><h3>' +
              esc(p.name) +
              "</h3><p>Requested " +
              usd(p.amount) +
              " · Allocated " +
              usd(p.confirmed) +
              " · Received " +
              usd(p.received) +
              "</p></div>",
          )
          .join("")) +
    "</section>"
  );
}
