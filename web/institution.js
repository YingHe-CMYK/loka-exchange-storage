const $ = (s) => document.querySelector(s),
  esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    ),
  usd = (n) => "$" + Math.round(n).toLocaleString("en-US");
let user = "",
  s = {},
  data = [],
  tab = "Matches",
  selected = new URLSearchParams(location.search).get("project") || "",
  mode = "register",
  embed = location.search.includes("embed"),
  draft = [],
  busy = false;
const prompts = [
  "What would you like to name your Twin?",
  "Which businesses do you want to back? Describe your mandate in your own words.",
  "What evidence do you need before you would invest?",
];
const investorTags = [
  "Healthcare",
  "Voice",
  "Enterprise",
  "Operations",
  "Sales",
  "Data",
  "Support",
  "Productivity",
  "Education",
  "Media",
  "Finance",
  "Developer tools",
];
async function api(path, body) {
  let r = await fetch(
    "/lab/" + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(user ? { "X-Loka-Account": user } : {}),
          },
          body: JSON.stringify(body),
        },
  );
  let j = await r.json();
  if (!r.ok) {
    const err = new Error(j.error || "Unable to save");
    err.status = r.status;
    throw err;
  }
  return j;
}
let writeQueue = Promise.resolve(),
  revision = 0,
  stored = {},
  lastLocal = {};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function persist() {
  const next = structuredClone(s);
  delete next.report;
  const previous = lastLocal;
  lastLocal = next;
  const keys = [
    ...new Set([...Object.keys(previous), ...Object.keys(next)]),
  ].filter((k) => !same(previous[k], next[k]));
  if (!keys.length) return writeQueue;
  const owner = user;
  const op = writeQueue
    .catch(() => {})
    .then(async () => {
      if (owner !== user) return;
      for (let attempt = 0; attempt < 3; attempt++) {
        const payload = { ...stored };
        for (const k of keys) {
          if (!same(stored[k], previous[k]) && !same(stored[k], next[k])) {
            if (["analysis", "paired"].includes(k)) continue;
            throw Error(
              "This part of your workspace changed in another window. Reload to review it before editing.",
            );
          }
          if (Object.hasOwn(next, k)) payload[k] = next[k];
          else delete payload[k];
        }
        try {
          const result = await api("save", { state: payload, revision });
          stored = payload;
          revision = result.revision;
          return;
        } catch (err) {
          if (err.status !== 409 || attempt === 2) throw err;
          const current = await api("me");
          if (current.email !== owner)
            throw Error("Your session changed. Sign in again.");
          revision = current.revision;
          stored = current.state;
          for (const k of Object.keys(stored))
            if (!keys.includes(k) && same(s[k], previous[k])) {
              s[k] = structuredClone(stored[k]);
              lastLocal[k] = structuredClone(stored[k]);
            }
        }
      }
    });
  writeQueue = op;
  await op;
}
function sh() {
  $("#drawer").hidden = false;
  $("#dot").setAttribute("aria-expanded", "true");
  chat();
  $("#drawer").scrollTop = 0;
}
function hide() {
  if (embed) {
    parent.postMessage("loka-close-twin", location.origin);
    return;
  }
  if(document.body.classList.contains("splitDesk") && innerWidth>850){$("#drawer").hidden=false;return;}
  $("#drawer").hidden = true;
  $("#dot").setAttribute("aria-expanded", "false");
}
$("#dot").onclick = sh;
$("#close").onclick = hide;
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") hide();
});
function allAssets() {
  return data.concat(roundIndex);
}
function shortlistPool() {
  if (!s.profile) return [];
  const pool =
    roundScope === "open" ? roundIndex.filter((p) => p.remaining > 0) : data;
  return pool.filter(
    (p) =>
      !p.tags.some((t) => (s.profile.avoid || []).includes(t)) &&
      !s.notes.some((n) => n.id === p.id && !n.positive),
  );
}
function rankingSignature() {
  return JSON.stringify([
    roundScope,
    s.profile?.focus,
    s.profile?.tags,
    s.profile?.avoid,
    s.labels,
    s.notes?.map((n) => [n.id, n.reason, n.reuse, n.positive, n.tag]),
    shortlistPool().map((p) => [p.id, p.desc]),
  ]);
}
function picks() {
  const verified =
    s.paired?.signature === rankingSignature() ? s.paired.pairs : {};
  return shortlistPool()
    .map((p) => {
      const pair = verified[p.id];
      const notes = s.notes.filter(
          (n) => n.reuse && projectLabels(p).includes(n.tag),
        ),
        judgments = (s.judgments || []).filter(j=>j.tags.some(t=>p.tags.includes(t))),
        match = p.tags.filter((t) => s.profile.tags.includes(t));
      return {
        ...p,
        match, judgments,
        notes,
        pair,
        score:
          (pair ? (pair.direction === "relevant" ? 5 : -5) : 0) +
          match.length * 3 +
          notes.reduce((a, n) => a + (n.positive ? 2 : -2), 0),
        ticketFits: !p.round || p.remaining >= s.profile.ticket,
      };
    })
    .filter((p) => p.score > 0 && (!s.judgments?.length || p.judgments.length))
    .sort(
      (a, b) =>
        Number(b.ticketFits) - Number(a.ticketFits) ||
        b.score - a.score ||
        b.mrr - a.mrr ||
        a.name.localeCompare(b.name),
    )
    .slice(0, 3);
}
function generate() {
  const items = picks().map((p) => {
    const inputs = s.companyAssumptions?.[p.id] || s.assume;
    const scenarios = projectScenarios(p, inputs);
    return {
      ...p,
      rev: scenarios.base.rev,
      total: scenarios.base.total,
      inputs,
      scenarios,
    };
  });
  const activity = {
    reviews: s.notes.length,
    interests: s.intents.length,
    requests: positions.length,
  };
  const revision = JSON.stringify([
    s.profile,
    items.map((p) => [p.id, p.mrr, p.date, p.inputs]),
    activity,
  ]);
  const created =
    s.report?.revision === revision
      ? s.report.created
      : new Date().toISOString();
  s.report = {
    created,
    revision,
    manager: s.twinName ? user : s.profile.name,
    mandate: s.profile.focus,
    evidence: s.profile.proof,
    assume: { ...s.assume },
    activity,
    items,
  };
}
let signInEmail = "", inboxCode = "";
function auth() {
  const controls = signInEmail
    ? '<p>Enter the six-digit code for ' + esc(signInEmail) + '.</p>' +
      (inboxCode ? '<p class="notice">Local test inbox · <strong>' + esc(inboxCode) + '</strong></p>' : '') +
      '<label>Verification code<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label><button class="primary">Verify & continue</button><button type="button" data-back>Change email</button>'
    : '<label>Email address<input type="email" name="email" autocomplete="email" required></label><button class="primary">Send email code</button><button type="button" data-preview>Try a local test inbox</button><button type="button" data-existing>Try an account with a Twin</button>';
  return '<form id="auth" class="stack"><h2>Continue with email</h2>'+controls+'<p class="error" role="alert" id="authErr"></p></form>';
}
function installAuth() {
  const f = $("#auth");
  if (!f) return;
  async function submit(preview) {
    const buttons = [...f.querySelectorAll("button")];
    buttons.forEach(b=>b.disabled=true);
    try {
      if (!signInEmail) {
        const result = await api(preview ? "email/preview" : "email/send", {email:f.elements.email.value,existingTwin:preview==="existing"});
        signInEmail=result.email; inboxCode=result.previewCode || "";
        render(); if (embed) chat();
        $("#auth input")?.focus();
      } else {
        await api("email/verify",{email:signInEmail,code:f.elements.code.value});
        signInEmail=""; inboxCode="";
        if(embed) parent.postMessage("loka-identity-changed",location.origin);
        await init();
      }
    } catch(err){f.querySelector(".error").textContent=err.message;}
    finally{buttons.forEach(b=>b.disabled=false);}
  }
  f.onsubmit=e=>{e.preventDefault();submit(false)};
  if(f.querySelector("[data-preview]")) f.querySelector("[data-preview]").onclick=()=>submit(true);
  if(f.querySelector("[data-existing]")) f.querySelector("[data-existing]").onclick=()=>submit("existing");
  if(f.querySelector("[data-back]")) f.querySelector("[data-back]").onclick=()=>{signInEmail="";inboxCode="";render();if(embed)chat()};
}
function chat() {
  let el = $("#chat");
  if (!user) {
    el.innerHTML = embed
      ? auth()
      : '<p class="message">Create an investor account to keep your Twin and research together.</p><button onclick="hide();document.querySelector(\'#auth input\')?.focus()">Go to registration</button>';
    installAuth();
    return;
  }
  if (!s.twinAccess || s.twinAccess==="select") {el.innerHTML='<a href="/institution.html" target="_top">Choose Twin access on the main page</a>';return;}
  if (!s.profile) {
    onboarding();
    return;
  }
  projectChat();
}
function why(p) {
  return [
    p.match.length
      ? "Mandate match: " + p.match.join(", ")
      : p.pair?.direction === "relevant"
        ? "Matches a cited part of your mandate"
        : "Matches a prior project judgment",
    ...p.notes.map(
      (n) =>
        (n.positive ? "Retained" : "Downweighted") +
        " by your judgment on " +
        (allAssets().find((x) => x.id === n.id)?.name || n.id),
    ),
  ].join(" · ");
}
function discuss(id) {
  selected = id;
  projectReply = null;
  sh();
}
function interest(id) {
  selected = id;
  tab = "Investment desk";
  render();
}
function desk() {
  let p = data.find((x) => x.id === selected) || data[0];
  return (
    '<section class="panel stack sheet"><h2>Institutional investment desk</h2><label>Project<select id="choice">' +
    data
      .map(
        (x) =>
          '<option value="' +
          x.id +
          '" ' +
          (x.id === p.id ? "selected" : "") +
          ">" +
          esc(x.name) +
          "</option>",
      )
      .join("") +
    '</select></label><p class="notice">This company has no confirmed open round in the research snapshot. Record a private interest or choose an open local round to subscribe.</p><form id="interestform"><label>Indicative amount · USD<input type="number" min="1" step="1" required name="amount" value="' +
    (s.profile.ticket || "") +
    '"></label><label>Conditions before commitment<textarea name="conditions" required>' +
    esc(s.profile.proof) +
    '</textarea></label><button class="primary">Record investment interest</button></form><div class="notice">To submit a subscription on an open round, <button type="button" onclick="tab=\'Matches\';flipScope(\'open\')">view eligible demo rounds</button>.</div><h3>My investment records</h3>' +
    (s.practice
      ? "<p>Sample Agent Co. · " + s.practice + " practice shares · paid $0</p>"
      : "") +
    s.intents
      .map(
        (i) =>
          '<div class="item">' +
          esc(i.name) +
          " · " +
          usd(i.amount) +
          " indicative<br><small>" +
          esc(i.conditions) +
          " · Recorded privately</small></div>",
      )
      .join("") +
    "</section>"
  );
}
function render() {
  let el = $("#view");
  const split = !!(user && !embed && s.profile && s.twinAccess==="ready");
  const entering = split && !document.body.classList.contains("splitDesk");
  document.body.classList.toggle("splitDesk",split);
  if(entering){$("#drawer").hidden=innerWidth<=850; chat();}
  const twinName = s.twinName || "My Twin";
  $("#drawer h2").textContent=twinName;
  $("#dot").lastChild.textContent=" "+twinName;
  $("#account").textContent = user ? "Sign out" : "Register / sign in";
  $("#account").onclick = async () => {
    if (user) {
      await writeQueue.catch(() => {});
      await api("logout", {});
      if (embed) parent.postMessage("loka-identity-changed", location.origin);
      draft = [];
      proposed = null;
      projectReply = null;
      reportRun = "";
      await init();
    } else if (!embed) $("#auth input")?.focus();
  };
  if (!user) {
    el.innerHTML = embed ? "" : landing();
    installAuth();
    return;
  }
  if (!s.twinAccess) {consentHome(el);return;}
  if(s.twinAccess==="select"){selectHome(el);return;}
  if (!s.profile) {
    el.innerHTML =
      '<section class="hero stack"><span class="orb"></span><h1>Create your investment Twin</h1><p>Your fund, mandate and evidence requirements form its first brief.</p><button onclick="sh()">Continue conversation</button></section>';
    return;
  }
  el.innerHTML =
    '<section class="deskHeading"><div><small>Institutional investing</small><h1>Deal workspace</h1></div><a href="/">All listings ↗</a></section><details class="mandateStrip"><summary>Investment preferences · '+esc(s.profile.tags.join(" / ") || "Your mandate")+'</summary><p>'+esc(s.profile.focus)+'</p><button onclick="editMandate()">Edit preferences</button></details><div class="tabs">' +
    ["Matches", "LP report", "Investment desk"]
      .map(
        (k) =>
          '<button aria-current="' +
          (tab === k) +
          '" onclick="go(\'' +
          k +
          "')\">" +
          (k==="Matches"?"Deal listings":k==="LP report"?"Research report":"Allocations") +
          "</button>",
      )
      .join("") +
    "</div>" +
    (tab === "Matches"
      ? '<div class="tools scope"><button aria-pressed="' +
        (roundScope === "research") +
        '" onclick="flipScope(\'research\')">Research universe</button><button aria-pressed="' +
        (roundScope === "open") +
        '" onclick="flipScope(\'open\')">Open demo rounds</button></div>' +
        (roundScope === "open" ? roundPanel() : researchBoard())
      : tab === "LP report"
        ? reportPage()
        : desk() + localPositions());
  if ($("#autoSocial")) $("#autoSocial").onchange=async e=>{s.autoSocial=e.target.checked;await syncSocialDraft();await persist();render();};
  if(s.autoSocial)syncSocialDraft();
  if ($("#modelslot")) {
    updateModel($("#modelslot"));
    wireLPNotes();
    document.querySelectorAll("[data-plot-for]").forEach((el) => {
      const p = s.report.items.find((x) => x.id === el.dataset.plotFor);
      if (p) el.replaceChildren(scenarioPlot(p));
    });
    document
      .querySelectorAll("[data-scenario-id]")
      .forEach((el) => updateModel(el, el.dataset.scenarioId));
  }
  if ($("#choice")) $("#choice").onchange = (e) => interest(e.target.value);
  if ($("#interestform"))
    $("#interestform").onsubmit = async (e) => {
      e.preventDefault();
      let f = new FormData(e.target);
      let p = data.find((x) => x.id === $("#choice").value);
      s.intents = s.intents.filter((i) => i.name !== p.name);
      s.intents.unshift({
        name: p.name,
        amount: Number(f.get("amount")),
        conditions: f.get("conditions"),
      });
      await persist();
      render();
    };
}
async function go(k) {
  tab = k;
  if (s.profile) generate();
  render();
  if (k === "LP report") requestBrief();
  if (k === "Investment desk") {
    await syncRounds();
    const list = document.querySelector("#local-positions");
    if (tab === k && list) list.outerHTML = localPositions();
  }
}
async function init() {
  data = await (await fetch("/lab/research-projects")).json();
  let a = await api("me");
  availableTwin=null;
  user = a.email || "";
  s = a.state || {};
  stored = structuredClone(s);
  lastLocal = structuredClone(s);
  revision = a.revision || 0;
  roundScope = s.universe || "research";
  await syncRounds();
  if (s.profile) {
    s.assume.band ??= 5;
    generate();
  }
  draft = s.onboarding || [];
  if (user && !s.profile && draft.length === 3 && !proposed && !reading)
    readMandate();
  render();
  if(embed || (user && s.twinAccess==="create" && !s.profile)) sh(); else hide();
  if (user && s.profile) requestBrief();
}
if (embed) document.body.classList.add("compact");
window.addEventListener("message", (e) => {
  if (
    !embed ||
    e.source !== parent ||
    e.origin !== location.origin ||
    e.data?.type !== "loka-project"
  )
    return;
  selected = e.data.id;
  projectReply = null;
  if (user && s.profile) chat();
});
window.addEventListener("unhandledrejection", (e) => {
  let p = document.createElement("p");
  p.className = "error";
  p.textContent =
    e.reason?.message || "Unable to save this update. Reload and try again.";
  ($("#drawer").hidden ? $("#view") : $("#chat")).prepend(p);
});
init();
