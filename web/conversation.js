let proposed = null,
  reading = false,
  projectReply = null,
  reportRun = "";
const knownTags = () => investorTags;
function visibleEvidence() {
  if (!proposed) return "";
  return (
    "<details><summary>How the Twin read my mandate</summary>" +
    [
      ...proposed.preferred.map((x) => ({ ...x, kind: "Include" })),
      ...proposed.excluded.map((x) => ({ ...x, kind: "Exclude" })),
    ]
      .map(
        (x) =>
          "<p><b>" +
          x.kind +
          " · " +
          esc(x.tag) +
          "</b><br>“" +
          esc(x.evidence) +
          "”</p>",
      )
      .join("") +
    (proposed.unresolved
      ? '<p class="note">' + esc(proposed.unresolved) + "</p>"
      : "") +
    "</details>"
  );
}
async function readMandate() {
  if (reading) return;
  reading = true;
  try {
    proposed = await api("twin/mandate", { focus: draft[1], proof: draft[2] });
  } catch {
    proposed = {
      preferred: [],
      excluded: [],
      unresolved: "Choose tags manually or retry the local model.",
      engine: "Manual review",
    };
  } finally {
    reading = false;
    busy = false;
    if (user && !s.profile) {
      chat();
      window.twinTone("reply");
    }
  }
}
function onboarding() {
  const el = $("#chat"),
    step = draft.length;
  el.innerHTML =
    '<div class="message">I’ll use your own mandate to shortlist projects. You decide what I remember.</div>' +
    draft.filter(Boolean)
      .map(
        (x, i) =>
          '<div class="turn"><small>Twin</small><p>' +
          prompts[i] +
          '</p><p class="message mine">' +
          esc(x) +
          "</p></div>",
      )
      .join("") +
    (step < 3
      ? (step === 1
        ? '<form id="reply" class="stack"><h3>Choose one investment document</h3><p>Have a fund mandate? Upload it so I can identify your sectors, investment size and exclusions.</p><p>If you invest individually, choose a decision memo or meeting note that records why you backed or passed on a company.</p><label>Select your document<input required id="mandateFile" type="file" accept=".txt,.md,.eml,.ics"></label><small>TXT, Markdown, plain-text email or a single calendar event with notes · 30 KB max.</small><p id="fileStatus" role="status"></p><details hidden id="excerpt"><summary>Review the text to share</summary><p></p></details><button class="primary" disabled>Use this document</button></form>'
        : '<form id="reply" class="stack"><label>'+prompts[step]+'<textarea required maxlength="'+(step===0?50:6000)+'"></textarea></label><button class="primary">Continue</button></form>')
      : reading
        ? '<div class="notice" role="status">Reading the mandate on this device…</div>'
        : '<form id="confirm" class="stack"><h3>Approve your investment mandate</h3><details><summary>Review your original words</summary><p>' + esc(draft[1]) + '</p><p>' + esc(draft[2]) + '</p></details>' +
          visibleEvidence() +
          (["Manual review","Direct terms"].includes(proposed?.engine)
            ? '<button id="retryReading" type="button">Retry Twin interpretation</button>'
            : "") +
          '<label>Include tags (optional)<input id="tags" value="' +
          esc((proposed?.preferred || []).map((x) => x.tag).join(", ")) +
          '" placeholder="Healthcare, Voice"></label><label>Exclude tags<input id="avoid" value="' +
          esc((proposed?.excluded || []).map((x) => x.tag).join(", ")) +
          '" placeholder="Optional"></label><small>' +
          knownTags().join(" · ") +
          '</small><label>Target ticket · USD<input name="ticket" id="ticket" type="number" min="1" max="1000000000" step="1" value="' +
          (proposed?.ticket || "") +
          '" placeholder="Optional"></label><button class="primary">Show my matched projects</button> <button type="button" id="redo">Revise my answers</button><p id="confirmErr" class="error"></p></form>');
  if (step < 3) {
    const f = $("#reply");
    const fileInput = f.querySelector("#mandateFile");
    let passage="";
    if (fileInput) fileInput.onchange=async()=>{
      const file=fileInput.files[0], status=f.querySelector("#fileStatus");
      passage="";
      f.querySelector("button").disabled=true;
      f.querySelector("#excerpt").hidden=true;
      status.textContent="";
      if (!file) return;
      if (file.size>30000 || !/\.(txt|md|eml|ics)$/i.test(file.name)) {status.textContent="Choose a TXT, Markdown, plain-text email or single calendar event under 30 KB.";return;}
      try {
        const raw=await file.text();
        const text=/\.(eml|ics)$/i.test(file.name) ? exportPassage(file.name,raw) : raw.trim();
        if(!text || text.length>6000){status.textContent="Use up to 6,000 characters of investment criteria.";return;}
        if(fileInput.files[0]!==file)return;
        passage=text;
        f.querySelector("#excerpt p").textContent=text;
        f.querySelector("#excerpt").hidden=false;
        f.querySelector("button").disabled=false;
        status.textContent=file.name+" is ready. Only the reviewed text will be used.";
      } catch(error) {status.textContent="Could not read a written note in this file. Choose a plain-text investment memo instead.";}
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      const words = fileInput ? passage : f.querySelector("textarea").value.trim();
      if (!words) return;
      busy = true;
      f.querySelector("button").disabled = true;
      if(fileInput) fileInput.disabled=true; else f.querySelector("textarea").readOnly=true;
      try {
        if (step === 0) {s.twinName=words; $("#drawer h2").textContent=words; $("#dot").lastChild.textContent=" "+words;}
        draft.push(words);
        if(fileInput){s.mandateDocument=fileInput.files[0].name; draft.push("");}
        s.onboarding = [...draft];
        await persist();
        if (draft.length === 3) {
          const task = readMandate();
          chat();
          await task;
        } else {
          chat();
          window.twinTone("reply");
        }
      } finally {
        busy = false;
      }
    };
    return;
  }
  if (reading) return;
  if ($("#retryReading"))
    $("#retryReading").onclick = () => {
      proposed = null;
      readMandate();
      chat();
    };
  $("#redo").onclick = async () => {
    draft = [];
    s.onboarding = [];
    delete s.mandateDocument;
    proposed = null;
    await persist();
    chat();
  };
  $("#confirm").onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const parse = (x) => [
      ...new Set(
        x
          .split(",")
          .map(
            (v) =>
              knownTags().find(
                (k) => k.toLowerCase() === v.trim().toLowerCase(),
              ) || v.trim(),
          )
          .filter(Boolean),
      ),
    ];
    const tags = parse($("#tags").value),
      avoid = parse($("#avoid").value);
    if (
      [...tags, ...avoid].some((t) => !knownTags().includes(t)) ||
      tags.some((t) => avoid.includes(t))
    ) {
      $("#confirmErr").textContent =
        "Use the listed tags and keep included and excluded tags distinct.";
      return;
    }
    busy = true;
    e.target.querySelector("button").disabled = true;
    try {
      s.profile = {
        name: draft[0],
        focus: draft[1],
        proof: draft[2],
        tags,
        avoid,
        ticket: $("#ticket").value ? Number($("#ticket").value) : null,
        confirmedAt: new Date().toISOString(),
      };
      s.twinAccess="ready";
      s.judgments=tags.length?[{text:draft[1],tags}]:[];
      s.assume = { g: 0, band: 5, c: 40, f: 10000, w: 0 };
      s.notes = [];
      s.intents = [];
      s.thread = [];
      generate();
      await persist();
      render();
      chat();
      if (!embed) hide();
      requestBrief();
    } finally {
      busy = false;
    }
  };
}
const additionalCompanies = new Map();
async function projectChat() {
  const requested = selected;
  const choices = allAssets().concat(Array.from(additionalCompanies.values()));
  if (requested && !choices.some((p) => p.id === requested)) {
    const el = $("#chat");
    el.textContent = "Loading company…";
    try {
      const company = await api("company/" + encodeURIComponent(requested));
      if (selected !== requested) return;
      additionalCompanies.set(company.id, company);
      return projectChat();
    } catch {
      if (selected === requested) {
        el.textContent = "This project could not be loaded. ";
        const button = document.createElement("button");
        button.textContent = "Open my shortlist";
        button.onclick = () => {
          selected = "";
          projectChat();
        };
        el.append(button);
      }
      return;
    }
  }
  const selectedProject =
    choices.find((p) => p.id === selected) || picks()[0] || data[0];
  selected = selectedProject.id;
  const p = selectedProject;
  const el = $("#chat");
  el.innerHTML =
    "<details><summary>" +
    esc(s.profile.name) +
    " · confirmed mandate</summary><p>" +
    esc(s.profile.focus) +
    '</p><p class="note">Includes ' +
    esc(s.profile.tags.join(", ")) +
    " · Excludes " +
    esc((s.profile.avoid || []).join(", ") || "none") +
    '</p></details><label>Project<select id="asset">' +
    choices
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
    '</select></label><div class="facts"><div><small>Disclosed MRR</small><b>' +
    (p.mrr == null ? "Undisclosed" : usd(p.mrr)) +
    "</b></div><div><small>As of</small><b>" +
    esc(p.date || "No disclosure") +
    "</b></div></div>" +
    labelEditor(p) +
    (s.thread || [])
      .filter((x) => x.id === p.id)
      .slice(-4)
      .map(
        (x) =>
          '<p class="message mine">' +
          esc(x.words) +
          '</p><p class="message">' +
          esc(x.answer) +
          "</p>",
      )
      .join("") +
    '<form id="askTwin" class="stack"><label>Discuss this project<textarea required id="words" maxlength="650" placeholder="What evidence is missing? What would make you pass?"></textarea></label><button class="primary">Ask my Twin</button><p id="askStatus" role="status"></p></form>' +
    (projectReply?.id === p.id
      ? '<form id="memo" class="stack"><div class="notice"><b>Proposed next question</b><p>' +
        esc(projectReply.question) +
        '</p></div><label>What I want my Twin to remember<textarea id="judgmentText" required maxlength="650">' +
        esc(projectReply.words) +
        '</textarea></label><button type="button" id="suggestMemory">Draft from my words</button><small id="memoryStatus" role="status"></small><label>My decision<select id="decision"><option>Keep researching</option><option>Pass</option></select></label><label>Save for similar projects<select id="scope">' +
        ["This project only", ...projectLabels(p)]
          .map(
            (t) =>
              "<option " +
              (t === projectReply.tag ? "selected" : "") +
              ">" +
              esc(t) +
              "</option>",
          )
          .join("") +
        "</select></label><small>Only this confirmed choice changes your shortlist. Your conversation stays private.</small><button>Save judgment to Twin</button></form>"
      : "") +
    '<p class="tools"><a href="/institution.html" target="' +
    (embed ? "_top" : "_self") +
    '">Institutional workspace ↗</a></p>';
  wireProjectLabels(p);
  $("#asset").onchange = (e) => {
    selected = e.target.value;
    projectReply = null;
    chat();
  };
  $("#askTwin").onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const words = $("#words").value.trim();
    if (!words) return;
    busy = true;
    const submit = e.target.querySelector("button");
    submit.disabled = true;
    $("#askStatus").textContent = "Reviewing your mandate and this disclosure…";
    window.twinTone("reading");
    const prior = (s.thread || [])
      .filter((x) => x.id === p.id)
      .map((x) => ({ investor: x.words, twin: x.answer }));
    try {
      const reply = await api("twin/discuss", { id: p.id, words, prior });
      projectReply = { ...reply, id: p.id, words };
      (s.thread ??= []).push({
        id: p.id,
        words,
        answer: reply.answer,
        at: new Date().toISOString(),
      });
      await persist();
      chat();
      window.twinTone("reply");
    } catch (e) {
      $("#askStatus").textContent = e.message;
      submit.disabled = false;
    } finally {
      busy = false;
    }
  };
  if ($("#suggestMemory"))
    $("#suggestMemory").onclick = async (e) => {
      const button = e.currentTarget;
      button.disabled = true;
      const owner = user,
        target = selected;
      $("#memoryStatus").textContent = "Reading the selected passage…";
      try {
        const result = await api("twin/impression", {
          words: projectReply.words,
        });
        if (user !== owner || selected !== target || !$("#judgmentText"))
          return;
        $("#judgmentText").value = result.impression;
        $("#memoryStatus").textContent =
          "LokaChat’s interpretation. Edit the wording before saving.";
      } catch {
        if ($("#memoryStatus"))
          $("#memoryStatus").textContent =
            "Use your original words or edit the judgment yourself.";
      } finally {
        button.disabled = false;
      }
    };
  if ($("#memo"))
    $("#memo").onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      busy = true;
      e.target.querySelector("button:not([type=button])").disabled = true;
      try {
        const tag = $("#scope").value;
        const judgment = {
          id: p.id,
          tag,
          reason: $("#judgmentText").value.trim(),
          source: projectReply.words,
          question: projectReply.question,
          positive: $("#decision").selectedIndex === 0,
          reuse: tag !== "This project only",
          at: new Date().toISOString(),
        };
        s.notes = s.notes.filter((n) => !(n.id === p.id && n.tag === tag));
        s.notes.unshift(judgment);
        projectReply = null;
        generate();
        await persist();
        render();
        chat();
        $("#chat").insertAdjacentHTML(
          "afterbegin",
          '<p class="notice">Judgment saved. Your shortlist and LP draft reflect it.</p>',
        );
        window.twinTone("revised");
        requestBrief();
      } finally {
        busy = false;
      }
    };
}
let pendingPairs = "";
async function resolvePairs() {
  if (!s.profile || !user) return;
  const signature = rankingSignature();
  if (s.paired?.signature === signature || pendingPairs === signature) return;
  const owner = user,
    ids = shortlistPool().map((p) => p.id);
  if (!ids.length) return;
  pendingPairs = signature;
  try {
    const reply = await api("twin/match", { ids });
    if (user !== owner || signature !== rankingSignature()) return;
    s.paired = { signature, pairs: reply.pairs, engine: reply.engine };
    generate();
    await persist();
    if (
      tab === "Matches" &&
      !document.querySelector("dialog[open]") &&
      $("#drawer").hidden
    )
      render();
  } catch {
    /* Mandate ranking remains usable if local inference is unavailable. */
  } finally {
    if (pendingPairs === signature) pendingPairs = "";
  }
}
async function requestBrief() {
  await resolvePairs();
  if (!s.profile || !user) return;
  const ids = picks().map((x) => x.id);
  if (!ids.length) return;
  const sig = JSON.stringify([s.profile.focus, s.profile.proof, ids]);
  if (s.analysis?.sig === sig || reportRun === sig) return;
  reportRun = sig;
  const owner = user;
  try {
    const res = await api("twin/research", {
      ids,
      focus: s.profile.focus,
      proof: s.profile.proof,
    });
    if (
      user !== owner ||
      sig !==
        JSON.stringify([
          s.profile?.focus,
          s.profile?.proof,
          picks().map((x) => x.id),
        ])
    )
      return;
    s.analysis = { sig, briefs: res.briefs, engine: res.engine };
    await persist();
    if (
      tab === "LP report" &&
      !document.querySelector(
        "#modelslot details[open],.projectModel details[open],.lp-note[open]",
      ) &&
      !$("#sharebox textarea") &&
      !document.activeElement?.closest("#modelslot")
    )
      render();
  } catch {
    if (user === owner && tab === "LP report" && $("#analysisStatus"))
      $("#analysisStatus").textContent =
        "Local commentary unavailable. The sourced scenario report is ready.";
  } finally {
    if (reportRun === sig) reportRun = "";
  }
}
