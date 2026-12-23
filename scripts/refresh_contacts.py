"""Refresh public contact routes for the local Exchange directory. Run from the demo root."""
import re,json,subprocess,html,os,threading
from urllib.parse import urlsplit,urljoin,unquote
from html.parser import HTMLParser
from concurrent.futures import ThreadPoolExecutor,as_completed
from datetime import date
class Links(HTMLParser):
 def __init__(self): super().__init__();self.links=[]
 def handle_starttag(self,tag,attrs):
  if tag=='a':self.links.append(dict(attrs).get('href') or '')
def get(u):
 try:return subprocess.check_output(['curl','-fsSL','--max-time','9','--max-filesize','4000000','--proto','=https,http','--proto-redir','=https,http',u],stderr=subprocess.DEVNULL).decode('utf8','replace')
 except:return ''
def host(u):return (urlsplit(u).hostname or '').lower().removeprefix('www.')
def contact(p):
 d=p['domain'];u=p['url'];src=p.get('founder_source') or ''
 def record(kind,target,label,source):return dict(kind=kind,target=target,label=label,source=source,checked=str(date.today()))
 if host(src)=='ycombinator.com':
  try:
   page=get(src);co=json.loads(html.unescape(re.search(r'data-page="([^"]+)',page)[1]))['props']['company']
   for f in co['founders']:
    target=f.get('linkedin_url') or '';name=f.get('full_name') or f.get('name')
    if f.get('is_active') is not False and name and host(target)=='linkedin.com' and '/in/' in target:return record('founder',target,name,src)
  except:pass
 for url in dict.fromkeys([u,src]):
  if not url or host(url)=='ycombinator.com':continue
  try:
   parser=Links();parser.feed(get(url));paths=[]
   for link in parser.links:
    if link.startswith('mailto:'):
     addr=unquote(link[7:].split('?')[0]).strip()
     if re.fullmatch(r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}',addr) and addr.split('@')[1].lower()==host(url) and not re.search('privacy|legal|security|abuse|career|job|billing|support|press|dmca|example|noreply',addr,re.I):return record('mail','mailto:'+addr,addr,url)
    target=urljoin(url,link)
    if host(target)==host(url) and re.search(r'/(contact(?:-us|-sales)?|get-in-touch)/?$',urlsplit(target).path,re.I):paths.append(target)
   for target in dict.fromkeys(paths):
    body=get(target)
    if re.search(r'<title[^>]*>[^<]*(contact|talk to|get in touch|sales)',body,re.I):return record('contact',target,'Company contact page',url)
  except:pass
 return {'kind':'unresolved'}
data=json.load(open('web/discovery.json'))['projects'];out={};path='web/company-contacts.json'
with ThreadPoolExecutor(max_workers=28) as ex:
 jobs={ex.submit(contact,p):p['domain'] for p in data}
 for job in as_completed(jobs):
  out[jobs[job]]=job.result()
  if len(out)%100==0: print(len(out),flush=True)


from collections import Counter
path='web/company-contacts.json'
data=json.load(open('web/discovery.json'))['projects']
rows=out
def follow(p):
 d=p['domain'];u=p['url']
 def record(kind,target,label,source):return dict(kind=kind,target=target,label=label,source=source,checked=str(date.today()))
 for base in [u]:
  s=get(base);parser=Links();parser.feed(s)
  candidates=[]
  for link in parser.links:
   try:
    target=urljoin(base,link);h=host(target)
    if h==host(base) and re.search(r'(?:contact|talk-to|book-a-demo|book-demo|get-in-touch)',urlsplit(target).path,re.I): candidates.append(target)
    if h=='linkedin.com' and re.fullmatch(r'/company/[\w%-]+/?',urlsplit(target).path): org=target
   except ValueError:pass
  for target in list(dict.fromkeys(candidates+[urljoin(u,'/contact'),urljoin(u,'/contact-us')]))[:5]:
   body=get(target)
   if not body:continue
   for addr in re.findall(r'\b([\w.+-]+@[\w.-]+\.[a-zA-Z]{2,})\b',html.unescape(body)):
    if addr.split('@')[-1].lower()==host(u) and re.fullmatch(r'(hello|hi|contact|team|sales|founders?|info|partnerships|partners|investors?)',addr.split('@')[0],re.I):return record('mail','mailto:'+addr,addr,target)
   if re.search(r'<title[^>]*>[^<]*(contact|talk to|book.*demo|get in touch)',body,re.I) and re.search(r'<form\b|hubspot|typeform|calendly|salesforce',body,re.I):return record('contact',target,'Company enquiry page',target)
  if 'org' in locals():return record('organization',org,'Company LinkedIn',base)
 return rows[d]
with ThreadPoolExecutor(max_workers=32) as ex:
 jobs={ex.submit(follow,p):p['domain'] for p in data if rows[p['domain']]['kind']=='unresolved'}
 for j in as_completed(jobs):
  try:rows[jobs[j]]=j.result()
  except Exception:pass
# Explicit addresses published by these teams, including Pingo's earlier domain.
for domain,address,source in [('pingo.ai','founders@mypingoai.com','https://www.ycombinator.com/companies/pingo'),('moltsets.com','sales@moltsets.com','https://app.moltsets.com/auth/new?mode=login'),('gojiberry.ai','hello@gojiberry.ai','https://blog.gojiberry.ai/legal-notice')]:
 if address in html.unescape(get(source)):rows[domain]=dict(kind='mail',target='mailto:'+address,label=address,source=source,checked=str(date.today()))
print(Counter(r['kind'] for r in rows.values()),flush=True)

def final_lookup(p):
 u=p['url'];src=p.get('founder_source') or '';now=str(date.today())
 if host(src)=='ycombinator.com':
  try:
   co=json.loads(html.unescape(re.search(r'data-page="([^"]+)',get(src))[1]))['props']['company']
   for f in co['founders']:
    for key in ['linkedin_url','twitter_url']:
     target=f.get(key) or ''
     if f.get('is_active') is not False and f.get('full_name') and (host(target)=='linkedin.com' and '/in/' in target or host(target) in ('x.com','twitter.com')):
      return dict(kind='founder',label=f['full_name'],target=target,source=src,checked=now)
  except:pass
 s=get(u);parser=Links();parser.feed(s)
 for target in parser.links:
  if not target.startswith('mailto:'):continue
  addr=unquote(target[7:].split('?')[0]).strip()
  if re.fullmatch(r'(support|help|care)@[\w.-]+\.[a-zA-Z]{2,}',addr,re.I) and (host(u)==addr.split('@')[1].lower() or host(u).endswith('.'+addr.split('@')[1].lower())):return dict(kind='support',label=addr,target='mailto:'+addr,source=u,checked=now)
 for link in parser.links:
  target=urljoin(u,link)
  try:
   if host(target) in ('x.com','twitter.com') and re.fullmatch(r'/[a-zA-Z0-9_]{1,15}/?',urlsplit(target).path) and urlsplit(target).path.strip('/').lower() not in ('intent','share','home','search','twitter','x','i'):
    return dict(kind='social',label='Public X profile',target=target,source=u,checked=now)
  except: pass
 return rows[p['domain']]
with ThreadPoolExecutor(max_workers=24) as ex:
 jobs={ex.submit(final_lookup,p):p['domain'] for p in data if rows[p['domain']]['kind']=='unresolved'}
 for j in as_completed(jobs):
  try:rows[jobs[j]]=j.result()
  except Exception:pass
json.dump(rows,open(path+'.tmp','w'),ensure_ascii=False);os.replace(path+'.tmp',path)
print(Counter(r['kind'] for r in rows.values()))
def prefer_email(p):
 d=p['domain'];old=rows[d];base=p['url'];domain=host(base)
 if domain in ('apps.apple.com','whop.com','github.com','linkedin.com') or domain.endswith('vercel.app'):return old
 def inspect(url):
  body=get(url)
  if not body:return None,[]
  parser=Links();parser.feed(body);emails=set()
  for link in parser.links:
   if link.lower().startswith('mailto:'):emails.add(unquote(link[7:].split('?')[0]).strip())
  for code in re.findall(r'data-cfemail=["\x27]([a-f0-9]+)',body,re.I):
   try:
    raw=bytes.fromhex(code);emails.add(bytes(b^raw[0] for b in raw[1:]).decode())
   except:pass
  visible=html.unescape(re.sub('<[^>]+>',' ',re.sub(r'<(script|style)\b[^>]*>.*?</\1>',' ',body,flags=re.I|re.S)))
  emails.update(re.findall(r'(?<![\w.+-])([\w.+-]+@[\w.-]+\.[A-Za-z]{2,})\b',visible))
  eligible=[]
  for e in emails:
   if not re.fullmatch(r'[a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z]{2,}',e,re.I):continue
   local,ed=e.lower().split('@')
   if ed!=domain and not domain.endswith('.'+ed):continue
   if re.search(r'privacy|legal|abuse|security|press|career|jobs|recruit|dmca|gdpr|billing|invoice|noreply|no-reply|example|test|yourname|firstname|john.doe|jane.doe|webmaster|dpo|compliance|feedback',local):continue
   rank=0 if local in ('founder','founders','ceo','investors','partnerships') else 1 if local in ('hello','contact','team','info','hi','sales','business') else 3 if local in ('support','service','help','care','api') else 2
   eligible.append((rank,e))
  if eligible:
   rank,e=min(eligible);return dict(kind='support' if rank==3 else 'mail',label=e,target='mailto:'+e,source=url,checked=str(date.today())),[]
  links=[]
  for a in parser.links:
   try:
    t=urljoin(url,a)
    if host(t)==domain and re.fullmatch(r'/(?:en/)?(?:contact(?:-us)?|about(?:-us)?|team)/?',urlsplit(t).path,re.I):links.append(t)
   except:pass
  return None,list(dict.fromkeys(links))
 if old['kind'] in ('mail','support'):return old
 result,links=inspect(base)
 if result:return result
 for link in links[:2]:
  result,_=inspect(link)
  if result:return result
 return old
with ThreadPoolExecutor(max_workers=48) as ex:
 jobs={ex.submit(prefer_email,p):p['domain'] for p in data}
 for i,j in enumerate(as_completed(jobs)):
  try:rows[jobs[j]]=j.result()
  except Exception:pass
  if i%200==199:print('email review',i+1,flush=True)
json.dump(rows,open(path+'.tmp','w'),ensure_ascii=False);os.replace(path+'.tmp',path)

def named_profile(p):
 old=rows[p['domain']]
 if old['kind'] in ('mail','support','founder'):return old
 src=p.get('founder_source') or '';name=p.get('founder') or ''
 if host(src)=='ycombinator.com':
  try:
   fset=json.loads(html.unescape(re.search(r'data-page="([^"]+)',get(src))[1]))['props']['company']['founders']
   for f in fset:
    if not f.get('full_name') or f.get('is_active') is False:continue
    for key in ('linkedin_url','twitter_url'):
     t=f.get(key) or ''
     if host(t)=='linkedin.com' and '/in/' in t or host(t) in ('twitter.com','x.com'):
      return dict(kind='founder',label=f['full_name'],source=src,target=t,checked=str(date.today()))
  except:pass
 names=[re.sub(r'[^a-z]','',n.lower()) for n in re.split(r',|;| and ',name)]
 base=p['url']
 if host(base) in ('apps.apple.com','whop.com','github.com'):return old
 urls=[base]
 if src and host(src)==host(base):urls.append(src)
 for url in urls:
  page=get(url);a=Links();a.feed(page)
  for link in a.links:
   try:
    t=urljoin(url,link);h=host(t);path=urlsplit(t).path.strip('/')
    if h=='linkedin.com' and path.startswith('in/') or h in ('x.com','twitter.com') and '/' not in path:
     slug=re.sub(r'[^a-z]','',path.split('/')[-1].lower())
     for person in re.split(r',|;| and ',name):
      n=re.sub(r'[^a-z]','',person.lower())
      if len(n)>5 and ' ' in person.strip() and n==slug:return dict(kind='founder',label=person.strip(),source=url,target=t,checked=str(date.today()))
    if h==host(base) and path.lower() in ('about','about-us','team','founders') and t not in urls:urls.append(t)
   except:pass
 return old
with ThreadPoolExecutor(max_workers=36) as ex:
 jobs={ex.submit(named_profile,p):p['domain'] for p in data}
 for j in as_completed(jobs):
  try:rows[jobs[j]]=j.result()
  except Exception:pass
json.dump(rows,open(path+'.tmp','w'),ensure_ascii=False);os.replace(path+'.tmp',path)

def audit_mail(p):
 d=p['domain'];r=rows[d]
 if r['kind']!='mail':return r
 local=r['label'].split('@')[0].lower()
 if local in ('founder','founders','ceo','hello','contact','info','team','sales','business','hey','hi','partnerships','partnership','partners','bd','inquiries','office','enterprise','humans','marketing'):return r
 if local in ('service','api','help','support','customer-success','provider-support'):return {**r,'kind':'support'}
 src=p.get('founder_source') or ''
 name=re.sub('[^a-z]','',(p.get('founder') or '').lower())
 if len(local)>=3 and re.sub('[^a-z]','',local) in name:return r
 if local not in ('hiring','root','agent','reviewee','transfers','peopleops','mistakes','socials','x','events','academic','jane','estimations','quotes'):
  parser=Links();parser.feed(get(r['source']))
  if any(link.lower().split('?')[0]==r['target'].lower() for link in parser.links):return r
 if host(src)=='ycombinator.com':
  try:
   fs=json.loads(html.unescape(re.search(r'data-page="([^"]+)',get(src))[1]))['props']['company']['founders']
   for f in fs:
    t=f.get('linkedin_url') or f.get('twitter_url') or ''
    if f.get('is_active') is not False and f.get('full_name') and (host(t)=='linkedin.com' and '/in/' in t or host(t) in ('x.com','twitter.com')):return dict(kind='founder',label=f['full_name'],target=t,source=src,checked=str(date.today()))
  except:pass
 return {'kind':'unresolved'}
with ThreadPoolExecutor(max_workers=24) as ex:
 for p,r in zip(data,ex.map(audit_mail,data)):rows[p['domain']]=r

curated=[
 ('pairio.com','founders@pairio.com','https://pairio.com/legal/','mail'),
 ('id6608981449','contact@studizy.com','https://play.google.com/store/apps/details?id=com.studizyai.studizy','support'),
 ('kimi.com','api-sales@moonshot.ai','https://www.kimi.com/help/kimi-api/api-business-cooperation','mail'),
 ('stepfun.com','business@stepfun.com','https://platform.stepfun.com/step-code','mail'),
 ('modelbest.cn','business@modelbest.cn','https://pineapi.modelbest.cn/','mail'),
 ('baichuan-ai.com','Openapi@baichuan-inc.com','https://platform.baichuan-ai.com/scene','mail'),
 ('userscom.com','support@userscom.com','https://www.userscom.com/pricing','support'),
 ('pingo.ai','founders@mypingoai.com','https://www.ycombinator.com/companies/pingo','mail'),
 ('moltsets.com','sales@moltsets.com','https://app.moltsets.com/auth/new?mode=login','mail'),
 ('gojiberry.ai','hello@gojiberry.ai','https://blog.gojiberry.ai/legal-notice','mail')]
for domain,email,source,kind in curated:
 if domain in rows:rows[domain]=dict(kind=kind,label=email,target='mailto:'+email,source=source,checked='2026-12-06')
if rows.get('ada.cx',{}).get('kind') not in ('mail','support'):
 rows['ada.cx']=dict(kind='founder',label='Mike Murchison',target='https://ca.linkedin.com/in/mikemurchison',source='https://ca.linkedin.com/in/mikemurchison',checked='2026-12-06')
if rows.get('datafold.com',{}).get('kind')=='unresolved':
 rows['datafold.com']=dict(kind='contact',label='Company contact page',target='https://www.datafold.com/contact-us/',source='https://www.datafold.com/contact-us/',checked='2026-12-06')
json.dump(rows,open(path+'.tmp','w'),ensure_ascii=False);os.replace(path+'.tmp',path)

import csv
with open('web/company-contacts.csv','w',newline='',encoding='utf-8-sig') as output:
 writer=csv.writer(output);writer.writerow(['Company','Domain','Website','Founder on file','Contact channel','Recipient or profile','Public contact link','Evidence','Checked'])
 for p in sorted(data,key=lambda item:item['name'].casefold()):
  r=rows[p['domain']]
  writer.writerow([p['name'],p['domain'],p['url'],p.get('founder'),r['kind'],r.get('label'),r.get('target'),r.get('source'),r.get('checked')])
