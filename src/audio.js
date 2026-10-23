export class RanchAudio {
 constructor(){this.ctx=null;this.muted=localStorage.getItem('muu-muted')==='true';this.master=null;}
 async init(){if(!this.ctx){this.ctx=new (window.AudioContext||window.webkitAudioContext)();this.master=this.ctx.createGain();this.master.gain.value=this.muted?0:.55;this.master.connect(this.ctx.destination);}if(this.ctx.state==='suspended')await this.ctx.resume();}
 toggle(){this.muted=!this.muted;localStorage.setItem('muu-muted',String(this.muted));if(this.ctx)this.master.gain.setTargetAtTime(this.muted?0:.55,this.ctx.currentTime,.1);return this.muted;}
 tone(freq,duration=.15,type='sine',volume=.15,delay=0,end=freq){if(!this.ctx)return;const t=this.ctx.currentTime+delay,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),t+duration);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(volume,t+.025);g.gain.exponentialRampToValueAtTime(.001,t+duration);o.connect(g);g.connect(this.master);o.start(t);o.stop(t+duration+.03);}
 noise(duration,volume,filter=1500){if(!this.ctx)return;const t=this.ctx.currentTime,b=this.ctx.createBuffer(1,this.ctx.sampleRate*duration,this.ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;const s=this.ctx.createBufferSource(),g=this.ctx.createGain(),f=this.ctx.createBiquadFilter();s.buffer=b;f.type='bandpass';f.frequency.value=filter;f.Q.value=.6;g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.001,t+duration);s.connect(f);f.connect(g);g.connect(this.master);s.start();}
 moo(){if(!this.ctx)return;const t=this.ctx.currentTime;for(let k=1;k<7;k++){const o=this.ctx.createOscillator(),g=this.ctx.createGain(),f=this.ctx.createBiquadFilter();o.type='sine';o.frequency.setValueAtTime(110*k,t);o.frequency.exponentialRampToValueAtTime(150*k,t+.18);o.frequency.exponentialRampToValueAtTime(82*k,t+1.05);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.44/(k*k),t+.12);g.gain.setValueAtTime(.31/(k*k),t+.45);g.gain.exponentialRampToValueAtTime(.001,t+1.15);f.type='lowpass';f.frequency.value=650;o.connect(f);f.connect(g);g.connect(this.master);o.start(t);o.stop(t+1.35);}}
 throw(){this.noise(.3,.15,1800);this.tone(230,.18,'sine',.07,0,90);}
 switch(){this.tone(750,.06,'triangle',.08);this.tone(1000,.07,'sine',.04,.04);}
 success(){[392,494,587,784].forEach((f,i)=>this.tone(f,.35,'sine',.2,i*.08));this.noise(.5,.08,5000);}
 miss(){this.tone(190,.2,'triangle',.12,0,105);}
 tick(){this.tone(640,.07,'sine',.06);}
}
