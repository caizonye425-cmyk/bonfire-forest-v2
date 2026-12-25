(function(G){
  'use strict';
  let panel,elapsed=0,count=0,fps=0,total=0,mismatch=0;
  G.Debug={
    attach(game){
      window.__bonfireProbe=()=>{
        const s=game.state,h=s.hero,r=game.renderer;
        return {phase:s.phase,hero:{x:h.x,screenX:h.x-s.cameraX,hp:h.hp,state:h.state},cameraX:s.cameraX,
          failedAssets:[...G.Assets.failed],fallbackKeys:G.Assets.aliases,frame:r.frame,total,mismatch,fps,
          canvas:{bitmapH:r.canvas.height/r.dpr,cssH:r.canvas.getBoundingClientRect().height,dpr:r.dpr},
          interactablesInView:[...s.resources,...s.chests].filter(a=>!a.hidden&&!a.depleted&&!a.open&&a.x>=s.cameraX&&a.x<s.cameraX+r.width).length,
          zone:G.World.zoneAt(h.x),layers:r.layers,waveTotal:s.waveTotal};
      };
      if(new URLSearchParams(location.search).get('debug')==='1'){
        panel=document.createElement('pre');panel.id='debug';game.canvas.parentNode.appendChild(panel);
      }
    },
    track(r,s,dt){
      total++;if(dt>0){count++;elapsed+=dt;}
      if(r.frame.shadows!==r.frame.sprites)mismatch++;
      if(elapsed>=.5){fps=Math.round(count/elapsed);elapsed=count=0;}
      if(!panel)return;
      const p=window.__bonfireProbe();
      panel.style.color=mismatch||p.failedAssets.length?'#ff7979':'#ffedce';
      panel.textContent='FPS '+fps+'  影子/本体 '+p.frame.shadows+'/'+p.frame.sprites+'  不符 '+mismatch+
        '\n失败 '+p.failedAssets.length+' '+p.failedAssets.join(',')+'  '+p.zone+'  x '+p.hero.screenX.toFixed(1)+'  镜头 '+p.cameraX.toFixed(1)+
        '\n画布 '+p.canvas.bitmapH+' / CSS '+p.canvas.cssH+'  DPR '+r.dpr;
      if(p.fallbackKeys.length){
        const flag=document.createElement('span');flag.style.color='#ffcb42';
        flag.textContent='\n替代 '+p.fallbackKeys.length+' '+p.frame.keys.filter(k=>p.fallbackKeys.includes(k)).join(' ');
        panel.appendChild(flag);
      }
    }
  };
})(window.BonfireGame);