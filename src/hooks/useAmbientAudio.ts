import { useCallback, useEffect, useRef, useState } from 'react';

interface AmbientAudioNodes {
  ctx: AudioContext;
  masterGain: GainNode;
  noiseBuffer: AudioBuffer;
}

export function useAmbientAudio() {
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [audioUnavailable, setAudioUnavailable] = useState(false);
  const nodesRef = useRef<AmbientAudioNodes | null>(null);
  const whisperTimerRef = useRef<number | null>(null);
  const enabledRef = useRef(false);

  const initGraph = useCallback((): AmbientAudioNodes | null => {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return null;

    const ctx = new AudioCtor();
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(ctx.destination);

    // Low detuned chapel drone
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 145;
    droneFilter.Q.value = 2.4;
    droneFilter.connect(masterGain);

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.16;
    droneGain.connect(droneFilter);

    const freqs = [51.9, 52.65, 77.8];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 2 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = idx === 2 ? 0.25 : 0.45;
      osc.connect(g);
      g.connect(droneGain);
      osc.start();
    });

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 48;
    lfo.connect(lfoGain);
    lfoGain.connect(droneFilter.frequency);
    lfo.start();

    // Soft pink-ish noise buffer for distant wind & hushed whispers
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const noiseBuffer = ctx.createBuffer(1, length, sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.05) * 0.8;
    }

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 320;
    windFilter.Q.value = 1.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.05;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windSrc.start();

    return { ctx, masterGain, noiseBuffer };
  }, []);

  const triggerWhisper = useCallback(() => {
    const nodes = nodesRef.current;
    if (!enabledRef.current || !nodes) return;

    const { ctx, masterGain, noiseBuffer } = nodes;
    const now = ctx.currentTime;
    const dur = 1.5 + Math.random() * 1.4;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.playbackRate.value = 0.82 + Math.random() * 0.35;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 650;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 5.5;
    bp.frequency.setValueAtTime(980 + Math.random() * 350, now);
    bp.frequency.exponentialRampToValueAtTime(620 + Math.random() * 480, now + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.055, now + dur * 0.3);
    env.gain.exponentialRampToValueAtTime(0.018, now + dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.045, now + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(env);

    if (typeof ctx.createStereoPanner === 'function') {
      const pan = ctx.createStereoPanner();
      pan.pan.setValueAtTime((Math.random() - 0.5) * 1.4, now);
      env.connect(pan);
      pan.connect(masterGain);
    } else {
      env.connect(masterGain);
    }

    src.start(now, Math.random() * 1.2, dur + 0.1);
  }, []);

  const scheduleWhisper = useCallback(() => {
    if (whisperTimerRef.current !== null) {
      window.clearTimeout(whisperTimerRef.current);
    }
    if (!enabledRef.current) return;
    whisperTimerRef.current = window.setTimeout(() => {
      triggerWhisper();
      scheduleWhisper();
    }, 5500 + Math.random() * 7500);
  }, [triggerWhisper]);

  const toggleSound = useCallback(() => {
    if (!nodesRef.current) {
      const created = initGraph();
      if (!created) {
        setAudioUnavailable(true);
        return;
      }
      nodesRef.current = created;
    }

    const { ctx, masterGain } = nodesRef.current;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const next = !enabledRef.current;
    enabledRef.current = next;
    setSoundEnabled(next);

    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(next ? 0.42 : 0.0001, now, 0.28);

    if (next) {
      scheduleWhisper();
    } else if (whisperTimerRef.current !== null) {
      window.clearTimeout(whisperTimerRef.current);
      whisperTimerRef.current = null;
    }
  }, [initGraph, scheduleWhisper]);

  const dimForEnding = useCallback(() => {
    const nodes = nodesRef.current;
    if (enabledRef.current && nodes) {
      nodes.masterGain.gain.cancelScheduledValues(nodes.ctx.currentTime);
      nodes.masterGain.gain.setTargetAtTime(0.08, nodes.ctx.currentTime, 0.4);
      if (whisperTimerRef.current !== null) {
        window.clearTimeout(whisperTimerRef.current);
        whisperTimerRef.current = null;
      }
    }
  }, []);

  const restoreAfterEnding = useCallback(() => {
    const nodes = nodesRef.current;
    if (enabledRef.current && nodes) {
      nodes.masterGain.gain.setTargetAtTime(0.42, nodes.ctx.currentTime, 0.35);
      scheduleWhisper();
    }
  }, [scheduleWhisper]);

  useEffect(() => {
    return () => {
      if (whisperTimerRef.current !== null) {
        window.clearTimeout(whisperTimerRef.current);
      }
      if (nodesRef.current) {
        void nodesRef.current.ctx.close();
      }
    };
  }, []);

  return {
    soundEnabled,
    audioUnavailable,
    toggleSound,
    dimForEnding,
    restoreAfterEnding,
  };
}
