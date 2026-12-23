let companyContactDirectory;
class CompanyContact extends HTMLElement {
  static async lookup(domain) {
    companyContactDirectory ||= fetch("/company-contacts.json").then(response => {
      if (!response.ok) throw Error("Contact directory unavailable");
      return response.json();
    }).catch(error => { companyContactDirectory = null; throw error; });
    const directory = await companyContactDirectory;
    return Object.hasOwn(directory, domain) ? directory[domain] : null;
  }
  async connectedCallback() {
    this.textContent = "Checking contact channels…";
    try {
      const row = await CompanyContact.lookup(this.getAttribute("domain"));
      if(!this.isConnected)return;
      this.replaceChildren();
      if(!row || row.kind==="unresolved"){this.textContent="No direct contact listed";
        const profile=this.closest(".company-detail")?.querySelector(".official-action a");
        if(this.dataset.founderSource){
          const link=document.createElement('a');link.href=this.dataset.founderSource;link.textContent="Founding team profile";link.rel="noopener noreferrer";link.target="_blank";this.replaceChildren(link);
        }else if(profile){this.closest('.lx-side')?.querySelector('h3')?.replaceChildren('Company links');this.textContent='';}
        return}
      if(row.kind==="mail" || row.kind==="support"){
        const email=row.target.slice("mailto:".length);
        const address=document.createElement("span"),copy=document.createElement("button");
        address.textContent=email;address.style.userSelect="all";address.style.overflowWrap="anywhere";
        copy.type="button";copy.textContent="Copy email";copy.style.marginInlineStart="10px";
        copy.setAttribute("aria-live","polite");
        copy.onclick=async()=>{
          try{await navigator.clipboard.writeText(email);copy.textContent="Copied";setTimeout(()=>{copy.textContent="Copy email"},2000)}
          catch{const range=document.createRange();range.selectNodeContents(address);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);copy.textContent="Email selected · copy manually"}
        };
        if(row.kind==="support")this.closest(".lx-side")?.querySelector("h3")?.replaceChildren("Customer support");
        this.append(address,copy);
        if(!this.closest(".company-detail") && !location.hash.startsWith("#company/") && ["127.0.0.1","localhost"].includes(location.hostname)){
          const twin=document.createElement("button");twin.type="button";twin.textContent="Contact with Twin";
          const action=document.createElement("div"),hint=document.createElement("p");
          action.className="contact-action";twin.className="contact-twin";
          const orb=document.createElement("span"),arrow=document.createElement("span");
          orb.className="contact-orb";arrow.className="contact-arrow";arrow.textContent="→";
          orb.setAttribute("aria-hidden","true");arrow.setAttribute("aria-hidden","true");
          twin.prepend(orb);twin.append(arrow);
          hint.textContent="Review before sending. Find your sent emails in Twin.";
          action.append(twin,hint);this.append(action);
          twin.onclick=()=>{
            const domain=this.getAttribute("domain");
            if(this.dispatchEvent(new CustomEvent("loka:contact-company",{bubbles:true,cancelable:true,detail:{domain}})))
              location.assign("/investor.html?company="+encodeURIComponent(domain)+"&action=contact");
          };
        }
        return;
      }
      const link=document.createElement("a");link.href=row.target;
      const profile=new URL(row.target).hostname.includes("linkedin")?"LinkedIn":"X";
      link.textContent=row.kind==="founder"?row.label+" · "+profile+" ↗":row.label+" ↗";
      link.target="_blank";link.rel="noopener noreferrer";this.append(link);
    }catch{this.textContent="Contact directory unavailable. ";const retry=document.createElement("button");retry.textContent="Retry";retry.onclick=()=>this.connectedCallback();this.append(retry)}
  }
}
customElements.define("company-contact",CompanyContact);
