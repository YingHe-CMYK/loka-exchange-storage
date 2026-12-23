// No fetch handler. No buyer data in system notifications or URLs.
self.addEventListener('push',event=>{
  let payload={};
  try{payload=event.data?.json()||{}}catch{}
  event.waitUntil(Promise.all([
    self.registration.showNotification(payload.title||'Loka Exchange',{
      body:payload.body||'New related projects. Review the details in Matching Agent.',
      tag:'loka-new-projects'
    }),
    self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
      for(const client of list)if(new URL(client.url).pathname==='/')client.postMessage({type:'refresh-matching'});
    })
  ]));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const list=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const home=list.find(client=>client.url===self.location.origin+'/');
    if(home){home.postMessage({type:'refresh-matching'});await home.focus()}
    else await self.clients.openWindow('/');
  })());
});
