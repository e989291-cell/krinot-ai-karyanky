import {
  AudioAsset,
  AutoDuckingConfig,
  MusicScore,
  TimelineClip,
  TimelineProject,
  TrackFX,
  TrackId,
  VoiceEffectsConfig,
} from "../types/studio";

let sharedCtx: AudioContext | null = null;
export function getAudioContext(): AudioContext {
  if (!sharedCtx || sharedCtx.state === "closed") {
    sharedCtx = new AudioContext();
  }
  return sharedCtx;
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function decodeBase64ToAudioBuffer(base64: string): Promise<AudioBuffer> {
  const bytes = base64ToUint8Array(base64);
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const ctx = getAudioContext();
  return await ctx.decodeAudioData(arrayBuffer as ArrayBuffer);
}

export async function decodeBlobToAudioBuffer(blob: Blob): Promise<AudioBuffer> {
  const arrayBuffer = await blob.arrayBuffer();
  const ctx = getAudioContext();
  return await ctx.decodeAudioData(arrayBuffer);
}

export function extractWaveformPeaks(buffer: AudioBuffer, numSamples = 120): number[] {
  const channel = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(channel.length / numSamples));
  const peaks: number[] = [];
  for (let i = 0; i < numSamples; i++) {
    const start = i * blockSize;
    const end = Math.min(channel.length, start + blockSize);
    let max = 0;
    for (let j = start; j < end; j++) {
      const abs = Math.abs(channel[j]);
      if (abs > max) max = abs;
    }
    peaks.push(Math.min(1, max));
  }
  return peaks;
}

export function encodeAudioBufferToWav(
  buffer: AudioBuffer,
  startSec = 0,
  endSec = buffer.duration
): { wavBlob: Blob; wavBase64: string; durationSec: number } {
  const sampleRate = buffer.sampleRate;
  const startSample = Math.max(0, Math.floor(startSec * sampleRate));
  const endSample = Math.min(buffer.length, Math.floor(endSec * sampleRate));
  const numFrames = Math.max(1, endSample - startSample);
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const bytesPerSample = 2;
  const dataSize = numFrames * numChannels * bytesPerSample;
  const totalSize = 44 + dataSize;
  const arrayBuffer = new ArrayBuffer(totalSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][startSample + i] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  const bytes = new Uint8Array(arrayBuffer);
  const wavBlob = new Blob([bytes], { type: "audio/wav" });
  const wavBase64 = uint8ArrayToBase64(bytes);
  return {
    wavBlob,
    wavBase64,
    durationSec: numFrames / sampleRate,
  };
}

export async function encodeBase64ToYemotWav(
  base64Audio: string
): Promise<{ wavBlob: Blob; wavBase64: string; durationSec: number }> {
  const sourceBuffer = await decodeBase64ToAudioBuffer(base64Audio);
  const targetRate = 8000;
  const targetLength = Math.max(1, Math.ceil(sourceBuffer.duration * targetRate));
  const offline = new OfflineAudioContext(1, targetLength, targetRate);
  const src = offline.createBufferSource();
  src.buffer = sourceBuffer;
  src.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();
  return encodeAudioBufferToWav(rendered);
}

export type MusicCurveMode = "steady" | "swell_end" | "swell_wave" | "up_down_up";

function applyDynamicEnvelope(
  gainParam: AudioParam,
  totalDur: number,
  introSec: number,
  speechEnd: number,
  baseVol: number,
  duckedVol: number,
  autoDuck: boolean,
  fadeInSec: number,
  fadeOutSec: number,
  curveMode: MusicCurveMode
) {
  const safeFadeIn = Math.max(0.05, Math.min(fadeInSec, totalDur * 0.45));
  const safeFadeOut = Math.max(0.08, Math.min(fadeOutSec, totalDur * 0.45));
  const bodyLevel = autoDuck ? duckedVol : baseVol;
  const stepSec = 0.25;
  const steps = Math.max(4, Math.ceil(totalDur / stepSec));

  gainParam.setValueAtTime(0.0001, 0);

  for (let i = 1; i <= steps; i++) {
    const t = Math.min(totalDur, i * stepSec);
    const ratio = totalDur > 0 ? t / totalDur : 0;

    // Fade in / out multipliers
    const inMult = t < safeFadeIn ? t / safeFadeIn : 1;
    const outMult = t > totalDur - safeFadeOut ? Math.max(0, (totalDur - t) / safeFadeOut) : 1;

    // Speech ducking window
    const inSpeech = t >= Math.max(0.05, introSec) && t <= speechEnd;
    let level = inSpeech ? bodyLevel : baseVol;

    if (curveMode === "swell_end") {
      const swell = ratio < 0.55 ? 0.65 + (ratio / 0.55) * 0.3 : 0.95 + ((ratio - 0.55) / 0.45) * 0.7;
      level = level * Math.min(1.6, swell);
    } else if (curveMode === "swell_wave") {
      const wave = 0.72 + 0.42 * (0.5 + 0.5 * Math.sin(ratio * Math.PI * 4 - Math.PI / 2));
      level = level * wave;
    } else if (curveMode === "up_down_up") {
      if (ratio < 0.22) {
        level = baseVol * 1.1;
      } else if (ratio > 0.76) {
        const up = (ratio - 0.76) / 0.24;
        level = bodyLevel + (baseVol * 1.25 - bodyLevel) * up;
      } else {
        level = bodyLevel * 0.85;
      }
    }

    const finalGain = Math.max(0.0001, Math.min(1.5, level * inMult * outMult));
    gainParam.linearRampToValueAtTime(finalGain, t);
  }
}

export async function mixVoiceAndMusicToWav(options: {
  voiceBase64: string;
  musicBase64: string;
  voiceVolume: number;
  musicVolume: number;
  autoDuck: boolean;
  duckDepthDb?: number;
  introSec?: number;
  outroSec?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  curveMode?: MusicCurveMode;
  secondMusicBase64?: string;
  switchAtRatio?: number;
  crossfadeSec?: number;
}): Promise<{ wavBlob: Blob; wavBase64: string; durationSec: number; peaks: number[] }> {
  const [voiceBuf, musicBuf, secondMusicBuf] = await Promise.all([
    decodeBase64ToAudioBuffer(options.voiceBase64),
    decodeBase64ToAudioBuffer(options.musicBase64),
    options.secondMusicBase64
      ? decodeBase64ToAudioBuffer(options.secondMusicBase64)
      : Promise.resolve(null),
  ]);

  const introSec = Math.max(0, Math.min(4, options.introSec ?? 0.6));
  const outroSec = Math.max(0.2, Math.min(6, options.outroSec ?? 1.4));
  const fadeInSec = Math.max(0.05, Math.min(4, options.fadeInSec ?? 0.45));
  const fadeOutSec = Math.max(0.1, Math.min(5, options.fadeOutSec ?? 1.2));
  const curveMode: MusicCurveMode = options.curveMode ?? "steady";
  const speechEnd = introSec + voiceBuf.duration;
  const totalDur = Math.max(1, speechEnd + outroSec);
  const sampleRate = 44100;

  const offline = new OfflineAudioContext(2, Math.ceil(totalDur * sampleRate), sampleRate);
  const master = offline.createGain();
  master.gain.value = 0.96;

  const limiter = offline.createDynamicsCompressor();
  limiter.threshold.value = -1.5;
  limiter.ratio.value = 10;
  master.connect(limiter);
  limiter.connect(offline.destination);

  // Voice source
  const voiceSrc = offline.createBufferSource();
  voiceSrc.buffer = voiceBuf;
  const voiceGain = offline.createGain();
  voiceGain.gain.value = options.voiceVolume;
  voiceSrc.connect(voiceGain);
  voiceGain.connect(master);
  voiceSrc.start(introSec);

  const baseMusicVol = Math.max(0.001, options.musicVolume);
  const duckedVol = options.autoDuck
    ? baseMusicVol * dbToGain(options.duckDepthDb ?? -11)
    : baseMusicVol;

  // Dynamic music bus holding either 1 looping track or 2 crossfaded tracks
  const musicBus = offline.createGain();
  applyDynamicEnvelope(
    musicBus.gain,
    totalDur,
    introSec,
    speechEnd,
    baseMusicVol,
    duckedVol,
    options.autoDuck,
    fadeInSec,
    fadeOutSec,
    curveMode
  );
  musicBus.connect(master);

  // Track 1
  const musicSrc1 = offline.createBufferSource();
  musicSrc1.buffer = musicBuf;
  musicSrc1.loop = true;

  if (secondMusicBuf) {
    const switchRatio = Math.max(0.2, Math.min(0.8, options.switchAtRatio ?? 0.5));
    const crossfadeSec = Math.max(0.4, Math.min(4.0, options.crossfadeSec ?? 1.8));
    const switchCenter = totalDur * switchRatio;
    const xStart = Math.max(0.1, switchCenter - crossfadeSec / 2);
    const xEnd = Math.min(totalDur - 0.1, switchCenter + crossfadeSec / 2);

    const g1 = offline.createGain();
    g1.gain.setValueAtTime(1, 0);
    g1.gain.setValueAtTime(1, xStart);
    g1.gain.linearRampToValueAtTime(0.0001, xEnd);
    musicSrc1.connect(g1);
    g1.connect(musicBus);
    musicSrc1.start(0);
    musicSrc1.stop(Math.min(totalDur, xEnd + 0.05));

    const musicSrc2 = offline.createBufferSource();
    musicSrc2.buffer = secondMusicBuf;
    musicSrc2.loop = true;
    const g2 = offline.createGain();
    g2.gain.setValueAtTime(0.0001, 0);
    g2.gain.setValueAtTime(0.0001, xStart);
    g2.gain.linearRampToValueAtTime(1, xEnd);
    g2.gain.setValueAtTime(1, totalDur);
    musicSrc2.connect(g2);
    g2.connect(musicBus);
    musicSrc2.start(xStart);
    musicSrc2.stop(totalDur);
  } else {
    musicSrc1.connect(musicBus);
    musicSrc1.start(0);
    musicSrc1.stop(totalDur);
  }

  const rendered = await offline.startRendering();
  const peaks = extractWaveformPeaks(rendered, 120);
  const { wavBlob, wavBase64, durationSec } = encodeAudioBufferToWav(rendered);
  return { wavBlob, wavBase64, durationSec, peaks };
}

function findTrimmedBounds(buffer: AudioBuffer, threshold = 0.008): { startSec: number; endSec: number } {
  const data = buffer.getChannelData(0);
  const sr = buffer.sampleRate;
  let first = 0;
  let last = data.length - 1;

  for (let i = 0; i < data.length; i++) {
    if (Math.abs(data[i]) >= threshold) {
      first = i;
      break;
    }
  }
  for (let i = data.length - 1; i >= first; i--) {
    if (Math.abs(data[i]) >= threshold) {
      last = i;
      break;
    }
  }

  // Keep natural 22ms lead-in and 48ms tail so consonants never clip
  const leadSamples = Math.floor(sr * 0.022);
  const tailSamples = Math.floor(sr * 0.048);
  const startSample = Math.max(0, first - leadSamples);
  const endSample = Math.min(data.length, last + tailSamples);

  if (endSample <= startSample + Math.floor(sr * 0.04)) {
    return { startSec: 0, endSec: buffer.duration };
  }
  return {
    startSec: startSample / sr,
    endSec: endSample / sr,
  };
}

export async function stitchWordSegmentsToWav(
  segments: Array<{ audioBase64: string; pitchSemitones?: number }>,
  gapSec = 0.045
): Promise<{ wavBlob: Blob; wavBase64: string; durationSec: number; peaks: number[] }> {
  if (segments.length === 0) {
    throw new Error("אין קטעי קול לחיבור.");
  }

  const decodedItems: Array<{
    buffer: AudioBuffer;
    startSec: number;
    trimmedLen: number;
    playbackRate: number;
    outDuration: number;
  }> = [];

  for (const seg of segments) {
    const buffer = await decodeBase64ToAudioBuffer(seg.audioBase64);
    const { startSec, endSec } = findTrimmedBounds(buffer);
    const trimmedLen = Math.max(0.05, endSec - startSec);
    const pitch = Math.max(-3, Math.min(3, seg.pitchSemitones ?? 0));
    const playbackRate = Math.pow(2, pitch / 12);
    const outDuration = trimmedLen / playbackRate;
    decodedItems.push({ buffer, startSec, trimmedLen, playbackRate, outDuration });
  }

  const clampedGap = Math.max(0, Math.min(0.35, gapSec));
  let totalDur = 0.06;
  for (let i = 0; i < decodedItems.length; i++) {
    totalDur += decodedItems[i].outDuration;
    if (i < decodedItems.length - 1) totalDur += clampedGap;
  }
  totalDur += 0.12;

  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(totalDur * sampleRate), sampleRate);

  const limiter = offline.createDynamicsCompressor();
  limiter.threshold.value = -2;
  limiter.ratio.value = 8;
  limiter.connect(offline.destination);

  let cursor = 0.04;
  for (const item of decodedItems) {
    const src = offline.createBufferSource();
    src.buffer = item.buffer;
    src.playbackRate.value = item.playbackRate;

    const g = offline.createGain();
    const fadeIn = Math.min(0.012, item.outDuration * 0.2);
    const fadeOut = Math.min(0.018, item.outDuration * 0.25);

    g.gain.setValueAtTime(0.001, cursor);
    g.gain.linearRampToValueAtTime(1.0, cursor + fadeIn);
    g.gain.setValueAtTime(1.0, Math.max(cursor + fadeIn, cursor + item.outDuration - fadeOut));
    g.gain.linearRampToValueAtTime(0.001, cursor + item.outDuration);

    src.connect(g);
    g.connect(limiter);
    src.start(cursor, item.startSec, item.trimmedLen);

    cursor += item.outDuration + clampedGap;
  }

  const rendered = await offline.startRendering();
  const peaks = extractWaveformPeaks(rendered, 120);
  const { wavBlob, wavBase64, durationSec } = encodeAudioBufferToWav(rendered);
  return { wavBlob, wavBase64, durationSec, peaks };
}

export function createImpulseResponse(
  ctx: BaseAudioContext,
  durationSec = 1.6,
  decay = 2.6
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

export function gainToDbString(gain: number): string {
  if (gain <= 0.001) return "-∞ dB";
  const db = 20 * Math.log10(gain);
  return `${db >= 0 ? "+" : ""}${db.toFixed(1)} dB`;
}

export function formatTimecode(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const ms = Math.floor((clamped % 1) * 100);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(ms).padStart(2, "0")}`;
}

export interface DuckingPoint {
  time: number;
  gainMultiplier: number; // 0..1
}

export function computeAutoDuckingCurve(
  voiceClips: TimelineClip[],
  buffersMap: Map<string, AudioBuffer>,
  totalDuration: number,
  config: AutoDuckingConfig
): DuckingPoint[] {
  const stepSec = 0.05;
  const steps = Math.max(1, Math.ceil(totalDuration / stepSec));
  const points: DuckingPoint[] = [];
  if (!config.enabled || voiceClips.length === 0) {
    return [
      { time: 0, gainMultiplier: 1 },
      { time: totalDuration, gainMultiplier: 1 },
    ];
  }

  const duckTarget = dbToGain(config.depthDb);
  const attackSteps = Math.max(1, Math.round(config.attackMs / 1000 / stepSec));
  const releaseSteps = Math.max(1, Math.round(config.releaseMs / 1000 / stepSec));

  const speechActive = new Array<boolean>(steps).fill(false);

  for (const clip of voiceClips) {
    const buf = buffersMap.get(clip.assetId);
    const rate = Math.pow(2, clip.pitchSemitones / 12);
    const activeLen = Math.max(0.05, (clip.sourceDuration - clip.trimStart - clip.trimEnd) / rate);
    const startIdx = Math.max(0, Math.floor(clip.startTime / stepSec));
    const endIdx = Math.min(steps - 1, Math.ceil((clip.startTime + activeLen) / stepSec));

    for (let idx = startIdx; idx <= endIdx; idx++) {
      if (!buf) {
        speechActive[idx] = true;
        continue;
      }
      const timeInClip = (idx * stepSec - clip.startTime) * rate + clip.trimStart;
      const sampleCenter = Math.floor(timeInClip * buf.sampleRate);
      const windowSamples = Math.floor(stepSec * buf.sampleRate);
      const data = buf.getChannelData(0);
      let sumSq = 0;
      let count = 0;
      for (let s = Math.max(0, sampleCenter); s < Math.min(data.length, sampleCenter + windowSamples); s += 8) {
        sumSq += data[s] * data[s];
        count++;
      }
      const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
      if (rms > 0.015) {
        speechActive[idx] = true;
      }
    }
  }

  let current = 1.0;
  for (let i = 0; i < steps; i++) {
    const active = speechActive[i];
    if (active) {
      const delta = (1 - duckTarget) / attackSteps;
      current = Math.max(duckTarget, current - delta);
    } else {
      const delta = (1 - duckTarget) / releaseSteps;
      current = Math.min(1.0, current + delta);
    }
    points.push({ time: i * stepSec, gainMultiplier: current });
  }
  return points;
}

export function buildTrackFXChain(
  ctx: BaseAudioContext,
  fx: TrackFX,
  destination: AudioNode,
  impulseBuffer: AudioBuffer
): { input: AudioNode; trackGain: GainNode } {
  const input = ctx.createGain();
  input.gain.value = 1;

  const lowEq = ctx.createBiquadFilter();
  lowEq.type = "lowshelf";
  lowEq.frequency.value = 120;
  lowEq.gain.value = fx.eqLowDb;

  const midEq = ctx.createBiquadFilter();
  midEq.type = "peaking";
  midEq.frequency.value = 1600;
  midEq.Q.value = 1.1;
  midEq.gain.value = fx.eqMidDb;

  const highEq = ctx.createBiquadFilter();
  highEq.type = "highshelf";
  highEq.frequency.value = 5500;
  highEq.gain.value = fx.eqHighDb;

  let chainTail: AudioNode = highEq;

  input.connect(lowEq);
  lowEq.connect(midEq);
  midEq.connect(highEq);

  // 10-Band Graphic EQ (per-track ISO octave peaking filter bank)
  const EQ10_FREQS = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  if (Array.isArray(fx.eq10) && fx.eq10.length > 0) {
    for (let i = 0; i < EQ10_FREQS.length; i++) {
      const gainDb = Math.max(-12, Math.min(12, Number(fx.eq10[i]) || 0));
      if (Math.abs(gainDb) < 0.05) continue;
      const band = ctx.createBiquadFilter();
      band.type = i === 0 ? "lowshelf" : i === EQ10_FREQS.length - 1 ? "highshelf" : "peaking";
      band.frequency.value = EQ10_FREQS[i];
      if (band.type === "peaking") {
        band.Q.value = 1.4;
      }
      band.gain.value = gainDb;
      chainTail.connect(band);
      chainTail = band;
    }
  }

  if (fx.compressorEnabled) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.006;
    comp.release.value = 0.16;
    chainTail.connect(comp);
    chainTail = comp;
  }

  const trackGain = ctx.createGain();
  trackGain.gain.value = fx.muted ? 0 : fx.volume;

  // Compute effective Wet/Dry balance for Reverb
  const hasWetDryOverride = typeof fx.reverbWetDry === "number";
  const effectiveWet = hasWetDryOverride
    ? Math.max(0, Math.min(1, fx.reverbWetDry ?? 0))
    : Math.max(0, Math.min(1, fx.reverbMix ?? 0));

  // Dry path (scaled down smoothly when Wet/Dry shifts heavily toward Wet)
  const dryGain = ctx.createGain();
  dryGain.gain.value = hasWetDryOverride ? Math.max(0.12, 1 - effectiveWet * 0.88) : 1.0;
  chainTail.connect(dryGain);
  dryGain.connect(trackGain);

  // Reverb wet path (supports Room Size, Wet/Dry Mix, Pre-Delay, and Damping)
  if (effectiveWet > 0.01) {
    const roomSize = Math.max(0.1, Math.min(1.0, fx.reverbRoomSize ?? (fx.reverbDecaySec ? fx.reverbDecaySec / 4 : 0.45)));
    const decaySec = fx.reverbDecaySec ?? 0.4 + roomSize * 3.6;
    const impulseDur = Math.max(0.35, Math.min(4.6, 0.35 + roomSize * 3.9));
    const decayExp = Math.max(1.3, 3.6 - roomSize * 1.9);

    const convolver = ctx.createConvolver();
    convolver.buffer =
      fx.reverbRoomSize !== undefined || (decaySec && Math.abs(decaySec - 1.5) > 0.15)
        ? createImpulseResponse(ctx, impulseDur, decayExp)
        : impulseBuffer;

    let reverbInput: AudioNode = chainTail;
    if ((fx.reverbPreDelayMs ?? 0) > 1) {
      const preDelay = ctx.createDelay(0.25);
      preDelay.delayTime.value = Math.max(0, Math.min(0.15, (fx.reverbPreDelayMs ?? 0) / 1000));
      chainTail.connect(preDelay);
      reverbInput = preDelay;
    }

    reverbInput.connect(convolver);

    let reverbOut: AudioNode = convolver;
    if (fx.reverbDampingHz && fx.reverbDampingHz < 11500) {
      const dampFilter = ctx.createBiquadFilter();
      dampFilter.type = "lowpass";
      dampFilter.frequency.value = Math.max(900, Math.min(12000, fx.reverbDampingHz));
      convolver.connect(dampFilter);
      reverbOut = dampFilter;
    }

    const wetGain = ctx.createGain();
    wetGain.gain.value = effectiveWet;
    reverbOut.connect(wetGain);
    wetGain.connect(trackGain);
  }

  // Delay wet path (supports custom delay time & feedback repeats)
  if (fx.delayMix > 0.01) {
    const delay = ctx.createDelay(1.5);
    delay.delayTime.value = Math.max(0.05, Math.min(1.0, fx.delayTimeSec ?? 0.28));
    const feedback = ctx.createGain();
    feedback.gain.value = Math.max(0.02, Math.min(0.75, fx.delayFeedback ?? 0.25));
    const wetDelay = ctx.createGain();
    wetDelay.gain.value = fx.delayMix;

    chainTail.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wetDelay);
    wetDelay.connect(trackGain);
  }

  trackGain.connect(destination);
  return { input, trackGain };
}

export async function processVoiceoverWithFxAndMusic(options: {
  voiceBase64: string;
  effects: VoiceEffectsConfig;
  backgroundMusic?: {
    musicBase64: string;
    musicVolume: number;
    voiceVolume: number;
    autoDuck: boolean;
    introSec?: number;
    outroSec?: number;
  };
}): Promise<{ wavBlob: Blob; wavBase64: string; durationSec: number; peaks: number[] }> {
  const { voiceBase64, effects, backgroundMusic } = options;
  const voiceBuf = await decodeBase64ToAudioBuffer(voiceBase64);
  const musicBuf = backgroundMusic
    ? await decodeBase64ToAudioBuffer(backgroundMusic.musicBase64)
    : null;

  const pitchRate = Math.pow(2, Math.max(-12, Math.min(12, effects.pitchSemitones)) / 12);
  const pitchedVoiceDur = voiceBuf.duration / pitchRate;

  const introSec = backgroundMusic ? Math.max(0, Math.min(3, backgroundMusic.introSec ?? 0.6)) : 0.03;
  const fxTailSec =
    effects.reverbMix > 0.02 || effects.delayMix > 0.02
      ? Math.min(3.5, Math.max(effects.reverbMix > 0.02 ? effects.reverbDecaySec * 0.75 : 0, effects.delayMix > 0.02 ? effects.delayTimeSec * 3 : 0))
      : 0.12;
  const outroSec = backgroundMusic
    ? Math.max(fxTailSec, Math.min(4, backgroundMusic.outroSec ?? 1.4))
    : fxTailSec;

  const totalDur = Math.max(0.6, introSec + pitchedVoiceDur + outroSec);
  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(totalDur * sampleRate), sampleRate);
  const impulse = createImpulseResponse(
    offline,
    Math.max(0.4, Math.min(4.0, effects.reverbDecaySec)),
    2.4
  );

  const limiter = offline.createDynamicsCompressor();
  limiter.threshold.value = -1.5;
  limiter.knee.value = 3;
  limiter.ratio.value = 10;
  limiter.connect(offline.destination);

  const voiceFxChain = buildTrackFXChain(
    offline,
    {
      volume: backgroundMusic ? backgroundMusic.voiceVolume : 1.0,
      muted: false,
      solo: false,
      eqLowDb: effects.eqLowDb,
      eqMidDb: effects.eqMidDb,
      eqHighDb: effects.eqHighDb,
      reverbMix: effects.reverbMix,
      reverbDecaySec: effects.reverbDecaySec,
      reverbRoomSize: effects.reverbRoomSize,
      reverbWetDry: effects.reverbWetDry,
      reverbPreDelayMs: effects.reverbPreDelayMs,
      reverbDampingHz: effects.reverbDampingHz,
      delayMix: effects.delayMix,
      delayTimeSec: effects.delayTimeSec,
      delayFeedback: effects.delayFeedback,
      compressorEnabled: effects.compressorEnabled,
    },
    limiter,
    impulse
  );

  const voiceSrc = offline.createBufferSource();
  voiceSrc.buffer = voiceBuf;
  voiceSrc.playbackRate.value = pitchRate;
  voiceSrc.connect(voiceFxChain.input);
  voiceSrc.start(introSec);

  if (musicBuf && backgroundMusic) {
    const musicSrc = offline.createBufferSource();
    musicSrc.buffer = musicBuf;
    musicSrc.loop = true;

    const musicGain = offline.createGain();
    const baseMusicVol = Math.max(0.02, Math.min(1.5, backgroundMusic.musicVolume));
    const duckedVol = backgroundMusic.autoDuck
      ? baseMusicVol * dbToGain(-10)
      : baseMusicVol;

    musicGain.gain.setValueAtTime(0.001, 0);
    musicGain.gain.linearRampToValueAtTime(baseMusicVol, Math.min(0.35, introSec + 0.15));

    if (backgroundMusic.autoDuck) {
      const duckStart = Math.max(0.05, introSec - 0.08);
      const duckEnd = introSec + pitchedVoiceDur;
      musicGain.gain.setValueAtTime(baseMusicVol, duckStart);
      musicGain.gain.linearRampToValueAtTime(duckedVol, introSec + 0.12);
      musicGain.gain.setValueAtTime(duckedVol, duckEnd);
      musicGain.gain.linearRampToValueAtTime(baseMusicVol, Math.min(totalDur - 0.15, duckEnd + 0.4));
    }

    const fadeStart = Math.max(introSec + pitchedVoiceDur * 0.5, totalDur - Math.min(1.0, outroSec));
    musicGain.gain.setValueAtTime(backgroundMusic.autoDuck ? baseMusicVol : baseMusicVol, fadeStart);
    musicGain.gain.linearRampToValueAtTime(0.0001, totalDur);

    musicSrc.connect(musicGain);
    musicGain.connect(limiter);
    musicSrc.start(0);
    musicSrc.stop(totalDur);
  }

  const rendered = await offline.startRendering();
  const peaks = extractWaveformPeaks(rendered, 120);
  const { wavBlob, wavBase64, durationSec } = encodeAudioBufferToWav(rendered);
  return { wavBlob, wavBase64, durationSec, peaks };
}

export async function renderTimelineMixToWav(
  project: TimelineProject,
  assetsMap: Map<string, AudioAsset>,
  buffersMap: Map<string, AudioBuffer>
): Promise<{ wavBlob: Blob; wavBase64: string; durationSec: number }> {
  let maxEnd = 0;
  for (const clip of project.clips) {
    const trackPitch = project.tracks[clip.trackId]?.pitchSemitones ?? 0;
    const rate = Math.pow(2, Math.max(-12, Math.min(12, clip.pitchSemitones + trackPitch)) / 12);
    const activeLen = Math.max(0.05, (clip.sourceDuration - clip.trimStart - clip.trimEnd) / rate);
    maxEnd = Math.max(maxEnd, clip.startTime + activeLen);
  }

  const hasTailFx = Object.values(project.tracks).some(
    (t) => !t.muted && (t.reverbMix > 0.02 || t.delayMix > 0.02)
  );
  const durationSec = Math.max(1, maxEnd + (hasTailFx ? 1.8 : 0.5));
  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(durationSec * sampleRate), sampleRate);
  const impulse = createImpulseResponse(offline, 1.5, 2.5);

  const masterGain = offline.createGain();
  masterGain.gain.value = project.masterVolume;

  const masterLimiter = offline.createDynamicsCompressor();
  masterLimiter.threshold.value = -1.5;
  masterLimiter.knee.value = 2;
  masterLimiter.ratio.value = 12;
  masterLimiter.attack.value = 0.002;
  masterLimiter.release.value = 0.08;

  masterGain.connect(masterLimiter);
  masterLimiter.connect(offline.destination);

  const anySolo = Object.values(project.tracks).some((t) => t.solo);
  const trackNodes: Record<TrackId, { input: AudioNode; trackGain: GainNode }> = {
    voice: buildTrackFXChain(
      offline,
      {
        ...project.tracks.voice,
        muted: project.tracks.voice.muted || (anySolo && !project.tracks.voice.solo),
      },
      masterGain,
      impulse
    ),
    music: buildTrackFXChain(
      offline,
      {
        ...project.tracks.music,
        muted: project.tracks.music.muted || (anySolo && !project.tracks.music.solo),
      },
      masterGain,
      impulse
    ),
    sfx: buildTrackFXChain(
      offline,
      {
        ...project.tracks.sfx,
        muted: project.tracks.sfx.muted || (anySolo && !project.tracks.sfx.solo),
      },
      masterGain,
      impulse
    ),
  };

  // Auto-ducking automation on music track
  const voiceClips = project.clips.filter((c) => c.trackId === "voice");
  const duckPoints = computeAutoDuckingCurve(voiceClips, buffersMap, durationSec, project.autoDucking);
  if (project.autoDucking.enabled && !project.tracks.music.muted && !(anySolo && !project.tracks.music.solo)) {
    const baseVol = project.tracks.music.volume;
    const duckGainNode = trackNodes.music.trackGain;
    duckGainNode.gain.setValueAtTime(baseVol, 0);
    for (const pt of duckPoints) {
      duckGainNode.gain.linearRampToValueAtTime(baseVol * pt.gainMultiplier, pt.time);
    }
  }

  for (const clip of project.clips) {
    const buf = buffersMap.get(clip.assetId);
    if (!buf) continue;
    const trackPitch = project.tracks[clip.trackId]?.pitchSemitones ?? 0;
    const rate = Math.pow(2, Math.max(-12, Math.min(12, clip.pitchSemitones + trackPitch)) / 12);
    const activeSourceLen = Math.max(0.05, clip.sourceDuration - clip.trimStart - clip.trimEnd);
    const playLen = activeSourceLen / rate;

    const src = offline.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;

    const clipGainNode = offline.createGain();
    const g = clip.clipGain;
    clipGainNode.gain.setValueAtTime(clip.fadeIn > 0.02 ? 0.001 : g, clip.startTime);
    if (clip.fadeIn > 0.02) {
      clipGainNode.gain.linearRampToValueAtTime(g, clip.startTime + Math.min(clip.fadeIn, playLen / 2));
    }
    if (clip.fadeOut > 0.02) {
      const fadeOutStart = Math.max(clip.startTime, clip.startTime + playLen - Math.min(clip.fadeOut, playLen / 2));
      clipGainNode.gain.setValueAtTime(g, fadeOutStart);
      clipGainNode.gain.linearRampToValueAtTime(0.0001, clip.startTime + playLen);
    }

    src.connect(clipGainNode);
    clipGainNode.connect(trackNodes[clip.trackId].input);
    src.start(clip.startTime, clip.trimStart, activeSourceLen);
  }

  // Keep reference to assetsMap to prevent unused param lint
  void assetsMap;

  const rendered = await offline.startRendering();
  return encodeAudioBufferToWav(rendered);
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export async function renderMusicScoreToWav(
  score: MusicScore,
  durationSec = 28,
  vocalBase64?: string,
  seamlessLoop = false
): Promise<{ wavBlob: Blob; wavBase64: string; durationSec: number; peaks: number[] }> {
  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(durationSec * sampleRate), sampleRate);
  const impulse = createImpulseResponse(offline, 1.8, 2.3);

  const master = offline.createGain();
  master.gain.value = 0.88;
  const limiter = offline.createDynamicsCompressor();
  limiter.threshold.value = -2;
  limiter.ratio.value = 10;
  master.connect(limiter);
  limiter.connect(offline.destination);

  const reverbSend = offline.createConvolver();
  reverbSend.buffer = impulse;
  const reverbReturn = offline.createGain();
  reverbReturn.gain.value = 0.25;
  reverbSend.connect(reverbReturn);
  reverbReturn.connect(master);

  const stepDur = 60 / score.bpm / 4; // 16th note
  const totalSteps = Math.floor(durationSec / stepDur);
  const chords = score.chordProgression.length > 0
    ? score.chordProgression
    : [
        { midiNotes: [60, 64, 67], bassNote: 48 },
        { midiNotes: [57, 60, 64], bassNote: 45 },
        { midiNotes: [53, 57, 60], bassNote: 41 },
        { midiNotes: [55, 59, 62], bassNote: 43 },
      ];

  // Noise buffer for snare/hi-hat
  const noiseBuf = offline.createBuffer(1, sampleRate * 0.5, sampleRate);
  const noiseData = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  for (let step = 0; step < totalSteps; step++) {
    const t = step * stepDur;
    const barIdx = Math.floor(step / 16) % chords.length;
    const chord = chords[barIdx];
    const stepInBar = step % 16;
    const stepInLoop32 = step % 32;

    // 1. Pad chords on start of every bar
    if (stepInBar === 0) {
      const barDur = Math.min(stepDur * 16, durationSec - t);
      for (const note of chord.midiNotes) {
        const osc1 = offline.createOscillator();
        const osc2 = offline.createOscillator();
        osc1.type = score.padPatch === "lofi_keys" ? "triangle" : "sawtooth";
        osc2.type = "sine";
        osc1.frequency.value = midiToFreq(note);
        osc2.frequency.value = midiToFreq(note) * 1.003;

        const filter = offline.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(score.padPatch === "cinematic_strings" ? 1800 : 1200, t);

        const g = offline.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.075, t + 0.18);
        g.gain.setValueAtTime(0.065, Math.max(t + 0.2, t + barDur - 0.25));
        g.gain.linearRampToValueAtTime(0.0001, t + barDur);

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(g);
        g.connect(master);
        g.connect(reverbSend);

        osc1.start(t);
        osc2.start(t);
        osc1.stop(t + barDur + 0.05);
        osc2.stop(t + barDur + 0.05);
      }

      // Bassline
      const bassOsc = offline.createOscillator();
      bassOsc.type = score.bassPatch === "analog_bass" ? "sawtooth" : "triangle";
      bassOsc.frequency.value = midiToFreq(chord.bassNote);
      const bassFilter = offline.createBiquadFilter();
      bassFilter.type = "lowpass";
      bassFilter.frequency.value = 340;
      const bassGain = offline.createGain();
      bassGain.gain.setValueAtTime(0.001, t);
      bassGain.gain.linearRampToValueAtTime(0.28, t + 0.04);
      bassGain.gain.exponentialRampToValueAtTime(0.14, t + barDur * 0.9);
      bassGain.gain.linearRampToValueAtTime(0.0001, t + barDur);

      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(master);
      bassOsc.start(t);
      bassOsc.stop(t + barDur + 0.05);
    }

    // 2. Drums
    const kickVel = score.drumPattern.kick?.[stepInBar] ?? (stepInBar % 4 === 0 ? 0.85 : 0);
    if (kickVel > 0.1) {
      const kOsc = offline.createOscillator();
      const kGain = offline.createGain();
      kOsc.type = "sine";
      kOsc.frequency.setValueAtTime(145, t);
      kOsc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      kGain.gain.setValueAtTime(0.45 * kickVel, t);
      kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      kOsc.connect(kGain);
      kGain.connect(master);
      kOsc.start(t);
      kOsc.stop(t + 0.24);
    }

    const snareVel = score.drumPattern.snare?.[stepInBar] ?? (stepInBar === 4 || stepInBar === 12 ? 0.75 : 0);
    if (snareVel > 0.1) {
      const sSrc = offline.createBufferSource();
      sSrc.buffer = noiseBuf;
      const sFilter = offline.createBiquadFilter();
      sFilter.type = "bandpass";
      sFilter.frequency.value = 1800;
      const sGain = offline.createGain();
      sGain.gain.setValueAtTime(0.24 * snareVel, t);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      sSrc.connect(sFilter);
      sFilter.connect(sGain);
      sGain.connect(master);
      sGain.connect(reverbSend);
      sSrc.start(t);
      sSrc.stop(t + 0.18);
    }

    const hatVel = score.drumPattern.hihat?.[stepInBar] ?? (stepInBar % 2 === 0 ? 0.45 : 0);
    if (hatVel > 0.1) {
      const hSrc = offline.createBufferSource();
      hSrc.buffer = noiseBuf;
      const hFilter = offline.createBiquadFilter();
      hFilter.type = "highpass";
      hFilter.frequency.value = 7500;
      const hGain = offline.createGain();
      hGain.gain.setValueAtTime(0.1 * hatVel, t);
      hGain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      hSrc.connect(hFilter);
      hFilter.connect(hGain);
      hGain.connect(master);
      hSrc.start(t);
      hSrc.stop(t + 0.07);
    }

    // 3. Lead Melody
    for (const noteEvt of score.melodyPattern) {
      if (Math.round(noteEvt.step) === stepInLoop32) {
        const dur = Math.min(durationSec - t, Math.max(0.1, noteEvt.durationSteps * stepDur));
        const mOsc = offline.createOscillator();
        mOsc.type =
          score.leadPatch === "bell"
            ? "sine"
            : score.leadPatch === "synth_lead"
              ? "sawtooth"
              : "triangle";
        mOsc.frequency.value = midiToFreq(noteEvt.midiNote);

        const mFilter = offline.createBiquadFilter();
        mFilter.type = "lowpass";
        mFilter.frequency.setValueAtTime(3200, t);
        mFilter.frequency.exponentialRampToValueAtTime(900, t + dur);

        const mGain = offline.createGain();
        const peak = 0.16 * (noteEvt.velocity || 0.8);
        mGain.gain.setValueAtTime(0.001, t);
        mGain.gain.linearRampToValueAtTime(peak, t + 0.015);
        mGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

        mOsc.connect(mFilter);
        mFilter.connect(mGain);
        mGain.connect(master);
        mGain.connect(reverbSend);
        mOsc.start(t);
        mOsc.stop(t + dur + 0.04);
      }
    }
  }

  // Optional AI Vocal overlay
  if (vocalBase64) {
    try {
      const vocalBuf = await decodeBase64ToAudioBuffer(vocalBase64);
      const vSrc = offline.createBufferSource();
      vSrc.buffer = vocalBuf;
      const vGain = offline.createGain();
      vGain.gain.value = 1.05;
      vSrc.connect(vGain);
      vGain.connect(master);
      vGain.connect(reverbSend);
      vSrc.start(1.2);
    } catch {
      // Ignore if vocal decode fails
    }
  }

  if (!seamlessLoop) {
    // Fade out ending smoothly
    master.gain.setValueAtTime(0.88, Math.max(0, durationSec - 1.2));
    master.gain.linearRampToValueAtTime(0.0001, durationSec);
  } else {
    // Tiny edge taper to prevent loop-seam clicks while keeping steady level
    master.gain.setValueAtTime(0.001, 0);
    master.gain.linearRampToValueAtTime(0.88, 0.012);
    master.gain.setValueAtTime(0.88, Math.max(0.012, durationSec - 0.015));
    master.gain.linearRampToValueAtTime(0.001, durationSec);
  }

  const rendered = await offline.startRendering();
  const peaks = extractWaveformPeaks(rendered, 140);
  const { wavBlob, wavBase64 } = encodeAudioBufferToWav(rendered);
  return { wavBlob, wavBase64, durationSec: rendered.duration, peaks };
}

/**
 * Re-renders a base64 audio clip with baked-in reading speed (0.6..1.8) and optional pitch shift (-6..+6 semitones).
 * Note: For natural speech speed adjustment in-browser, playbackRate scales tempo directly while keeping crisp WAV output.
 */
export async function renderSpeedAndPitchToWav(
  audioBase64: string,
  speed: number,
  pitchSemitones = 0
): Promise<{ wavBlob: Blob; wavBase64: string; durationSec: number; peaks: number[] }> {
  const sourceBuffer = await decodeBase64ToAudioBuffer(audioBase64);
  const clampedSpeed = Math.max(0.6, Math.min(1.8, speed || 1));
  const clampedPitch = Math.max(-6, Math.min(6, pitchSemitones || 0));

  if (Math.abs(clampedSpeed - 1) < 0.02 && Math.abs(clampedPitch) < 0.1) {
    const peaks = extractWaveformPeaks(sourceBuffer, 120);
    const { wavBlob, wavBase64 } = encodeAudioBufferToWav(sourceBuffer);
    return { wavBlob, wavBase64, durationSec: sourceBuffer.duration, peaks };
  }

  const playbackRate = Math.max(0.5, Math.min(2.2, clampedSpeed));
  const outDuration = Math.max(0.2, sourceBuffer.duration / playbackRate + 0.06);
  const sampleRate = sourceBuffer.sampleRate;
  const offline = new OfflineAudioContext(
    Math.min(2, sourceBuffer.numberOfChannels),
    Math.ceil(outDuration * sampleRate),
    sampleRate
  );

  const src = offline.createBufferSource();
  src.buffer = sourceBuffer;
  src.playbackRate.value = playbackRate;
  if (Math.abs(clampedPitch) >= 0.1) {
    src.detune.value = clampedPitch * 100;
  }
  src.connect(offline.destination);
  src.start(0);

  const rendered = await offline.startRendering();
  const peaks = extractWaveformPeaks(rendered, 120);
  const { wavBlob, wavBase64 } = encodeAudioBufferToWav(rendered);
  return { wavBlob, wavBase64, durationSec: rendered.duration, peaks };
}

