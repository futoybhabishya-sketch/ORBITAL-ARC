import { AudioRuntimeStatus, AudioSettings, DEFAULT_AUDIO_SETTINGS, SoundId } from '../types/audio';

interface CueMeta {
  path: string;
  gain: number;
  minIntervalMs: number;
  fallbackFreq: number;
  fallbackDuration: number;
}

const CUE_MANIFEST: Record<SoundId, CueMeta> = {
  'ui-click': {
    path: '/audio/interface/ui-click',
    gain: 0.55,
    minIntervalMs: 55,
    fallbackFreq: 980,
    fallbackDuration: 0.05,
  },
  'menu-open': {
    path: '/audio/interface/menu-open',
    gain: 0.65,
    minIntervalMs: 120,
    fallbackFreq: 640,
    fallbackDuration: 0.14,
  },
  'menu-close': {
    path: '/audio/interface/menu-close',
    gain: 0.6,
    minIntervalMs: 120,
    fallbackFreq: 460,
    fallbackDuration: 0.13,
  },
  'section-switch': {
    path: '/audio/interface/section-switch',
    gain: 0.62,
    minIntervalMs: 160,
    fallbackFreq: 560,
    fallbackDuration: 0.16,
  },
  'panel-open': {
    path: '/audio/interface/panel-open',
    gain: 0.68,
    minIntervalMs: 160,
    fallbackFreq: 587,
    fallbackDuration: 0.2,
  },
  'command-palette': {
    path: '/audio/interface/command-palette',
    gain: 0.7,
    minIntervalMs: 180,
    fallbackFreq: 784,
    fallbackDuration: 0.18,
  },
  'satellite-select': {
    path: '/audio/space/satellite-select',
    gain: 0.72,
    minIntervalMs: 130,
    fallbackFreq: 1046,
    fallbackDuration: 0.22,
  },
  'earth-zoom': {
    path: '/audio/space/earth-zoom',
    gain: 0.52,
    minIntervalMs: 180,
    fallbackFreq: 260,
    fallbackDuration: 0.16,
  },
  'orbital-toggle': {
    path: '/audio/space/orbital-toggle',
    gain: 0.68,
    minIntervalMs: 160,
    fallbackFreq: 330,
    fallbackDuration: 0.24,
  },
  fullscreen: {
    path: '/audio/space/fullscreen',
    gain: 0.72,
    minIntervalMs: 250,
    fallbackFreq: 440,
    fallbackDuration: 0.28,
  },
  'watchlist-add': {
    path: '/audio/alerts/watchlist-add',
    gain: 0.72,
    minIntervalMs: 160,
    fallbackFreq: 660,
    fallbackDuration: 0.2,
  },
  'watchlist-remove': {
    path: '/audio/alerts/watchlist-remove',
    gain: 0.65,
    minIntervalMs: 160,
    fallbackFreq: 440,
    fallbackDuration: 0.18,
  },
  'data-refresh': {
    path: '/audio/alerts/data-refresh',
    gain: 0.68,
    minIntervalMs: 400,
    fallbackFreq: 880,
    fallbackDuration: 0.22,
  },
  'api-error': {
    path: '/audio/alerts/api-error',
    gain: 0.66,
    minIntervalMs: 600,
    fallbackFreq: 230,
    fallbackDuration: 0.24,
  },
  'mission-alert': {
    path: '/audio/alerts/mission-alert',
    gain: 0.76,
    minIntervalMs: 350,
    fallbackFreq: 784,
    fallbackDuration: 0.28,
  },
};

const CORE_PRELOAD_CUES: SoundId[] = [
  'ui-click',
  'menu-open',
  'menu-close',
  'section-switch',
  'panel-open',
  'satellite-select',
];

const AMBIENT_BASE_PATH = '/audio/ambient/spacecraft-ambience';
const MAX_CONCURRENT_SFX = 4;

interface ActiveSfxEntry {
  cueId: SoundId;
  stop: (fadeSec?: number) => void;
}

class MissionSoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private interfaceGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;

  private settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };
  private status: AudioRuntimeStatus = 'idle';
  private preferredExt: '.ogg' | '.mp3' = '.mp3';

  private bufferCache = new Map<string, AudioBuffer>();
  private loadingPromises = new Map<string, Promise<AudioBuffer | null>>();
  private lastPlayedAt = new Map<SoundId, number>();
  private activeSfx: ActiveSfxEntry[] = [];

  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientLoading = false;
  private corePreloaded = false;
  private visibilityListenerBound = false;
  private statusListeners = new Set<(status: AudioRuntimeStatus) => void>();

  constructor() {
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      try {
        const probe = document.createElement('audio');
        const canOgg = probe.canPlayType('audio/ogg; codecs="vorbis"');
        this.preferredExt = canOgg === 'probably' || canOgg === 'maybe' ? '.ogg' : '.mp3';
      } catch {
        this.preferredExt = '.mp3';
      }
    }
  }

  public onStatusChange(cb: (status: AudioRuntimeStatus) => void): () => void {
    this.statusListeners.add(cb);
    cb(this.status);
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  private setStatus(next: AudioRuntimeStatus): void {
    if (this.status !== next) {
      this.status = next;
      this.statusListeners.forEach((cb) => cb(next));
    }
  }

  public getStatus(): AudioRuntimeStatus {
    return this.status;
  }

  public updateSettings(next: AudioSettings): void {
    this.settings = { ...next };
    this.applyGainTargets();

    if (!this.settings.enabled || this.settings.muted || !this.settings.ambientEnabled) {
      this.fadeOutAmbient();
    } else if (this.ctx && this.ctx.state === 'running') {
      void this.ensureAmbientPlaying();
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      this.setStatus('unavailable');
      return null;
    }

    try {
      const ctx = new Ctor();
      const master = ctx.createGain();
      const iface = ctx.createGain();
      const ambient = ctx.createGain();

      iface.connect(master);
      ambient.connect(master);
      master.connect(ctx.destination);

      master.gain.value = 0;
      iface.gain.value = this.settings.interfaceVolume;
      ambient.gain.value = 0;

      this.ctx = ctx;
      this.masterGain = master;
      this.interfaceGain = iface;
      this.ambientGain = ambient;

      this.bindVisibilityHandler();
      this.applyGainTargets();
      this.setStatus(ctx.state === 'running' ? 'ready' : 'suspended');
      return ctx;
    } catch {
      this.setStatus('unavailable');
      return null;
    }
  }

  private bindVisibilityHandler(): void {
    if (this.visibilityListenerBound || typeof document === 'undefined') return;
    this.visibilityListenerBound = true;
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handleVisibilityChange = (): void => {
    if (!this.ctx || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    if (document.hidden) {
      this.ambientGain.gain.setTargetAtTime(0, now, 0.12);
    } else if (this.settings.enabled && !this.settings.muted && this.settings.ambientEnabled) {
      this.ambientGain.gain.setTargetAtTime(this.settings.ambientVolume, now, 0.25);
    }
  };

  private applyGainTargets(): void {
    if (!this.ctx || !this.masterGain || !this.interfaceGain || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    const activeMaster = this.settings.enabled && !this.settings.muted ? this.settings.masterVolume : 0;
    this.masterGain.gain.setTargetAtTime(activeMaster, now, 0.035);
    this.interfaceGain.gain.setTargetAtTime(this.settings.interfaceVolume, now, 0.035);

    const targetAmb =
      this.settings.enabled && !this.settings.muted && this.settings.ambientEnabled && !document.hidden
        ? this.settings.ambientVolume
        : 0;
    this.ambientGain.gain.setTargetAtTime(targetAmb, now, 0.18);
  }

  /**
   * Must be invoked inside a user gesture handler (click, keydown, pointerdown).
   */
  public async unlockFromGesture(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      this.setStatus(ctx.state === 'running' ? 'ready' : 'suspended');
      this.applyGainTargets();

      if (this.settings.enabled) {
        this.preloadCoreEffects();
        if (this.settings.ambientEnabled && !this.settings.muted) {
          void this.ensureAmbientPlaying();
        }
      }
      return ctx.state === 'running';
    } catch {
      this.setStatus('suspended');
      return false;
    }
  }

  private preloadCoreEffects(): void {
    if (this.corePreloaded) return;
    this.corePreloaded = true;
    CORE_PRELOAD_CUES.forEach((id) => {
      void this.loadBuffer(CUE_MANIFEST[id].path);
    });
  }

  private async loadBuffer(basePath: string): Promise<AudioBuffer | null> {
    if (this.bufferCache.has(basePath)) {
      return this.bufferCache.get(basePath) || null;
    }
    const existing = this.loadingPromises.get(basePath);
    if (existing) return existing;

    const promise = (async () => {
      const ctx = this.ctx;
      if (!ctx) return null;

      const primaryUrl = `${basePath}${this.preferredExt}`;
      const fallbackExt = this.preferredExt === '.ogg' ? '.mp3' : '.ogg';
      const fallbackUrl = `${basePath}${fallbackExt}`;

      for (const url of [primaryUrl, fallbackUrl]) {
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          this.bufferCache.set(basePath, decoded);
          return decoded;
        } catch {
          // Try next codec or fall back gracefully to synthesized Web Audio tone
        }
      }
      return null;
    })();

    this.loadingPromises.set(basePath, promise);
    const result = await promise;
    this.loadingPromises.delete(basePath);
    return result;
  }

  private async ensureAmbientPlaying(): Promise<void> {
    if (!this.ctx || !this.ambientGain || this.ambientSource || this.ambientLoading) return;
    if (!this.settings.enabled || !this.settings.ambientEnabled || this.settings.muted) return;

    this.ambientLoading = true;
    try {
      const buffer = await this.loadBuffer(AMBIENT_BASE_PATH);
      if (!buffer || !this.ctx || !this.ambientGain) return;
      if (!this.settings.enabled || !this.settings.ambientEnabled || this.settings.muted) return;
      if (this.ambientSource) return;

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(this.ambientGain);
      src.start(0);
      this.ambientSource = src;
      this.applyGainTargets();
    } finally {
      this.ambientLoading = false;
    }
  }

  private fadeOutAmbient(): void {
    if (!this.ctx || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    this.ambientGain.gain.setTargetAtTime(0, now, 0.12);
  }

  public fadeOutAllSfx(): void {
    const entries = [...this.activeSfx];
    entries.forEach((e) => e.stop(0.08));
  }

  public play(id: SoundId, bypassCooldown = false): void {
    if (!this.settings.enabled || this.settings.muted) return;
    if (this.settings.masterVolume <= 0.005 || this.settings.interfaceVolume <= 0.005) return;

    const meta = CUE_MANIFEST[id];
    const nowMs = performance.now();
    const prevMs = this.lastPlayedAt.get(id) || 0;
    if (!bypassCooldown && nowMs - prevMs < meta.minIntervalMs) {
      return;
    }
    this.lastPlayedAt.set(id, nowMs);

    const ctx = this.ensureContext();
    if (!ctx || !this.interfaceGain) return;

    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (ctx.state === 'running') {
          this.setStatus('ready');
          this.applyGainTargets();
        }
      });
    }

    // Stop any previous instance of the exact same cue so cues never double-stack
    this.activeSfx
      .filter((entry) => entry.cueId === id)
      .forEach((entry) => entry.stop(0.03));

    // Enforce global concurrency cap
    while (this.activeSfx.length >= MAX_CONCURRENT_SFX) {
      const oldest = this.activeSfx.shift();
      oldest?.stop(0.03);
    }

    const cachedBuffer = this.bufferCache.get(meta.path);
    if (cachedBuffer) {
      this.triggerBufferNode(id, cachedBuffer, meta.gain);
      return;
    }

    // Start async load for future triggers & play gentle synth fallback immediately if context is running
    void this.loadBuffer(meta.path);
    if (ctx.state === 'running') {
      this.playSynthesizedFallback(id, meta);
    }
  }

  private triggerBufferNode(id: SoundId, buffer: AudioBuffer, cueGain: number): void {
    if (!this.ctx || !this.interfaceGain) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    const gainNode = ctx.createGain();
    src.buffer = buffer;
    gainNode.gain.value = cueGain;
    src.connect(gainNode);
    gainNode.connect(this.interfaceGain);

    let stopped = false;
    const entry: ActiveSfxEntry = {
      cueId: id,
      stop: (fadeSec = 0.04) => {
        if (stopped) return;
        stopped = true;
        try {
          const t = ctx.currentTime;
          gainNode.gain.setTargetAtTime(0, t, Math.max(0.01, fadeSec));
          src.stop(t + fadeSec * 3);
        } catch {
          // Already stopped
        }
        this.activeSfx = this.activeSfx.filter((x) => x !== entry);
      },
    };

    src.onended = () => {
      stopped = true;
      gainNode.disconnect();
      this.activeSfx = this.activeSfx.filter((x) => x !== entry);
    };

    this.activeSfx.push(entry);
    src.start(0);
  }

  private playSynthesizedFallback(id: SoundId, meta: CueMeta): void {
    if (!this.ctx || !this.interfaceGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc.type = id === 'api-error' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(meta.fallbackFreq, now);
    gainNode.gain.setValueAtTime(0.001, now);
    gainNode.gain.linearRampToValueAtTime(meta.gain * 0.25, now + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + meta.fallbackDuration);

    osc.connect(gainNode);
    gainNode.connect(this.interfaceGain);

    let stopped = false;
    const entry: ActiveSfxEntry = {
      cueId: id,
      stop: () => {
        if (stopped) return;
        stopped = true;
        try {
          osc.stop();
        } catch {
          // Ignore
        }
        this.activeSfx = this.activeSfx.filter((x) => x !== entry);
      },
    };

    osc.onended = () => {
      stopped = true;
      gainNode.disconnect();
      this.activeSfx = this.activeSfx.filter((x) => x !== entry);
    };

    this.activeSfx.push(entry);
    osc.start(now);
    osc.stop(now + meta.fallbackDuration + 0.02);
  }

  public dispose(): void {
    this.fadeOutAllSfx();
    if (this.ambientSource) {
      try {
        this.ambientSource.stop();
      } catch {
        // Ignore
      }
      this.ambientSource = null;
    }
    if (this.visibilityListenerBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityListenerBound = false;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.masterGain = null;
    this.interfaceGain = null;
    this.ambientGain = null;
    this.bufferCache.clear();
    this.loadingPromises.clear();
    this.setStatus('idle');
  }
}

export const soundManager = new MissionSoundManager();
