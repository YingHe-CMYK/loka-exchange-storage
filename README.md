# Loka institutional investing demo

Run `python3 server.py` from this directory, or double-click **Open Loka Demo.command** on this Mac. Open the local exchange at <http://127.0.0.1:4876/> and select **Institutional investing**. The institutional workspace is at <http://127.0.0.1:4876/institution.html>.

The server needs Python 3.9+ and Node with built-in SQLite. It uses the existing sibling project `../loka-authority-twin/serve.py` and the local LokaChat Ollama service at `127.0.0.1:11436` with `qwen3:4b`. Override the endpoint and model with `LOKA_LOCAL_MODEL_URL` and `LOKA_LOCAL_MODEL`. Only the user’s selected conversation passage is sent to the LokaChat impression action.

**Investor path.** Register with an email and password. Tell the Twin your fund name, investment direction and evidence requirements. Confirm or correct the proposed mandate. Discuss a matched project, select a passage to remember, and choose whether it applies to similar companies. Research projects accept private investment interest. Open local rounds accept subscription requests and use the exchange’s existing allocation and receipt records.

**Manager path.** The LP report follows the active shortlist. The base, upside and downside cases cover the three months following each company’s dated disclosure. The manager can change inputs by company, add an LP-facing note and preview exactly what to release. A read-only edition is a fixed local snapshot. Downloaded HTML opens offline. Social sharing opens the device share sheet or a draft for the manager to publish.

Accounts, notes, LP editions and exercise subscriptions are stored on this computer. Production has no dependency on this server. Use `LOKA_INVESTOR_DB`, `LOKA_MARKET_DB` and `PORT` to run a separate test instance. Run `python3 -m unittest discover -s tests -v` for the report and evidence checks.

### Twin contact handoff

On the public Exchange, project pages expose two actions, **Find people with Twin** and **Contact with Twin**. A click dispatches a cancelable `loka:twin-handoff` event on `window`. Its `detail` contains `version: 1`, the canonical project domain as `projectId`, and an `intent` of `find-people` or `contact`. A host that handles the action should call `event.preventDefault()`.

**Contact with Twin** opens the Twin contact workspace directly. **Find people with Twin** shows the founder, public contact channel and sources on the project page when the host has no separate directory configured. The contact button in that view opens the same Twin workspace. The Exchange passes the canonical project domain as `company` and the requested `action`. Private notes, message drafts and recipients stay out of the handoff URL.

The default contact destination is the [LokaChat Twin workspace](https://lokachat-twin-demo.advaita-3828.chatgpt.site/). The Exchange reads an optional contact-specific override from `meta[name="loka-twin-contact-entry"]`. A shared `meta[name="loka-twin-entry"]` can handle both actions. The Pages Worker exposes its shared destination through `LOKA_TWIN_ENTRY`.

In the local institutional demo, a first-party Twin client can call `POST /lab/twin/contact` with JSON using the investor’s signed-in, same-origin Loka session. Set `X-Loka-Account` to the current account to detect an account switch. The local endpoint works before mailbox authorization.

| Action | Request fields | Result |
| --- | --- | --- |
| `prepare` | `domain`, optional `question` | Uses the supplied research question or the investor’s saved criterion. Returns the existing matching draft, creates one, or sets `needsQuestion` so Twin can ask. |
| `read` | `domain`, `id` | Returns the investor’s draft or the recorded receipt for that contact. Gmail replies already synced into a receipt remain available here. |
| `save` | `domain`, `id`, `subject`, `body` | Updates the unsent draft in place. A later read or a visit to Outreach history sees the edits. |

For Pingo, send `{"action":"prepare","domain":"pingo.ai","question":"我关心客户续费"}`. The response includes `version: 1`, project and source details, the public contact channel, and either a `draft` or a `receipt`. Store `draft.id` with the project domain for subsequent reads and edits. If there is no public email, the response returns `reason: "no-public-email"` and the available contact channel. A missing or foreign record returns HTTP 404. Mailbox access and delivery are separate, explicitly user-initiated operations.
