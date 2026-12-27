// İzin verildiğinde açık site sekmesinden gelen uyarıları mobil tarayıcıda göster.
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil((async()=>{
    const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true})
    const tab=tabs.find(t=>new URL(t.url).pathname==='/')
    if(tab)return tab.focus()
    return self.clients.openWindow('/')
  })())
})
