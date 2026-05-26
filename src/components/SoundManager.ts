export class SoundManager {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private driftWhiteNoise: AudioWorkletNode | ScriptProcessorNode | null = null;
  private driftGain: GainNode | null = null;

  private nitroOsc: OscillatorNode | null = null;
  private nitroGain: GainNode | null = null;

  private isMuted: boolean = false;
  private isInitialized: boolean = false;

  constructor() {
    // Audio is loaded lazily on user interaction
  }

  public init() {
    if (this.isInitialized) return;

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AudioCtx();
      
      this.setupEngineSound();
      this.setupDriftSound();
      this.setupNitroSound();

      this.isInitialized = true;
    } catch (e) {
      console.warn("Web Audio API not supported or blocked in iframe:", e);
    }
  }

  private setupEngineSound() {
    if (!this.ctx) return;

    // We use a Sawtooth oscillator to mimic raw engine cylinder strokes
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = "sawtooth";

    // Set filter to cut out harsh highs for a realistic deep growling rumble
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = "lowpass";
    this.engineFilter.frequency.setValueAtTime(150, this.ctx.currentTime);
    this.engineFilter.Q.setValueAtTime(3.0, this.ctx.currentTime);

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.setValueAtTime(0.001, this.ctx.currentTime); // Start quiet

    this.engineOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);

    this.engineOsc.start(0);
  }

  private setupDriftSound() {
    if (!this.ctx) return;

    // Screech sound using white-noise simulation
    this.driftGain = this.ctx.createGain();
    this.driftGain.gain.setValueAtTime(0, this.ctx.currentTime);

    // Simple procedural noise buffer
    const bufferSize = 2 * this.ctx.sampleRate;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const whiteNoiseNode = this.ctx.createBufferSource();
    whiteNoiseNode.buffer = noiseBuffer;
    whiteNoiseNode.loop = true;

    // Highpass filter to make noise sound like rubber screeching
    const highpass = this.ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.setValueAtTime(1000, this.ctx.currentTime);
    highpass.Q.setValueAtTime(1.5, this.ctx.currentTime);

    whiteNoiseNode.connect(highpass);
    highpass.connect(this.driftGain);
    this.driftGain.connect(this.ctx.destination);

    whiteNoiseNode.start(0);
  }

  private setupNitroSound() {
    if (!this.ctx) return;

    this.nitroOsc = this.ctx.createOscillator();
    this.nitroOsc.type = "sine";
    this.nitroOsc.frequency.setValueAtTime(440, this.ctx.currentTime);

    this.nitroGain = this.ctx.createGain();
    this.nitroGain.gain.setValueAtTime(0, this.ctx.currentTime);

    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.setValueAtTime(800, this.ctx.currentTime);

    this.nitroOsc.connect(bandpass);
    bandpass.connect(this.nitroGain);
    this.nitroGain.connect(this.ctx.destination);

    this.nitroOsc.start(0);
  }

  public updateEngine(speedRatio: number, isAccelerating: boolean) {
    if (!this.isInitialized || this.isMuted || !this.ctx || !this.engineOsc || !this.engineGain || !this.engineFilter) return;

    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }

    // Realistic RPM calculations with automatic gear shifts:
    // Speed ranges from 0.0 to 1.0. Let's divide it into 4 virtual gears.
    const gears = [0.25, 0.5, 0.75, 1.0];
    let currentGear = 0;
    while (currentGear < gears.length && speedRatio > gears[currentGear]) {
      currentGear++;
    }

    const prevGearLimit = currentGear === 0 ? 0 : gears[currentGear - 1];
    const nextGearLimit = gears[currentGear] || 1.0;
    const gearProgress = (speedRatio - prevGearLimit) / (nextGearLimit - prevGearLimit);

    // RPM runs from idle speed around 60 to max gear screaming speed around 220
    const baseFreq = 50 + currentGear * 12;
    const targetFreq = baseFreq + gearProgress * 110 + (isAccelerating ? 25 : 0);

    // Smooth transition
    this.engineOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.05);

    // Adjust filter cutoff to match RPM density
    this.engineFilter.frequency.setTargetAtTime(targetFreq * 2.8, this.ctx.currentTime, 0.05);

    // Engine volume increases when accelerating
    const volume = this.isMuted ? 0 : (0.05 + speedRatio * 0.12 + (isAccelerating ? 0.08 : 0));
    this.engineGain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.08);
  }

  public updateDrift(isDrifting: boolean, speed: number) {
    if (!this.isInitialized || this.isMuted || !this.driftGain || !this.ctx) return;

    const targetVolume = isDrifting && speed > 2 ? Math.min(0.12, (speed - 2) * 0.04) : 0;
    this.driftGain.gain.setTargetAtTime(targetVolume, this.ctx.currentTime, 0.05);
  }

  public updateNitro(isNitroActive: boolean) {
    if (!this.isInitialized || this.isMuted || !this.nitroGain || !this.nitroOsc || !this.ctx) return;

    const targetVolume = isNitroActive ? 0.08 : 0;
    this.nitroGain.gain.setTargetAtTime(targetVolume, this.ctx.currentTime, 0.05);
    
    if (isNitroActive) {
      // Modulate frequency slightly to sound like jet thrust
      const mod = 300 + Math.sin(Date.now() * 0.05) * 45;
      this.nitroOsc.frequency.setValueAtTime(mod, this.ctx.currentTime);
    }
  }

  public playCrash(speed: number) {
    if (!this.isInitialized || this.isMuted || !this.ctx) return;

    try {
      const crashOsc = this.ctx.createOscillator();
      const crashFilter = this.ctx.createBiquadFilter();
      const crashGain = this.ctx.createGain();

      crashOsc.type = "triangle";
      crashOsc.frequency.setValueAtTime(80 + Math.random() * 40, this.ctx.currentTime);

      crashFilter.type = "lowpass";
      crashFilter.frequency.setValueAtTime(200, this.ctx.currentTime);

      crashGain.gain.setValueAtTime(Math.min(0.35, speed * 0.05), this.ctx.currentTime);
      crashGain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.5);

      crashOsc.connect(crashFilter);
      crashFilter.connect(crashGain);
      crashGain.connect(this.ctx.destination);

      crashOsc.start();
      crashOsc.stop(this.ctx.currentTime + 0.6);
    } catch (e) {
      // safe bypass
    }
  }

  public setMute(muted: boolean) {
    this.isMuted = muted;
    if (muted && this.isInitialized) {
      if (this.engineGain) this.engineGain.gain.setValueAtTime(0, this.ctx?.currentTime || 0);
      if (this.driftGain) this.driftGain.gain.setValueAtTime(0, this.ctx?.currentTime || 0);
      if (this.nitroGain) this.nitroGain.gain.setValueAtTime(0, this.ctx?.currentTime || 0);
    }
  }

  public getMuted() {
    return this.isMuted;
  }
}

// Singleton global manager
export const gameSoundManager = new SoundManager();
