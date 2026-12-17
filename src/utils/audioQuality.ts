import { encodeAudioBufferToWav, extractWaveformPeaks } from "./audioEngine";

export type QualitySeverity = "good" | "warning" | "critical";

export interface AudioRecommendation {
  id: "noise" | "loudness" | "clipping" | "dynamics" | "clarity" | "silence";
  title: string;
  detail: string;
  severity: QualitySeverity;
  autoFixAvailable: boolean;
}

export interface AudioEnhancementOptions {
  reduceNoise: boolean;
  normalizeLoudness: boolean;
  voiceClarityEq: boolean;
  applyCompressor: boolean;
  trimSilence: boolean;
}

export interface AudioQualityReport {
  score: number; // 0..100
  gradeLabel: string;
  durationSec: number;
  peakDb: number;
  speechRmsDb: number;
  noiseFloorDb: number;
  snrDb: number;
  dynamicRangeDb: number;
  lowRumbleRatio: number;
  leadingSilenceSec: number;
  trailingSilenceSec: number;
  recommendations: AudioRecommendation[];
  suggestedOptions: AudioEnhancementOptions;
}

function linearToDb(val: number): number {
  if (val <= 1e-6) return -96;
  return 20 * Math.log10(val);
}

function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

/**
 * Computes genuine acoustic quality metrics from raw AudioBuffer PCM samples:
 * peak level, active speech RMS loudness, background noise floor & SNR,
 * dynamic range, sub-90Hz rumble ratio, and leading/trailing dead silence.
 */
export function analyzeAudioBufferQuality(buffer: AudioBuffer): AudioQualityReport {
  const sr = buffer.sampleRate;
  const numChannels = buffer.numberOfChannels;
  const length = buffer.length;
  const durationSec = buffer.duration;

  // Mix down to mono for consistent measurement
  const mono = new Float32Array(length);
  for (let ch = 0; ch < numChannels; ch++) {
    const chData = buffer.getChannelData(ch);
    const scale = 1 / numChannels;
    for (let i = 0; i < length; i++) {
      mono[i] += chData[i] * scale;
    }
  }

  let peakAbs = 0;
  let clippedSamples = 0;
  for (let i = 0; i < length; i++) {
    const a = Math.abs(mono[i]);
    if (a > peakAbs) peakAbs = a;
    if (a >= 0.992) clippedSamples++;
  }
  const peakDb = linearToDb(peakAbs);

  // Frame-based RMS analysis (50ms windows)
  const frameSize = Math.max(256, Math.floor(sr * 0.05));
  const frameRmsValues: number[] = [];
  for (let start = 0; start < length; start += frameSize) {
    const end = Math.min(length, start + frameSize);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      sumSq += mono[i] * mono[i];
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start));
    frameRmsValues.push(rms);
  }

  const sortedFrames = [...frameRmsValues].sort((a, b) => a - b);
  const totalFrames = sortedFrames.length;

  // Estimate noise floor from the 12th percentile of non-digital-zero frames
  const nonZeroFrames = sortedFrames.filter((v) => v > 1e-5);
  const noiseFloorLinear =
    nonZeroFrames.length > 4
      ? nonZeroFrames[Math.floor(nonZeroFrames.length * 0.12)]
      : 1e-4;
  const noiseFloorDb = linearToDb(noiseFloorLinear);

  // Active speech frames = top 50% frames above silence threshold
  const speechThreshold = Math.max(0.012, noiseFloorLinear * 2.4);
  const activeFrames = frameRmsValues.filter((v) => v >= speechThreshold);
  const activeMeanSq =
    activeFrames.length > 0
      ? activeFrames.reduce((acc, v) => acc + v * v, 0) / activeFrames.length
      : frameRmsValues.reduce((acc, v) => acc + v * v, 0) / Math.max(1, totalFrames);
  const speechRmsDb = linearToDb(Math.sqrt(activeMeanSq));

  const snrDb = Math.max(0, speechRmsDb - noiseFloorDb);
  const dynamicRangeDb = Math.max(0, peakDb - speechRmsDb);

  // Detect leading and trailing dead silence
  const silenceAmpThreshold = Math.max(0.008, noiseFloorLinear * 1.8);
  let firstActiveIdx = 0;
  for (let i = 0; i < length; i++) {
    if (Math.abs(mono[i]) >= silenceAmpThreshold) {
      firstActiveIdx = i;
      break;
    }
  }
  let lastActiveIdx = length - 1;
  for (let i = length - 1; i >= firstActiveIdx; i--) {
    if (Math.abs(mono[i]) >= silenceAmpThreshold) {
      lastActiveIdx = i;
      break;
    }
  }
  const leadingSilenceSec = firstActiveIdx / sr;
  const trailingSilenceSec = Math.max(0, (length - 1 - lastActiveIdx) / sr);

  // Lightweight 1-pole low-pass (<110Hz) energy ratio to detect rumble/hum
  const rc = 1 / (2 * Math.PI * 110);
  const dt = 1 / sr;
  const alpha = dt / (rc + dt);
  let lp = 0;
  let totalEnergy = 0;
  let lowEnergy = 0;
  for (let i = 0; i < length; i += 2) {
    const x = mono[i];
    lp = lp + alpha * (x - lp);
    totalEnergy += x * x;
    lowEnergy += lp * lp;
  }
  const lowRumbleRatio = totalEnergy > 1e-8 ? lowEnergy / totalEnergy : 0;

  // Build Hebrew recommendations & score
  let score = 100;
  const recommendations: AudioRecommendation[] = [];
  const suggestedOptions: AudioEnhancementOptions = {
    reduceNoise: false,
    normalizeLoudness: false,
    voiceClarityEq: false,
    applyCompressor: false,
    trimSilence: false,
  };

  // 1. Background noise / rumble check
  if (noiseFloorDb > -46 || snrDb < 26 || lowRumbleRatio > 0.24) {
    const severe = noiseFloorDb > -38 || snrDb < 18;
    score -= severe ? 22 : 12;
    suggestedOptions.reduceNoise = true;
    recommendations.push({
      id: "noise",
      title: severe ? "זוהו רעשי רקע משמעותיים" : "זוהו רעשי רקע קלים או המהום נמוך",
      detail: `רצפת הרעש עומדת על ${noiseFloorDb.toFixed(1)} dBFS (יחס אות לרעש ${snrDb.toFixed(0)} dB). מומלץ להפעיל סינון תדרים נמוכים (85Hz) ושער רעש עדין.`,
      severity: severe ? "critical" : "warning",
      autoFixAvailable: true,
    });
  } else {
    recommendations.push({
      id: "noise",
      title: "רקע שקט ונקי מרעשים",
      detail: `רצפת רעש נמוכה (${noiseFloorDb.toFixed(1)} dBFS) ויחס אות לרעש מעולה של ${snrDb.toFixed(0)} dB.`,
      severity: "good",
      autoFixAvailable: false,
    });
  }

  // 2. Optimal speech loudness check (target: -17 to -12 dBFS)
  if (speechRmsDb < -19) {
    const veryQuiet = speechRmsDb < -25;
    score -= veryQuiet ? 20 : 12;
    suggestedOptions.normalizeLoudness = true;
    recommendations.push({
      id: "loudness",
      title: veryQuiet ? "עוצמת הדיבור חלשה מדי" : "עוצמת הדיבור נמוכה מהמומלץ",
      detail: `עוצמת הדיבור הפעילה היא ${speechRmsDb.toFixed(1)} dBFS (היעד האופטימלי לשידור ונתבים הוא 14- dBFS). מומלץ נרמול אוטומטי.`,
      severity: veryQuiet ? "critical" : "warning",
      autoFixAvailable: true,
    });
  } else if (speechRmsDb > -10.5) {
    score -= 10;
    suggestedOptions.normalizeLoudness = true;
    recommendations.push({
      id: "loudness",
      title: "עוצמת הדיבור חזקה מדי",
      detail: `הדיבור עומד על ${speechRmsDb.toFixed(1)} dBFS ועלול להישמע צורם בטלפון או ברמקולים. מומלץ איזון לעוצמה אופטימלית (-14 dBFS).`,
      severity: "warning",
      autoFixAvailable: true,
    });
  } else {
    recommendations.push({
      id: "loudness",
      title: "עוצמת דיבור אופטימלית",
      detail: `העוצמה הפעילה (${speechRmsDb.toFixed(1)} dBFS) נמצאת בטווח השידור המומלץ.`,
      severity: "good",
      autoFixAvailable: false,
    });
  }

  // 3. Peak clipping check
  if (peakDb >= -0.3 || clippedSamples > 12) {
    score -= 15;
    suggestedOptions.normalizeLoudness = true;
    suggestedOptions.applyCompressor = true;
    recommendations.push({
      id: "clipping",
      title: "זוהו קטימות עוצמה (Clipping)",
      detail: `שיא האות מגיע ל-${peakDb.toFixed(1)} dBFS (${clippedSamples} דגימות בשיא). מומלץ להפעיל Limiter להורדת שיאים ל-1.0- dBFS.`,
      severity: "critical",
      autoFixAvailable: true,
    });
  }

  // 4. Dynamic range / consistency check
  if (dynamicRangeDb > 13.5) {
    score -= 9;
    suggestedOptions.applyCompressor = true;
    recommendations.push({
      id: "dynamics",
      title: "פערים גדולים בין מילים חלשות לחזקות",
      detail: `טווח דינמי של ${dynamicRangeDb.toFixed(1)} dB. קומפרסור אולפני יאזן את עוצמת הדיבור לאורך כל ההקלטה.`,
      severity: "warning",
      autoFixAvailable: true,
    });
  } else {
    recommendations.push({
      id: "dynamics",
      title: "איזון דינמי יציב",
      detail: `הפרש שיא-לממוצע מאוזן (${dynamicRangeDb.toFixed(1)} dB) ללא קפיצות חדות.`,
      severity: "good",
      autoFixAvailable: false,
    });
  }

  // 5. Voice clarity EQ suggestion
  if (lowRumbleRatio > 0.18 || score < 95) {
    suggestedOptions.voiceClarityEq = true;
    recommendations.push({
      id: "clarity",
      title: "שיפור צלילות ונוכחות קולית (Voice EQ)",
      detail: "חיזוק עדין בתדרי הדיבור (3.2kHz) וניקוי עמימות (220Hz) יעניקו לקול חדות אולפנית ברורה יותר.",
      severity: "warning",
      autoFixAvailable: true,
    });
  }

  // 6. Dead silence check
  if (leadingSilenceSec > 0.35 || trailingSilenceSec > 0.65) {
    score -= 6;
    suggestedOptions.trimSilence = true;
    recommendations.push({
      id: "silence",
      title: "זוהה שקט מיותר בתחילת או בסוף הקובץ",
      detail: `שקט התחלתי: ${leadingSilenceSec.toFixed(2)} שנ׳ · שקט סופי: ${trailingSilenceSec.toFixed(2)} שנ׳. ניתן לקצץ אוטומטית לפתיחה חדה.`,
      severity: "warning",
      autoFixAvailable: true,
    });
  }

  score = Math.max(25, Math.min(100, Math.round(score)));
  const gradeLabel =
    score >= 88
      ? "איכות שידור מצוינת"
      : score >= 70
        ? "איכות טובה — מומלץ שיפור אוטומטי קל"
        : "מומלץ להפעיל שיפור סאונד אוטומטי";

  return {
    score,
    gradeLabel,
    durationSec,
    peakDb,
    speechRmsDb,
    noiseFloorDb,
    snrDb,
    dynamicRangeDb,
    lowRumbleRatio,
    leadingSilenceSec,
    trailingSilenceSec,
    recommendations,
    suggestedOptions,
  };
}

/**
 * Applies genuine offline DSP audio enhancement:
 * - Optional dead-silence trimming
 * - Optional 85Hz rumble high-pass + smooth downward noise gate on quiet gaps
 * - Optional Voice Presence & Clarity 3-band EQ
 * - Optional broadcast Compressor
 * - Optional target -14 dBFS speech loudness normalization + -1 dBFS brickwall limiter
 */
export async function enhanceAudioBufferToWav(
  sourceBuffer: AudioBuffer,
  options: AudioEnhancementOptions,
  report: AudioQualityReport
): Promise<{
  wavBlob: Blob;
  wavBase64: string;
  durationSec: number;
  peaks: number[];
  enhancedBuffer: AudioBuffer;
  afterReport: AudioQualityReport;
}> {
  const sr = sourceBuffer.sampleRate;
  const numChannels = sourceBuffer.numberOfChannels;

  // Step 1: Clone buffer and optionally apply smooth frame-based noise reduction (downward expander)
  const workingBuffer = new AudioBuffer({
    length: sourceBuffer.length,
    numberOfChannels: numChannels,
    sampleRate: sr,
  });

  for (let ch = 0; ch < numChannels; ch++) {
    workingBuffer.getChannelData(ch).set(sourceBuffer.getChannelData(ch));
  }

  if (options.reduceNoise) {
    const gateThreshold = Math.max(0.009, dbToLinear(report.noiseFloorDb + 5.5));
    const floorAttenuation = 0.16; // -16 dB smooth attenuation in quiet pauses
    const winSamples = Math.max(128, Math.floor(sr * 0.02));
    const env = new Float32Array(workingBuffer.length);
    const ch0 = workingBuffer.getChannelData(0);

    // Compute smoothed envelope
    let smooth = 0;
    const attack = 1 - Math.exp(-1 / (sr * 0.008));
    const release = 1 - Math.exp(-1 / (sr * 0.085));
    for (let i = 0; i < workingBuffer.length; i++) {
      const a = Math.abs(ch0[i]);
      smooth += (a > smooth ? attack : release) * (a - smooth);
      env[i] = smooth;
    }

    // Apply soft downward expansion only where envelope stays below gate threshold
    for (let i = 0; i < workingBuffer.length; i += winSamples) {
      const end = Math.min(workingBuffer.length, i + winSamples);
      let maxEnv = 0;
      for (let j = i; j < end; j++) {
        if (env[j] > maxEnv) maxEnv = env[j];
      }
      let gain = 1;
      if (maxEnv < gateThreshold) {
        const ratio = maxEnv / Math.max(1e-6, gateThreshold);
        gain = floorAttenuation + (1 - floorAttenuation) * Math.pow(ratio, 2.2);
      }
      if (gain < 0.999) {
        for (let ch = 0; ch < numChannels; ch++) {
          const data = workingBuffer.getChannelData(ch);
          for (let j = i; j < end; j++) {
            data[j] *= gain;
          }
        }
      }
    }
  }

  // Step 2: Determine trim window if trimSilence is enabled
  let startSec = 0;
  let trimDuration = workingBuffer.duration;
  if (options.trimSilence) {
    startSec = Math.max(0, report.leadingSilenceSec - 0.06);
    const endSec = Math.min(
      workingBuffer.duration,
      workingBuffer.duration - Math.max(0, report.trailingSilenceSec - 0.12)
    );
    if (endSec > startSec + 0.15) {
      trimDuration = endSec - startSec;
    }
  }

  // Step 3: Render EQ + High-Pass + Compressor + Gain Normalization in OfflineAudioContext
  const outSampleRate = 44100;
  const outLength = Math.max(1024, Math.ceil((trimDuration + 0.05) * outSampleRate));
  const offline = new OfflineAudioContext(2, outLength, outSampleRate);

  const src = offline.createBufferSource();
  src.buffer = workingBuffer;

  let tail: AudioNode = src;

  if (options.reduceNoise) {
    const highpass = offline.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 85;
    highpass.Q.value = 0.7;
    tail.connect(highpass);
    tail = highpass;
  }

  if (options.voiceClarityEq) {
    const mudCut = offline.createBiquadFilter();
    mudCut.type = "peaking";
    mudCut.frequency.value = 230;
    mudCut.Q.value = 1.2;
    mudCut.gain.value = -2.2;

    const presence = offline.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = 3200;
    presence.Q.value = 1.0;
    presence.gain.value = 2.4;

    const air = offline.createBiquadFilter();
    air.type = "highshelf";
    air.frequency.value = 7500;
    air.gain.value = 1.4;

    tail.connect(mudCut);
    mudCut.connect(presence);
    presence.connect(air);
    tail = air;
  }

  if (options.applyCompressor) {
    const comp = offline.createDynamicsCompressor();
    comp.threshold.value = -19;
    comp.knee.value = 12;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.008;
    comp.release.value = 0.18;
    tail.connect(comp);
    tail = comp;
  }

  // Optimal speech loudness normalization toward -14.2 dBFS
  const gainNode = offline.createGain();
  if (options.normalizeLoudness) {
    const targetSpeechDb = -14.2;
    const rawNeededDb = targetSpeechDb - report.speechRmsDb;
    const clampedGainDb = Math.max(-8, Math.min(16, rawNeededDb));
    gainNode.gain.value = dbToLinear(clampedGainDb);
  } else {
    gainNode.gain.value = 1.0;
  }
  tail.connect(gainNode);

  // Brickwall safety limiter (-1.0 dBFS) to guarantee zero clipping
  const limiter = offline.createDynamicsCompressor();
  limiter.threshold.value = -1.2;
  limiter.knee.value = 2;
  limiter.ratio.value = 16;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.08;
  gainNode.connect(limiter);
  limiter.connect(offline.destination);

  src.start(0.02, startSec, trimDuration);

  const enhancedBuffer = await offline.startRendering();

  // Final true-peak ceiling polish (-1.0 dBFS max)
  let maxPeak = 0;
  for (let ch = 0; ch < enhancedBuffer.numberOfChannels; ch++) {
    const d = enhancedBuffer.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const a = Math.abs(d[i]);
      if (a > maxPeak) maxPeak = a;
    }
  }
  const ceiling = dbToLinear(-1.0);
  if (maxPeak > ceiling) {
    const ratio = ceiling / maxPeak;
    for (let ch = 0; ch < enhancedBuffer.numberOfChannels; ch++) {
      const d = enhancedBuffer.getChannelData(ch);
      for (let i = 0; i < d.length; i++) {
        d[i] *= ratio;
      }
    }
  }

  const peaks = extractWaveformPeaks(enhancedBuffer, 120);
  const { wavBlob, wavBase64, durationSec } = encodeAudioBufferToWav(enhancedBuffer);
  const afterReport = analyzeAudioBufferQuality(enhancedBuffer);

  return {
    wavBlob,
    wavBase64,
    durationSec,
    peaks,
    enhancedBuffer,
    afterReport,
  };
}
