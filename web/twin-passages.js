// Passage extraction reused from the LokaChat Twin demo.
function exportPassage(name,raw){
 if(/\.ics$/i.test(name)){
  const unfolded=raw.replace(/\r?\n[ \t]/g,"");
  const events=[...unfolded.matchAll(/^BEGIN:VEVENT\r?\n([\s\S]*?)^END:VEVENT[ \t]*\r?$/gim)];
  if(events.length!==1)throw Error("Choose an export of a single event, or paste just the event note you want to share.");
  const note=events[0][1].match(/^DESCRIPTION(?:;[^:\r\n]*)?:(.*)$/im)?.[1]?.trim();
  if(!note)throw Error("That event doesn’t have a written note. Paste the detail you want me to read.");
  return note.replace(/\\([nN,;\\])/g,(_,value)=>/[nN]/.test(value)?"\n":value).trim();
 }
 if(/\.json$/i.test(name)){
  let data;
  try{data=JSON.parse(raw);}catch{return "";}
  const messages=Array.isArray(data?.messages)?data.messages:[];
  for(const message of messages){
   if(message?.type&&message.type!=="message")continue;
   const value=Array.isArray(message?.text)?message.text.map(part=>typeof part==="string"?part:part?.text||"").join(""):message?.text;
   if(typeof value==="string"&&value.trim())return value.trim();
  }
 }
 if(/\.(eml|mbox)$/i.test(name)){
  const message=raw.replace(/\r\n/g,"\n").replace(/^From [^\n]*\n/,"").split(/\nFrom [^\n]*\n/)[0];
  const separator=message.indexOf("\n\n");
  const headers=separator<0?"":message.slice(0,separator);
  const mime=headers.match(/^Content-Type:[ \t]*([^;\s]+)/im)?.[1]?.toLowerCase();
  if(!headers||(mime&&mime!=="text/plain")||/^Content-Transfer-Encoding:\s*(base64|quoted-printable)/im.test(headers)){
   throw Error("This email export needs a plain-text copy. Paste just the passage you want to share.");
  }
  return message.slice(separator+2).trim();
 }
 return "";
}
