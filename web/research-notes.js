// A manager chooses separately what their Twin remembers and what an LP may read.
function memoryShelf() {
  const notes = s.notes || [];
  if (!notes.length) return "";
  return (
    '<section class="panel"><h2>What my Twin remembers</h2>' +
    notes
      .map((n, i) => {
        const project = allAssets().find((p) => p.id === n.id);
        return (
          '<div class="item"><div class="line"><b>' +
          esc(project?.name || n.id) +
          "</b><small>" +
          esc(n.at?.slice(0, 10)) +
          "</small></div><p>" +
          esc(n.reason) +
          "</p><small>" +
          esc(n.positive ? "Continue research" : "Pass") +
          " · " +
          esc(n.reuse ? "Apply to " + n.tag : "This company only") +
          '</small> <button onclick="editJudgment(' +
          i +
          ')">Edit judgment</button></div>'
        );
      })
      .join("") +
    "</section>"
  );
}
function editJudgment(index) {
  const n = s.notes[index];
  if (!n) return;
  const dialog = document.createElement("dialog");
  dialog.className = "orderDialog";
  const tags = [
    ...new Set([
      ...(allAssets().find((p) => p.id === n.id)?.tags || []),
      ...privateLabels(n.id),
      n.tag,
    ]),
  ].filter((t) => t !== "This project only");
  dialog.innerHTML =
    '<div class="line"><h2>Edit private judgment</h2><button aria-label="Close">×</button></div><form class="stack"><label>Reason<textarea name="reason" required maxlength="650">' +
    esc(n.reason) +
    '</textarea></label><label>Decision<select name="decision"><option>Continue research</option><option>Pass</option></select></label><label>Apply to<select name="scope">' +
    ["This company only", ...new Set(tags)]
      .map((t) => "<option>" + esc(t) + "</option>")
      .join("") +
    '</select></label><button class="primary">Save changes</button><button type="button" data-remove>Remove judgment</button></form>';
  document.body.append(dialog);
  const f = dialog.querySelector("form");
  f.elements.decision.selectedIndex = n.positive ? 0 : 1;
  f.elements.scope.value = n.reuse ? n.tag : "This company only";
  dialog.querySelector("[aria-label=Close]").onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  const finish = async () => {
    generate();
    await persist();
    dialog.close();
    render();
    requestBrief();
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    n.reason = f.elements.reason.value.trim();
    n.positive = f.elements.decision.selectedIndex === 0;
    n.reuse = f.elements.scope.selectedIndex > 0;
    n.tag = n.reuse ? f.elements.scope.value : "This project only";
    n.at = new Date().toISOString();
    await finish();
  };
  f.querySelector("[data-remove]").onclick = async () => {
    s.notes.splice(index, 1);
    await finish();
  };
  dialog.showModal();
}
function lpNoteForm(p) {
  const saved = s.lpNotes?.[p.id] || "";
  return (
    '<details class="lp-note"><summary>' +
    (saved ? "Edit LP note" : "Add a note for LPs") +
    '</summary><form class="stack" data-note-for="' +
    esc(p.id) +
    '"><label>Manager commentary<textarea name="words" maxlength="600" placeholder="What did you review? What are you waiting for?">' +
    esc(saved) +
    "</textarea></label><small>This note can be included in an LP edition. Private Twin conversations stay in your workspace.</small><button>Save LP note</button></form></details>"
  );
}
function wireLPNotes() {
  document.querySelectorAll("[data-note-for]").forEach(
    (f) =>
      (f.onsubmit = async (e) => {
        e.preventDefault();
        const words = f.elements.words.value.trim();
        s.lpNotes ??= {};
        if (words) s.lpNotes[f.dataset.noteFor] = words;
        else delete s.lpNotes[f.dataset.noteFor];
        await persist();
        render();
      }),
  );
}

function privateLabels(id) {
  return s.labels?.[id] || [];
}
function projectLabels(p) {
  return [...new Set([...p.tags, ...privateLabels(p.id)])];
}
function labelEditor(p) {
  const labels = privateLabels(p.id);
  return (
    '<details class="projectLabels"><summary>My project tags' +
    (labels.length ? " · " + esc(labels.join(" / ")) : "") +
    '</summary><form id="labelsForm" class="stack"><label>Private tags<input name="labels" maxlength="245" placeholder="Usage pricing, high service cost" value="' +
    esc(labels.join(", ")) +
    '"></label><small>Separate tags with commas. They stay with this company in your workspace.</small><button>Save project tags</button><p role="status"></p></form></details>'
  );
}
function wireProjectLabels(p) {
  const form = document.querySelector("#labelsForm");
  if (!form) return;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const labels = [
      ...new Set(
        form.elements.labels.value
          .normalize("NFKC")
          .split(/[,，]/u)
          .map((x) => x.trim().toLowerCase())
          .filter(Boolean),
      ),
    ];
    if (labels.length > 8 || labels.some((x) => x.length > 30)) {
      form.querySelector("[role=status]").textContent =
        "Use up to eight tags, each up to 30 characters.";
      return;
    }
    s.labels ??= {};
    if (labels.length) s.labels[p.id] = labels;
    else delete s.labels[p.id];
    await persist();
    projectChat();
    generate();
    if (tab === "Matches") render();
    requestBrief();
  };
}
