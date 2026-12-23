// Local adapter for the published Buy/sell client. All listings stay in the demo database.
export async function localSales({ path, post, data, key, account, q, reply, id }) {
  const fields =
    "id,name,sector,description,mrr,asking,margin,active,created_at";
  // Older account links moved rounds only. Resolve their original guest IDs
  // from the server-side claim record, never from a listing or client email.
  const mine = "(owner=? OR owner IN (SELECT guest FROM account_claims WHERE account=?))";
  if ((path === "sales/mine" || path === "sales/publish") && !account)
    return reply({ error: "Sign in to publish or manage sale listings." }, 401);
  if (path === "sales/mine" && !post) {
    const { results } = await q(
      `SELECT ${fields},
        (SELECT COUNT(*) FROM local_inquiries WHERE listing=local_sales.id) AS inquiry_count
       FROM local_sales WHERE ${mine} ORDER BY active DESC, rowid DESC`,
      key, key,
    ).all();
    return reply({ listings: results });
  }
  if (path === "sales" && !post) {
    const { results } = await q(
      "SELECT " +
        fields +
        " FROM local_sales WHERE active=1 ORDER BY rowid DESC",
    ).all();
    return reply({ listings: results });
  }
  if (path === "sales/publish" && post) {
    if (!data || typeof data !== "object") return reply({error:"Invalid listing."}, 400);
    const editing = Object.hasOwn(data, "listing_id");
    const bounded = (k, max) =>
      typeof data[k] === "string" && data[k].trim() && data[k].length <= max;
    if (
      (editing ? !bounded("listing_id", 120)
        : !bounded("workspace_key", 120) || data.workspace_key.startsWith("legacy:")) ||
      !bounded("name", 150) ||
      !bounded("sector", 150) ||
      !bounded("description", 500) ||
      !Number.isFinite(data.asking) ||
      data.asking <= 0 ||
      !Number.isFinite(data.margin) ||
      data.margin > 100 ||
      !Number.isFinite(data.mrr) ||
      data.mrr < 0
    )
      return reply({ error: "Check the listing details and amounts." }, 400);
    if (editing) {
      // A listing ID identifies the original business, including its past
      // inquiries. Never use a local index or an unrelated ID to replace it.
      const record = await q(
        `SELECT id,name,sector FROM local_sales WHERE id=? AND ${mine}`,
        data.listing_id, key, key,
      ).first();
      if (!record) return reply({error:"Listing unavailable."}, 404);
      if (record.name !== data.name || record.sector !== data.sector)
        return reply({error:"A different business needs a new listing."}, 409);
      const updated = await q(
        `UPDATE local_sales SET description=?,mrr=?,asking=?,margin=?,active=1
         WHERE id=? AND ${mine} RETURNING id`,
        data.description, data.mrr, data.asking, data.margin, record.id, key, key,
      ).first();
      return updated ? reply(updated) : reply({error:"Listing unavailable."}, 404);
    }
    const item = await q(
      "INSERT INTO local_sales(id,owner,workspace_key,name,sector,description,mrr,asking,margin) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(owner,workspace_key) DO NOTHING RETURNING id",
      id(),
      key,
      data.workspace_key,
      data.name,
      data.sector,
      data.description,
      data.mrr,
      data.asking,
      data.margin,
    ).first();
    if (item) return reply(item);
    // An identical retry is harmless. A stale browser key must not overwrite
    // a different project, change prices, or republish a withdrawn listing.
    const replay = await q(
      "SELECT id FROM local_sales WHERE owner=? AND workspace_key=? AND active=1 AND name=? AND sector=? AND description=? AND mrr=? AND asking=? AND margin=?",
      key, data.workspace_key, data.name, data.sector, data.description,
      data.mrr, data.asking, data.margin,
    ).first();
    return replay ? reply(replay) : reply({error:"This workspace key is in use. Open your existing listing or create a new one."}, 409);
  }
  const [, uid, action] = path.split("/");
  const item = await q(
    "SELECT " +
      fields +
      `,${mine} AS mine FROM local_sales WHERE id=? AND (${mine} OR active=1)`,
    key, key, uid, key, key,
  ).first();
  if (!item) return reply({ error: "Listing unavailable." }, 404);
  if (!post && !action) {
    const inquiries = item.mine
      ? (
          await q(
            "SELECT email,message FROM local_inquiries WHERE listing=? ORDER BY rowid DESC",
            uid,
          ).all()
        ).results
      : [];
    return reply({ item, inquiries });
  }
  if (post && action === "withdraw" && item.mine) {
    await q(
      `UPDATE local_sales SET active=0 WHERE id=? AND ${mine}`,
      uid, key, key,
    ).run();
    return reply({ ok: true });
  }
  if (post && action === "inquire" && !item.mine && item.active) {
    const email = String(data.email || "").trim(),
      message = String(data.message || "").trim();
    if (
      !/^\S+@\S+\.\S+$/.test(email) ||
      email.length > 254 ||
      !message ||
      message.length > 2000
    )
      return reply({ error: "Enter a contact email and message." }, 400);
    await q(
      "INSERT INTO local_inquiries VALUES(?,?,?,?)",
      id(),
      uid,
      email,
      message,
    ).run();
    return reply({ ok: true });
  }
  return reply({ error: "Action unavailable." }, 403);
}
