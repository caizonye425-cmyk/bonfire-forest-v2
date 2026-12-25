(function(G){
  'use strict';
  const C=G.CONFIG,K=C.CAMERA;
  function reset(s,w){
    s.cameraX=Math.max(0,Math.min(C.WORLD_WIDTH-w,s.hero.x-w/2));
    s.cam={v:0,dir:0,look:0,still:0,target:s.cameraX};
  }
  function tick(s,w,dt){
    const a=s.cam,h=s.hero,x=h.x-s.cameraX;
    const dir=Math.sign(h.vx);
    a.still=dir?0:a.still+dt;
    if(a.dir&&dir&&dir!==a.dir){a.dir=0;a.target=s.cameraX;a.v=0;a.look=0;}
    const side=x>K.DEAD_R*w?1:x<K.DEAD_L*w?-1:0;
    if(side&&(!dir||side===dir)){
      if(!a.dir&&dir)a.v=h.vx;
      a.dir=side;
      s.hasMovedOnce=true;
    }
    if(a.dir&&dir){
      a.look=Math.min(1,a.look+dt/.5);
      const edge=a.dir===1?K.DEAD_R:K.DEAD_L;
      // Compensate for spring lag while the half-second look-ahead ramps up.
      const lead=a.look*w*K.LOOKAHEAD;
      a.target=h.x-w*edge+a.dir*(lead+Math.abs(h.vx)*.10*(1-a.look));
    }
    if(!dir){a.dir=0;a.look=0;if(side)a.target=h.x-w*(side===1?K.DEAD_R:K.DEAD_L);}
    if(a.still>=K.CAMP_SETTLE&&Math.abs(h.x-C.CAMP_X)<=190) a.target=C.CAMP_X-w/2;
    const danger=s.monsters.find(m=>!m.dead&&['alert','windup'].includes(m.mode));
    if(danger)a.target=(danger.x+h.x-w)/2;
    // Analytic critically damped spring, invariant to refresh rate.
    const omega=2/K.SMOOTH,delta=s.cameraX-a.target,e=Math.exp(-omega*dt);
    const b=(a.v+omega*delta)*dt;
    a.v=(a.v-omega*b)*e;
    s.cameraX=Math.max(0,Math.min(C.WORLD_WIDTH-w,a.target+(delta+b)*e));
  }
  function shake(s){return s.shakeTimer>0?(Math.random()-.5)*s.shakePower:0;}
  G.Camera={reset,tick,shake};
})(window.BonfireGame);