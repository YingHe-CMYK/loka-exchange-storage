function attachCompanyContact() {
  const match = /^#company\/([^/?#]+)/.exec(location.hash);
  const heading = document.querySelector(".company-heading");
  if (!match || !heading || heading.closest(".company-detail")?.querySelector("company-contact")) return;
  const contact = document.createElement("company-contact");
  contact.setAttribute("domain", decodeURIComponent(match[1]));
  contact.style.cssText = "display:block;margin:12px 0;padding:12px 0;border-top:1px solid #e2e7e4;font-size:14px;line-height:1.65;overflow-wrap:anywhere";
  heading.after(contact);
}
new MutationObserver(attachCompanyContact).observe(document.querySelector("main") || document.body,{subtree:true,childList:true});
attachCompanyContact();
