import {gmailConnection, gmailThread} from "./gmail-outreach-ui.js";

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(label, href, external = false) {
  const node = element("a", label);
  node.href = href;
  if (external) {
    node.target = "_blank";
    node.rel = "noopener noreferrer";
  }
  return node;
}

function field(container, label, tag = "input", value = "") {
  const wrapper = element("label", label, "outreach-field");
  const input = element(tag);
  input.value = value;
  wrapper.append(input);
  container.append(wrapper);
  return input;
}

function disclosure(container, title) {
  const details = element("details");
  details.append(element("summary", title));
  container.append(details);
  return details;
}

function windowFor(title, subtitle) {
  const dialog = element("dialog", null, "outreach-window");
  dialog.setAttribute("aria-label", title);
  const header = element("header", null, "outreach-head");
  const heading = element("div");
  heading.append(element("small", subtitle), element("h2", title));
  const close = element("button", "×", "outreach-close");
  close.type = "button";
  close.setAttribute("aria-label", "Close");
  header.append(heading, close);
  const panel = element("section", null, "outreach-panel");
  const status = element("p", "", "outreach-status");
  status.setAttribute("role", "status");
  const footer = element("footer", null, "outreach-foot");
  dialog.append(header, panel, status, footer);
  let busy = false;
  const view = {dialog, panel, status, footer, beforeClose: null};
  async function run(fn) {
    if (busy) return;
    busy = true;
    dialog.setAttribute("aria-busy", "true");
    close.disabled = true;
    panel.inert = footer.inert = true;
    status.textContent = "";
    try { await fn(); }
    catch (error) { status.textContent = error.message || "Could not finish. Please try again."; }
    finally {
      busy = false;
      panel.inert = footer.inert = false;
      close.disabled = false;
      dialog.removeAttribute("aria-busy");
    }
  }
  function leave() {
    return run(async () => {
      if (view.beforeClose) await view.beforeClose();
      dialog.close();
    });
  }
  close.onclick = leave;
  dialog.oncancel = event => { event.preventDefault(); leave(); };
  dialog.onclose = () => dialog.remove();
  view.action = (where, label, fn, primary = false) => {
    const btn = element("button", label, primary ? "outreach-primary" : "outreach-secondary");
    btn.type = "button";
    btn.onclick = () => run(fn);
    where.append(btn);
    return btn;
  };
  view.reset = () => { panel.replaceChildren(); footer.replaceChildren(); status.textContent = ""; };
  view.run = run;
  document.body.append(dialog);
  dialog.showModal();
  return view;
}

async function account() {
  const res = await fetch("/lab/me", {cache:"no-store"});
  if (!res.ok) throw Error("Twin could not load your account. Please retry.");
  return (await res.json()).email;
}

async function post(owner, path, data) {
  const response = await fetch(path, {
    method: "POST", headers: {"Content-Type":"application/json", "X-Loka-Account":owner},
    body: JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok) {
    const error = Error(result.error || "Could not reach Twin. Please retry.");
    error.status = response.status;
    throw error;
  }
  return result;
}

const request = (owner, action, data = {}) => post(owner, "/lab/outreach/" + action, data);

function receiptContent(container, sent) {
  const recipient = sent.to || sent.recipient;
  const received = sent.provider !== "gmail-oauth" && typeof sent.receivedBody === "string";
  const inGmail = sent.gmailInbox?.labelIds?.includes("INBOX");
  const proof = element("div", null, "outreach-proof");
  proof.append(element("b", inGmail ? "Received in Gmail" : received ? "Received in your test inbox" : "Accepted by the mail service"),
    element("p", recipient));
  container.append(proof, element("h3", sent.subject), element("p", sent.receivedBody ?? sent.body, "outreach-letter"));
  if (sent.receipt) container.append(element("small", "Message ID  " + sent.receipt, "outreach-reference"));
  if (!received && sent.provider === "gmail" && sent.receipt) {
    const search = "in:anywhere rfc822msgid:" + sent.receipt.replace(/^<|>$/g, "");
    container.append(link("Find this message in Gmail ↗", "https://mail.google.com/mail/u/?authuser=" +
      encodeURIComponent(recipient) + "#search/" + encodeURIComponent(search), true));
  }
}

export async function openOutreach(domain, companyEmail, researchQuestion = "", existingId = null, followUp = false, onRecord) {
  if (document.querySelector(".outreach-window[open]")) return;
  const view = windowFor("Contact with Twin", domain);
  const {dialog, panel, status, footer} = view;
  let owner, sender, provider, configured, draft, subject, body;
  let deliveryOptions = false;
  const call = (action, data) => request(owner, action, {domain, ...data});
  async function contact(action, data) {
    const result = await post(owner, "/lab/twin/contact", {action, domain, ...data});
    if (result.contact?.target?.startsWith("mailto:")) companyEmail = result.contact.target.slice(7);
    const record = result.draft || result.receipt;
    if (record && onRecord) await onRecord(record);
    return result;
  }
  async function saveEdits(force = false) {
    if (!subject || !body || !draft) return;
    const changed = subject.value !== draft.subject || body.value !== draft.body;
    if (!changed && !force) return;
    const edit = {id:draft.id, subject:subject.value, body:body.value};
    const {draft:updated} = await contact("save", edit);
    draft = updated;
  }

  function prepareFollowUp(sent) {
    view.reset();
    subject = body = null; view.beforeClose = null;
    panel.append(element("p", "Previous subject · " + sent.subject, "outreach-muted"));
    const ask = field(panel, "Follow-up question to include in the email");
    ask.maxLength = 500; ask.required = true;
    view.action(footer, "Back to receipt", () => showReceipt(sent));
    view.action(footer, "Prepare follow-up", () => {
      if (ask.reportValidity() && ask.value.trim()) return compose(ask.value.trim(), true, true);
    }, true);
    ask.focus();
  }

  function showReceipt(sent) {
    view.reset();
    subject = body = null;
    view.beforeClose = null;
    receiptContent(panel, sent);
    panel.append(element("p", "This self-test is recorded in Twin. The company has not been contacted.", "outreach-muted"));
    if (sent.provider === "gmail-oauth") {
      connectThread(panel, sent);
    } else {
      view.action(panel, "Draft a follow-up", () => prepareFollowUp(sent));
      view.action(panel, "Test this exchange in Gmail", async () => {
        await refreshConnection();
        if (provider !== "gmail-oauth") sender = "";
        deliveryOptions = true;
        await compose(sent.question || researchQuestion, true);
      });
    }
    view.action(footer, "Outreach history", () => { dialog.close(); return openHistory(); });
    view.action(footer, "Back to Twin", () => dialog.close(), true);
  }

  function attachGmail(onConnected, beforeStart = async () => {}) {
    return gmailConnection({view,call,configured,beforeStart,onConnected:async auth=>{
      await beforeStart(); sender=auth.sender; provider=auth.provider; await onConnected();
    }});
  }
  function connectThread(container, sent) {
    gmailThread({container,view,call,receipt:sent,auto:true,reauthorize:async()=>{
      await refreshConnection();
      view.reset();
      attachGmail(()=>showReceipt(sent));
    }, onReply:async reply=>{
      const result=await call("reply-draft",{id:sent.id,replyId:reply.id});
      if(result.alreadySent && result.lastReceipt){showReceipt(result.lastReceipt);return;}
      draft=result;
      if(provider!=="gmail-oauth")sender="";
      review();
    }});
  }

  function review() {
    view.reset();
    if(draft.replyId && provider!=="gmail-oauth")sender="";
    if (draft.state === "sending" || draft.state === "unknown") {
      subject = body = null;
      view.beforeClose = null;
      panel.append(element("h3", draft.subject), element("p", "Delivery is unconfirmed. Check your inbox before following up."));
      if(draft.provider === "gmail-oauth"){
        const reconcile=async()=>{
          const result=await call("sync-replies",{id:draft.id});
          showReceipt(result.lastReceipt);
        };
        if(provider!=="gmail-oauth" || sender!==draft.sender)attachGmail(reconcile);
        else view.action(footer,"Check Gmail for receipt",reconcile,true);
      }else view.action(footer, "Check for receipt", start, true);
      return;
    }
    const context = element("div", null, "outreach-context");
    context.append(element("small", "Your research question"), element("p", draft.question));
    if(draft.replyId)context.prepend(element("strong","Follow-up in the same Gmail conversation"));
    if (draft.source && /^https?:\/\//i.test(draft.source)) context.append(link("Project disclosure ↗", draft.source, true));
    panel.append(context);
    const addresses = element("dl", null, "outreach-addresses");
    addresses.append(element("dt", "Company email"), element("dd", companyEmail || "No public email listed"),
      element("dt", "Status"), element("dd", "Unsent draft"));
    if (deliveryOptions) addresses.append(element("dt", "Test recipient"), element("dd", sender || "Your own inbox"));
    panel.append(addresses);
    subject = field(panel, "Subject", "input", draft.subject);
    subject.maxLength = 300; subject.required = true;
    subject.readOnly = Boolean(draft.replyId);
    body = field(panel, "Message", "textarea", draft.body);
    body.rows = 7; body.maxLength = 16000; body.required = true;
    view.beforeClose = saveEdits;
    if (!deliveryOptions) {
      view.action(footer, "Test email delivery", async () => {
        await saveEdits();
        await refreshConnection();
        deliveryOptions = true;
        review();
      });
      view.action(footer, "Save to Twin", async () => {
        if (!subject.reportValidity() || !body.reportValidity()) return;
        await saveEdits(true);
        dialog.close();
        return openHistory();
      }, true);
      return;
    }
    view.action(footer, "Back to draft", async () => {
      await saveEdits();
      deliveryOptions = false;
      review();
    });
    async function authorize(provider, values = {}) {
      await saveEdits();
      status.textContent = "Connecting your inbox…";
      const connection = await call("authorize", {provider, ...values}); sender=connection.sender;
      await refreshConnection();
      review();
    }
    if (!sender) {
      attachGmail(review,saveEdits);
      if(draft.replyId) return;
      const gmail = disclosure(panel, "Other send-only option · Gmail app password");
      const address = field(gmail, "Your Gmail address", "input", owner.endsWith("@gmail.com") ? owner : "");
      address.type = "email"; address.autocomplete = "email";
      const password = field(gmail, "Gmail app password");
      password.type = "password"; password.autocomplete = "off";
      view.action(gmail, "Connect my Gmail", async () => {
        if (!address.value.trim() || !address.reportValidity() || !password.value.trim()) throw Error("Enter your Gmail address and an app password.");
        try { await authorize("gmail", {address:address.value.trim(), password:password.value}); }
        finally { password.value = ""; }
      });
      footer.append(element("span", "Preview delivery to your own inbox.", "outreach-muted"));
      view.action(footer, "Use local test inbox", () => authorize("test"), true);
    } else {
      view.action(footer, "Change inbox", async () => {
        await saveEdits(); await call("disconnect"); sender = ""; provider = ""; review();
      });
      view.action(footer, "Confirm & send to myself", async () => {
        if (!subject.reportValidity() || !body.reportValidity()) return;
        await saveEdits();
        status.textContent = "Sending your reviewed message…";
        const result = await call("send", {id:draft.id, from:sender, to:sender, subject:subject.value, body:body.value, confirmed:true});
        const delivered = {...draft, ...result, to:sender};
        showReceipt(delivered);
        window.dispatchEvent(new CustomEvent("loka:outreach-sent", {detail:{domain, question:draft.question,
          subject:delivered.subject, to:sender, receipt:delivered.receipt}}));
      }, true);
    }
  }

  async function refreshConnection(){
    const auth=await call("status"); sender=auth.sender; provider=auth.provider; configured=auth.gmailOAuthConfigured;
  }

  async function compose(question, newDraft = false, publicQuestion = false) {
    status.textContent = "Twin is preparing your message…";
    const result = await contact("prepare", {question, newDraft, publicQuestion});
    if (result.reason === "no-public-email") {
      view.reset();
      panel.append(element("p", "This project has no public contact email."));
      const address = result.contact?.target;
      if (/^https?:\/\//i.test(address || "")) panel.append(link("Open public contact channel ↗", address, true));
      view.action(footer, "Back to Twin", () => dialog.close(), true);
      return;
    }
    if (result.needsQuestion) {
      view.reset();
      if (result.reason === "specific-question") panel.append(element("p", "Which detail should the company clarify? Your private notes stay in Twin.", "outreach-muted"));
      const ask = field(panel, "Question to include in the email");
      ask.maxLength = 500; ask.required = true;
      view.action(footer, "Prepare draft", () => { if (ask.reportValidity() && ask.value.trim()) return compose(ask.value.trim(), newDraft, true); }, true);
      return;
    }
    if (result.receipt) { showReceipt(result.receipt); return; }
    draft = result.draft;
    if (draft.state!=="draft") await refreshConnection();
    review();
  }

  async function start() {
    view.reset();
    owner = await account();
    if (!owner) {
      const target = new URL("/investor.html", location.origin);
      target.searchParams.set("company", domain); target.searchParams.set("action", "contact");
      panel.append(link("Continue to your Twin", target.href)); return;
    }
    if (existingId) {
      const result = await contact("read", {id:existingId});
      draft = result.draft;
      const sent = result.receipt;
      if (sent) { if (followUp && sent.provider!=="gmail-oauth") prepareFollowUp(sent); else showReceipt(sent); return; }
      if (!draft) throw Error("This draft has changed. Reopen Outreach history.");
      if (draft.state!=="draft") await refreshConnection();
      review(); return;
    }
    if (!researchQuestion) {
      const previous = await call("restore");
      if (previous.draft || previous.lastReceipt) {
        const record = previous.draft || previous.lastReceipt;
        const current = await contact("read", {id:record.id});
        if (current.receipt) { showReceipt(current.receipt); return; }
        draft = current.draft;
        if (draft.state!=="draft") await refreshConnection();
        review(); return;
      }
    }
    await compose(researchQuestion);
  }
  async function startWithRetry() {
    try { await start(); }
    catch (error) { view.action(footer, "Retry", startWithRetry); throw error; }
  }
  await view.run(startWithRetry);
}

export async function openHistory() {
  const view = windowFor("Outreach history", "Twin");
  const {dialog, panel, footer} = view;
  async function load() {
    view.reset();
    const owner = await account();
    if (!owner) { panel.append(link("Sign in to Twin", "/investor.html")); return; }
    const {messages, drafts = []} = await request(owner, "history");
    async function openRecord(record, followUp = false) {
      dialog.close();
      return openOutreach(record.domain, "", record.question, record.id, followUp);
    }
    if (!messages.length && !drafts.length) panel.append(element("p", "Your drafts and delivery receipts will appear here."));
    for (const draft of drafts) {
      const entry = element("section", null, "outreach-item");
      const pending = draft.state !== "draft";
      entry.append(element("small", draft.domain + (pending ? " · Delivery unconfirmed" : " · Draft")), element("h3", draft.subject));
      view.action(entry, pending ? "Check delivery" : "Resume draft", () => openRecord(draft));
      panel.append(entry);
    }
    for (const message of messages) {
      const record = disclosure(panel, message.domain + " · " + message.subject);
      record.append(element("p", "Sent to self · " + message.sent_at + " UTC", "outreach-muted"));
      receiptContent(record, message);
      if(message.provider==="gmail-oauth"){
        const renderThread=()=>{
          if(!record.open||record.querySelector(".gmail-thread"))return;
          gmailThread({container:record,view,receipt:message,auto:true,
            call:(action,data)=>request(owner,action,{domain:message.domain,...data}),
            reauthorize:()=>openRecord(message),
            onReply:async reply=>{
              const d=await request(owner,"reply-draft",{domain:message.domain,id:message.id,replyId:reply.id});
              await openRecord(d);
            }});
        };
        record.addEventListener("toggle",renderThread);
        if(message===messages.find(item=>item.provider==="gmail-oauth"))record.open=true;
      }else view.action(record, "Draft a follow-up", () => openRecord(message, true));
    }
    view.action(footer, "Back to Twin", () => dialog.close(), true);
  }
  async function loadWithRetry() {
    try { await load(); }
    catch (error) { view.action(footer, "Retry", loadWithRetry); throw error; }
  }
  await view.run(loadWithRetry);
}
