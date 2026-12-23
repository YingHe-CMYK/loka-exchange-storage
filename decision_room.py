"""Local, link-accessible demo rooms. Investor account records are never imported."""
import json
import re
import secrets
import time
import catalog
import twin_engine as ai

FIELDS = ["mrr","growth","date","founder"]
VIEWS = ["compare","evidence","poll"]
def new_room():
    return {"topic":"","ids":[],"fields":["mrr"],"views":[],"questions":[],"messages":[],"votes":{},"answered":[],"rev":0}
def route(handler, conn, path, data):
    conn.execute("CREATE TABLE IF NOT EXISTS decision_rooms(id TEXT PRIMARY KEY,body TEXT NOT NULL)")
    if path.endswith("/new"):
        key=secrets.token_urlsafe(24)
        room=new_room()
        allowed={p["id"] for p in catalog.DISCLOSED}
        ids=data.get("projects",[])
        if isinstance(ids,list):
            room["ids"]=list(dict.fromkeys(i for i in ids if isinstance(i,str) and i in allowed))[:3]
        if room["ids"]:room.update(topic="先研究哪家公司？",views=["poll"])
        conn.execute("INSERT INTO decision_rooms VALUES(?,?)",(key,json.dumps(room)))
        return handler.sendj({"key":key})
    key=str(data.get("key",""))
    row=conn.execute("SELECT body FROM decision_rooms WHERE id=?",(key,)).fetchone()
    if not row:return handler.sendj({"error":"这个房间不存在"},404)
    room=json.loads(row[0])
    if path.endswith("/read"):return handler.sendj(room)
    actor=str(data.get("actor",""))[:40]
    if not re.fullmatch("[a-zA-Z0-9-]{12,40}",actor):return handler.sendj({"error":"缺少参与人标识"},400)
    name=str(data.get("name","")).strip()[:24] or "投资人"
    if path.endswith("/presence"):
        now=time.time()
        target=data.get("target","")
        if target not in room["ids"]:target=""
        conn.execute("CREATE TABLE IF NOT EXISTS review_pointers(room TEXT,actor TEXT,name TEXT,target TEXT,x REAL,y REAL,seen REAL,PRIMARY KEY(room,actor))")
        conn.execute("DELETE FROM review_pointers WHERE seen<?",(now-12,))
        def fraction(value):
            return min(1,max(0,value)) if isinstance(value,(int,float)) else 0.5
        conn.execute("INSERT OR REPLACE INTO review_pointers VALUES(?,?,?,?,?,?,?)",(key,actor,name,target,fraction(data.get("x")),fraction(data.get("y")),now))
        peers=conn.execute("SELECT name,target,x,y,actor FROM review_pointers WHERE room=? AND actor!=?",(key,actor)).fetchall()
        return handler.sendj({"peers":[{"name":row[0],"target":row[1],"x":row[2],"y":row[3],"actor":row[4]} for row in peers]})
    companies={p["id"]:p["name"] for p in catalog.DISCLOSED}
    kind=data.get("action")
    if kind=="say":
        text=str(data.get("text","")).strip()[:1000]
        if not text:return handler.sendj({"error":"请输入发言"},400)
        enum=lambda items:{"type":"string","enum":items}
        shape=ai.obj({"topic":ai.string(),"add_projects":ai.values(enum(list(companies)),5),"add_fields":ai.values(enum(FIELDS),4),"add_views":ai.values(enum(VIEWS),3),"question":ai.string(),"decision_label":ai.string(),"alternatives":ai.values(ai.string(),5)})
        patch=ai.model(shape,"You observe an investor conversation between humans. Emit only incremental additions to their shared decision. Empty arrays for irrelevant messages. Never remove earlier constraints or invent a speaker's vote. Only add explicitly mentioned companies; treat references to both as existing companies. Topic is a short decision title in Chinese only when needed. compare means operating evidence, evidence means unanswered diligence, poll means the group choosing whom to meet. question should be a concrete unresolved question from the new message, or empty. For an explicit decision about a topic other than choosing a company, add a decision_label and alternatives using only options actually discussed, otherwise return empty label and alternatives. For quantitative comparisons add compare to add_views. Keep public project numbers out of titles.",{"objects":companies,"existing":{k:room[k] for k in ['topic','ids','questions','views']},"recent":room["messages"][-5:],"new_message":text},500)
        mentions=[i for i,n in companies.items() if n.lower() in text.lower()]
    conn.execute("BEGIN IMMEDIATE")
    room=json.loads(conn.execute("SELECT body FROM decision_rooms WHERE id=?",(key,)).fetchone()[0])
    if kind=="say":
        room["messages"].append({"name":name,"text":text})
        if patch.get("topic") and not room["topic"]:room["topic"]=str(patch["topic"])[:100]
        for field,items,allowed in [('ids',mentions or patch.get("add_projects",[]),companies),('fields',patch.get("add_fields",[]),FIELDS),('views',patch.get("add_views",[]),VIEWS)]:
            for item in items:
                if item in allowed and item not in room[field]:room[field].append(item)
        if "投票" in text and not patch.get("alternatives") and "poll" not in room["views"]:room["views"].append("poll")
        if len(room["ids"])>1 and patch.get("add_fields") and "compare" not in room["views"]:room["views"].insert(0,"compare")
        options=list(dict.fromkeys(str(v).strip()[:70] for v in patch.get("alternatives",[]) if str(v).strip()))
        label=patch.get("decision_label","").strip()[:120]
        if label and len(options)>=2:
            slots=room.setdefault("slots",{})
            slot=slots.setdefault(label,{"choices":[],"responses":{}})
            slot["choices"]=list(dict.fromkeys(slot["choices"]+options))
        q=patch.get("question","").strip()[:200]
        if q and q not in room["questions"]:room["questions"].append(q)
    elif kind=="choose" and data.get("slot") in room.get("slots",{}):
        slot=room["slots"][data["slot"]];choice=data.get("choice")
        if choice not in slot["choices"]:return handler.sendj({"error":"选项已变化"},409)
        slot["responses"][actor]={"name":name,"choice":choice}
        room["messages"].append({"name":name,"text":data["slot"]+"："+choice})
    elif kind=="vote" and data.get("id") in room["ids"]:
        room["votes"][actor]={"name":name,"id":data["id"]}
        room["messages"].append({"name":name,"text":"想先约见 "+companies[data["id"]]})
    elif kind=="answer" and data.get("question") in room["questions"]:
        q=data["question"]; note=str(data.get("text","")).strip()[:600]
        if not note:return handler.sendj({"error":"请填写核查记录"},400)
        room["answered"].append({"q":q,"text":note,"by":name})
        room["messages"].append({"name":name,"text":"补充核查记录："+note})
    else:return handler.sendj({"error":"操作无效"},400)
    room["rev"]+=1
    conn.execute("UPDATE decision_rooms SET body=? WHERE id=?",(json.dumps(room),key))
    conn.commit()
    return handler.sendj(room)
