async function editionControls() {
  const host = $("#lpLinks");
  if (!host) return;
  host.innerHTML =
    '<button id="editionCreate">Create read-only LP preview link</button><p class="note">This local preview link opens without signing in on this computer. Use the offline brief or social card for an external recipient.</p><div id="editionList"></div>';
  async function list() {
    const result = await api("editions");
    const el = $("#editionList");
    if (!el) return;
    el.innerHTML = result.items
      .slice(0, 4)
      .map(
        (row) =>
          '<div class="line item"><small>' +
          esc(row.created) +
          " UTC</small>" +
          (row.revoked
            ? '<span class="tag">Withdrawn</span>'
            : '<a href="/lp.html#' +
              esc(row.token) +
              '" rel="noopener" target="_blank">Open LP edition ↗</a><button data-revoke="' +
              esc(row.token) +
              '">Withdraw</button>') +
          "</div>",
      )
      .join("");
    el.querySelectorAll("[data-revoke]").forEach(
      (b) =>
        (b.onclick = async () => {
          await api("withdraw", { token: b.dataset.revoke });
          await list();
        }),
    );
  }
  $("#editionCreate").onclick = async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try {
      await writeQueue;
      await api("editions", {
        ids: s.report.items.map((p) => p.id),
        manager: $("#releaseManager").checked,
        mandate: $("#releaseMandate").checked,
        notes: $("#releaseNotes").checked,
      });
      await list();
      $("#shareState").textContent =
        "Read-only snapshot created. Later changes will not alter this edition.";
    } finally {
      b.disabled = false;
    }
  };
  await list();
}
