/* Termit Kaçışı – çevrimiçi bağlantı (PeerJS / WebRTC).
   Oyunun beklediği "room" arayüzünü taklit eder: join(name) -> presence / peers / leave.
   İlk giren oyuncu odanın merkezi (relay) olur, diğerleri ona bağlanır. */
(function(){
  'use strict';
  window.TK_FAIL=['Bağlantı kurulamadı.','İnternet bağlantını kontrol edip birkaç saniye sonra','tekrar dene. Olmazsa aynı kodla ayrı ayrı koşup','skorlarınızı karşılaştırabilirsiniz!'];
  if(!window.Peer){window.claude={use:async()=>null};return;}
  const PREFIX='termitkacisi-v1-';
  const clean=o=>{try{const j=JSON.stringify(o);return j.length>4096?{}:JSON.parse(j);}catch(e){return{};}};
  function makeRoom(name){
    return new Promise((resolve,reject)=>{
      const hostId=PREFIX+String(name).replace(/[^a-z0-9-]/gi,'').slice(0,40);
      const R={me:null,pres:{},peers:new Map(),conns:new Map(),host:false,hostConn:null,peer:null,closed:false,settled:false};
      const setPeer=(id,pr)=>{const old=R.peers.get(id),c=clean(pr),same=old&&JSON.stringify(old.presence)===JSON.stringify(c);R.peers.set(id,{presence:Object.freeze(c),updatedAt:same?old.updatedAt:Date.now()});};
      const table=()=>{const t={};t[R.me]=R.pres;for(const[id,v]of R.peers)t[id]=v.presence;return t;};
      const broadcast=()=>{const msg={t:'tbl',tbl:table()};for(const c of R.conns.values())if(c.open)try{c.send(msg);}catch(e){}};
      const done=()=>{if(!R.settled){R.settled=true;resolve(api);}};
      const fail=why=>{if(!R.settled){R.settled=true;try{R.peer&&R.peer.destroy();}catch(e){}reject({code:'upstream_error',message:String(why)});}};
      function asHost(){
        const p=new Peer(hostId,{debug:0});R.peer=p;
        p.on('open',id=>{R.me=id;R.host=true;done();});
        p.on('connection',c=>{
          c.on('open',()=>{R.conns.set(c.peer,c);broadcast();});
          c.on('data',d=>{if(d&&d.t==='p'){setPeer(c.peer,d.p||{});broadcast();}});
          c.on('close',()=>{R.conns.delete(c.peer);R.peers.delete(c.peer);broadcast();});
          c.on('error',()=>{});
        });
        p.on('error',e=>{if(e&&e.type==='unavailable-id'){try{p.destroy();}catch(_){}asGuest();}else if(!R.settled)fail(e&&e.type);});
      }
      function asGuest(){
        const p=new Peer({debug:0});R.peer=p;
        p.on('open',id=>{R.me=id;const c=p.connect(hostId,{reliable:true});R.hostConn=c;
          c.on('open',()=>{done();try{c.send({t:'p',p:R.pres});}catch(e){}});
          c.on('data',d=>{if(d&&d.t==='tbl'&&d.tbl&&typeof d.tbl==='object'){const seen=new Set();for(const id of Object.keys(d.tbl)){if(id===R.me)continue;seen.add(id);setPeer(id,d.tbl[id]);}for(const id of [...R.peers.keys()])if(!seen.has(id))R.peers.delete(id);}});
          c.on('close',()=>{R.peers.clear();R.hostConn=null;if(!R.closed){try{p.destroy();}catch(e){}R.settled=true;setTimeout(()=>{if(!R.closed){R.settled=true;reclaim();}},400+Math.random()*600);}});
          c.on('error',()=>{});
        });
        p.on('error',e=>{if(e&&e.type==='peer-unavailable'){try{p.destroy();}catch(_){}if(!R.settled)asHost();else reclaim();}else if(!R.settled)fail(e&&e.type);});
        setTimeout(()=>{if(!R.settled)fail('timeout');},15000);
      }
      function reclaim(){ // host left: someone takes over the room
        const p=new Peer(hostId,{debug:0});R.peer=p;R.host=false;
        p.on('open',id=>{R.me=id;R.host=true;p.on('connection',c=>{c.on('open',()=>{R.conns.set(c.peer,c);broadcast();});c.on('data',d=>{if(d&&d.t==='p'){setPeer(c.peer,d.p||{});broadcast();}});c.on('close',()=>{R.conns.delete(c.peer);R.peers.delete(c.peer);broadcast();});});});
        p.on('error',e=>{if(e&&e.type==='unavailable-id'){try{p.destroy();}catch(_){}R.settled=true;const q=new Peer({debug:0});R.peer=q;q.on('open',id=>{R.me=id;const c=q.connect(hostId,{reliable:true});R.hostConn=c;c.on('open',()=>{try{c.send({t:'p',p:R.pres});}catch(e){}});c.on('data',d=>{if(d&&d.t==='tbl'){R.peers.clear();for(const id of Object.keys(d.tbl))if(id!==R.me)setPeer(id,d.tbl[id]);}});});}});
      }
      let lastSend=0,pending=null;
      const push=()=>{pending=null;lastSend=Date.now();if(R.host)broadcast();else if(R.hostConn&&R.hostConn.open)try{R.hostConn.send({t:'p',p:R.pres});}catch(e){}};
      const api={name,
        presence(patch){for(const k in patch){if(patch[k]===null)delete R.pres[k];else R.pres[k]=patch[k];}
          if('st' in patch||'go' in patch){if(pending)clearTimeout(pending);push();return Promise.resolve();}
          const wait=Math.max(0,60-(Date.now()-lastSend));if(!pending)pending=setTimeout(push,wait);return Promise.resolve();},
        peers(){const out=[{peer:R.me||'me',by:null,isMe:true,sameTab:true,kind:'viewer',guest:false,presence:Object.freeze({...R.pres}),updatedAt:Date.now()}];
          for(const[id,v]of R.peers)out.push({peer:id,by:null,isMe:false,sameTab:false,kind:'viewer',guest:false,presence:v.presence,updatedAt:v.updatedAt});return out;},
        leave(){R.closed=true;try{R.peer&&R.peer.destroy();}catch(e){}return Promise.resolve();},
        emit(){return Promise.resolve();},on(){return()=>{};},onPeers(){return()=>{};},connected(){return true;},onConnection(){return()=>{};}};
      asHost();
    });
  }
  const ns={join:makeRoom};
  window.claude={use:async n=>n==='room'?ns:null};
})();
