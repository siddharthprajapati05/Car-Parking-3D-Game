export class DriveAudio {
  muted = false;
  nextBeep = 0;
  settings=null;
  wasRunning=false;
  environment(spec,level,indicator,running) {
    if(!this.ctx)return;
    this.pitch=(spec.offroad?.83:spec.style==='boreal'?1.23:1.05)*Math.sqrt(1650/spec.mass);
    this.motor.type=spec.offroad?'triangle':'sawtooth';
    this.ambientFilter.frequency.value=level.wet?1800:level.type==='garage'?180:590;
    const clock=Math.floor(performance.now()/390);
    if(indicator&&running&&clock!==this.tick)this.effect(clock%2?720:480,.055,.034,'triangle');
    this.tick=clock;
    if(this.wasRunning!==running){
      this.effect(running?88:59,.27,.054,'triangle');
      this.wasRunning=running;
    }
    this.ambience.gain.setTargetAtTime(running&&!this.muted?(level.wet?.14:.05)*this.settings.effects/100:0,this.ctx.currentTime,.09);
  }
  shift(){this.effect(166,.083,.048,'triangle')}
  async enable() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    if (!this.ctx) {
      this.ctx = new Context();
      const ctx = this.ctx;
      this.mix=ctx.createGain(); this.mix.gain.value=0; this.mix.connect(ctx.destination);
      this.motor=ctx.createOscillator(); this.motor.type='sawtooth';
      this.motorBody=ctx.createOscillator(); this.motorBody.type='triangle';
      const low=ctx.createBiquadFilter(); low.type='lowpass'; low.frequency.value=265;
      this.motor.connect(low); this.motorBody.connect(low); low.connect(this.mix);
      this.motor.start(); this.motorBody.start();
      const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
      const pcm=noise.getChannelData(0); let last=0;
      for(let i=0;i<pcm.length;i++) {
        last=(last+Math.random()*.045-.0225)*.965; pcm[i]=last*4;
      }
      const loop=ctx.createBufferSource(); loop.buffer=noise; loop.loop=true;
      const filter=ctx.createBiquadFilter(); filter.type='bandpass'; filter.frequency.value=900;
      this.road=ctx.createGain(); this.road.gain.value=0;
      this.ambientFilter=ctx.createBiquadFilter();this.ambientFilter.type='bandpass';
      this.ambience=ctx.createGain();this.ambience.gain.value=0;
      loop.connect(this.ambientFilter).connect(this.ambience).connect(ctx.destination);
      loop.connect(filter); filter.connect(this.road);
      this.road.connect(this.settings?ctx.destination:this.mix);loop.start();
    }
    if (this.ctx.state !== 'running') await this.ctx.resume().catch(()=>{});
  }
  effect(hz, duration, gain, type='sine',channel='effects') {
    const ctx=this.ctx;
    if (!ctx || this.muted) return;
    const voice=ctx.createOscillator(), envelope=ctx.createGain(), now=ctx.currentTime;
    voice.type=type; voice.frequency.value=hz;
    if(this.settings)gain*=this.settings[channel]/75;
    if(gain<=0)return;
    envelope.gain.setValueAtTime(gain,now); envelope.gain.exponentialRampToValueAtTime(.001,now+duration);
    voice.connect(envelope); envelope.connect(ctx.destination);
    voice.start(now); voice.stop(now+duration);
  }
  update(car, active, pedal, distance) {
    const ctx=this.ctx;
    if (!ctx) return;
    const now=ctx.currentTime;
    const rpm=(32 + Math.abs(car.speed)*8 + (pedal ? 14 : 0))*(this.pitch??1);
    this.motor.frequency.setTargetAtTime(rpm,now,.09);
    this.motorBody.frequency.setTargetAtTime(rpm*.51,now,.09);
    this.mix.gain.setTargetAtTime(active&&!this.muted ? (.045+Number(pedal)*.027)*(this.settings?this.settings.engine/60:1) : 0,now,.075);
    const friction=Math.abs(car.speed)*.12+car.slip*1.4+(car.brake?Math.abs(car.speed)*.24:0);
    const volume=this.settings?(active&&!this.muted?.045*this.settings.effects/75:0):1;
    this.road.gain.setTargetAtTime(friction*volume,now,.09);
    if (active && distance<2.6 && now>this.nextBeep) {
      this.effect(distance<.6 ? 1020 : 820,.105,.048,'sine','sensors');
      this.nextBeep=now+Math.max(.15,distance*.35);
    }
    if (active && car.hit>.3 && now>(this.lastImpact??-1)+.09) {
      this.lastImpact=now;
      this.effect(Math.max(34,58-car.hit*2),.24,Math.min(.17,.035*car.hit),'triangle');
      if(this.settings)this.effect(133,.12,.038,'sawtooth');
    }
  }
}
