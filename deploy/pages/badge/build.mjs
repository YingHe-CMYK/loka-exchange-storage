import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
const file=p=>new URL(p,import.meta.url)
const catalog=JSON.parse(read(file('../disclosures.json')))
mkdirSync(file('../public/badges'),{recursive:true})
for(const theme of ['light','dark']){
 const template=read(file(theme+'.svg'),'utf8')
 for(const [domain,c] of Object.entries(catalog)){
  const row=c.rows[0], [label,val]=row.metrics[0]
  const date=domain==='sembly.ai'?'2024-12':row.date.slice(0,7)
  if(!/^\d{4}-\d\d$/.test(date)||!row.source||!/^[\d$≈,.% +\-]+$/.test(val)||!['Monthly revenue','Monthly growth','MRR','Est. MRR'].includes(label))throw Error(domain)
  const svg=template.replace(/aria-label="[^"]*"/,'aria-label="'+label+' '+val+' · '+date+' · Public disclosure"')
   .replace('MONTHLY REVENUE',label.toUpperCase()).replace('$48,000',()=>val).replace('Nov ’26',date)
   .replace('font-size="32"','font-size="'+(val.length>8?23:28)+'"').replace('x="219"','x="214"')
   .replace('SAMPLE','PUBLIC')
  write(file('../public/badges/'+domain.split('.')[0]+'-'+theme+'.svg'),svg)
 }
}
