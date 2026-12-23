// Off-site alerts are optional. The Push API is called only on an explicit click.
(() => {
  const scope='/match-notifications/';
  const endpoint='/api/match-push';
  async function call(method,body){
    const response=await fetch(endpoint,{method,cache:'no-store',credentials:'omit',
      ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
    if(!response.ok)throw Error('Push service unavailable');
    return response.json();
  }
  const hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
  function connect(key,t,message){
    if(location.hostname!=='exchange.loka.cash')return null;
    const supported=isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
    const tokenKey=key+'.push';
    const renewedKey=tokenKey+'.renewed';
    const token=()=>{try{return localStorage.getItem(tokenKey)}catch{return null}};
    const due=()=>!!token()&&Date.now()-Number(localStorage.getItem(renewedKey)||0)>24*3600*1000;
    let generation=0,work=Promise.resolve();
    function html(){
      const enabled=!!token()&&supported&&Notification.permission==='granted';
      if(!supported)return '<small>'+t('此浏览器暂不支持离站通知。iPhone 请将网站添加到主屏幕后打开。','Browser notifications unavailable. On iPhone, open this site from the Home Screen.')+'</small>';
      const info=enabled?t('仅提示新增公司，不代表有卖方报价。','New company profiles only. These are not seller quotes.'):
        t('可单独订阅新公司提醒。只同步行业、注册地和院校，不核对卖单或价格。','Optional new company alerts use industry, location and school only. They do not check seller offers or prices.');
      return '<div class="mm-bottom"><div>'+t('目录更新通知','Directory updates')+'<small>'+info+'</small></div><button type="button" data-mm="push">'+
        (enabled?t('关闭通知','Turn off'):t('开启通知','Turn on'))+'</button></div>';
    }
    function enqueue(action){
      work=work.then(action).catch(()=>message(t('通知设置未能同步，请重试。站内记录已保留。','Could not sync notifications. Retry here. Your history is saved.')));
      return work;
    }
    async function publish(id,subscription,rule,zh){
      const {topic,region,school,requireSchool,exact}=rule.criteria;
      const ok=await call('POST',{token:id,subscription:subscription.toJSON(),criteria:{topic,region,school,requireSchool,exact},zh});
      if(!ok.ok)throw Error('Subscription rejected');
      localStorage.setItem(renewedKey,String(Date.now()));
    }
    function stop(){
      generation++;
      const id=token();
      if(!id)return;
      return enqueue(async()=>{
        let removed=false;
        try{removed=!!(await call('DELETE',{token:id})).ok}catch{}
        try{
          const registration=await navigator.serviceWorker.getRegistration(scope);
          const subscription=await registration?.pushManager.getSubscription();
          if(subscription&&id===token())removed=await subscription.unsubscribe()||removed;
        }catch{}
        if(!removed)throw Error('Could not stop push');
        if(id===token()){localStorage.removeItem(tokenKey);localStorage.removeItem(renewedKey)}
      });
    }
    function sync(watch,zh){
      if(!token())return;
      if(!watch?.enabled||watch.rule.type!=='offers'||!watch.rule.criteria.topic)return stop();
      const id=token();
      return enqueue(async()=>{
        const reg=await navigator.serviceWorker.getRegistration(scope);
        const subscription=await reg?.pushManager.getSubscription();
        if(subscription&&id===token())await publish(id,subscription,watch.rule,zh);
        else if(id===token())localStorage.removeItem(tokenKey);
      });
    }
    async function toggle(rule,zh){
      if(!supported)return;
      message();
      if(token()&&Notification.permission==='granted')return stop();
      const task=++generation;
      const permission=await Notification.requestPermission().catch(()=>'denied');
      if(task!==generation)return;
      if(permission!=='granted'){
        message(t('尚未允许浏览器通知。你仍会收到站内提醒。','Browser permission was not granted. In-app alerts are still on.'));
        return;
      }
      return enqueue(async()=>{
        if(task!==generation)return;
        const {publicKey}=await call('GET');
        if(!publicKey)throw Error('No push key');
        const reg=await navigator.serviceWorker.register(scope+'sw.js',{scope});
        // This worker has a narrow scope and does not control the homepage.
        const worker=reg.installing||reg.waiting;
        if(!reg.active&&worker)await new Promise((resolve,reject)=>{
          const timeout=setTimeout(reject,12000);
          const check=()=>{if(worker.state==='activated'){clearTimeout(timeout);resolve()}};
          worker.addEventListener('statechange',check);check();
        });
        if(task!==generation)return;
        const raw=publicKey.replace(/-/g,'+').replace(/_/g,'/');
        const key=Uint8Array.from(atob(raw.padEnd(Math.ceil(raw.length/4)*4,'=')),ch=>ch.charCodeAt(0));
        const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
        const id=token()||hex();
        if(task!==generation){await sub.unsubscribe();return}
        try{
          localStorage.setItem(tokenKey,id);
          await publish(id,sub,rule,zh);
          if(task===generation)message(t('已开启，浏览器会提醒你查看新增相关项目。','New leads will be sent to this browser.'));
        }catch(error){
          localStorage.removeItem(tokenKey);
          await sub.unsubscribe().catch(()=>{});
          throw error;
        }
      });
    }
    return {html,toggle,stop,sync,due,subscribed:()=>!!token()};
  }
  window.LokaMatchPush={connect};
})();
