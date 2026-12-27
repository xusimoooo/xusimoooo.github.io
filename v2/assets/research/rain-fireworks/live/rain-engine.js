'use strict';
(function (root) {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mixRGB = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  // =========================================================================
  // OKLCH Perceptual Color Extraction & Gamut-Clamped Harmonic Palette
  // =========================================================================
  function srgbToLinear(c) {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function rgbToOklch(r, g, b) {
    const lr = srgbToLinear(r), lg = srgbToLinear(g), lb = srgbToLinear(b);
    const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
    const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    const okb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    const C = Math.hypot(a, okb);
    let H = (Math.atan2(okb, a) * 180) / Math.PI;
    if (H < 0) H += 360;
    return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, C, H };
  }

  function paletteRGB(L, C, H) {
    const angle = (((H % 360) + 360) % 360) * Math.PI / 180;
    function linear(c) {
      const a = c * Math.cos(angle), b = c * Math.sin(angle);
      const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
      const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
      const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
      return [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
      ];
    }
    const inGamut = rgb => rgb.every(x => x >= 0 && x <= 1);
    let lo = 0, hi = C;
    if (!inGamut(linear(C))) {
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (inGamut(linear(mid))) lo = mid; else hi = mid;
      }
      C = lo;
    }
    return linear(C).map(x => Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)));
  }

  function rgb255To01(rgb) {
    return [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255];
  }

  function rgb255ToHex(rgb) {
    return '#' + rgb.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  }

  function rgb01ToHex(c) {
    return '#' + c.map(v => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
  }

  function hexToRgb255(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec((hex || '').trim());
    if (!m) return [96, 184, 255];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function hueDistDeg(a, b) {
    const d = Math.abs((((a - b) % 360) + 360) % 360);
    return d > 180 ? 360 - d : d;
  }

  function buildOklchHarmony(doms) {
    const nearOffsets = [-64, -32, 0, 42, 74];
    const splitOffsets = [-32, -150, 0, 150, 42];
    const h0 = doms[0].H;
    const c0 = clamp(doms[0].C, 0.09, 0.22);

    const hSec = doms.length >= 2 ? doms[1].H : (h0 + nearOffsets[3]) % 360;
    const cSec = doms.length >= 2 ? clamp(doms[1].C, 0.08, 0.20) : clamp(c0 * 0.88, 0.08, 0.19);

    let hWarm = (h0 + splitOffsets[3]) % 360;
    if (doms.length >= 3) {
      hWarm = doms[2].H;
    } else {
      const candA = (h0 + splitOffsets[1] + 360) % 360;
      const candB = (h0 + splitOffsets[3] + 360) % 360;
      hWarm = hueDistDeg(candA, 74) < hueDistDeg(candB, 74) ? candA : candB;
      const diff = ((((74 - hWarm) + 540) % 360) - 180);
      hWarm = (hWarm + diff * 0.35 + 360) % 360;
    }
    const cWarm = clamp(c0 * 0.82, 0.08, 0.18);

    const highlight255 = paletteRGB(0.92, clamp(c0 * 0.28, 0.025, 0.058), h0);
    const primary255   = paletteRGB(0.74, clamp(Math.max(c0, 0.15), 0.13, 0.22), h0);
    const secondary255 = paletteRGB(0.70, clamp(Math.max(cSec, 0.13), 0.11, 0.21), hSec);
    const warm255      = paletteRGB(0.76, clamp(Math.max(cWarm, 0.12), 0.10, 0.19), hWarm);
    const accentA255   = paletteRGB(0.74, clamp(Math.max(c0 * 0.92, 0.13), 0.11, 0.20), (h0 - 58 + 360) % 360);
    const accentB255   = paletteRGB(0.72, clamp(Math.max(c0 * 0.88, 0.12), 0.10, 0.19), (h0 + 145) % 360);
    const surface255   = paletteRGB(0.18, clamp(c0 * 0.16, 0.012, 0.032), (h0 + nearOffsets[1] + 360) % 360);
    const bgDeep255    = paletteRGB(0.13, clamp(c0 * 0.14, 0.010, 0.026), h0);
    // Analogous primary-locked 3-stop UI palette (hue span <= 30 deg, center strictly primary)
    const ui0_255      = paletteRGB(0.82, clamp(Math.max(c0 * 0.90, 0.12), 0.11, 0.19), (h0 - 14 + 360) % 360);
    const ui1_255      = primary255;
    const ui2_255      = paletteRGB(0.76, clamp(Math.max(c0 * 0.98, 0.13), 0.12, 0.21), (h0 + 16) % 360);

    return {
      highlight: rgb255To01(highlight255),
      primary: rgb255To01(primary255),
      secondary: rgb255To01(secondary255),
      warm: rgb255To01(warm255),
      accentA: rgb255To01(accentA255),
      accentB: rgb255To01(accentB255),
      surface: rgb255To01(surface255),
      uiPalette: [rgb255To01(ui0_255), rgb255To01(ui1_255), rgb255To01(ui2_255)],
      ink: rgb255ToHex(highlight255),
      primaryHex: rgb255ToHex(primary255),
      secondaryHex: rgb255ToHex(secondary255),
      warmHex: rgb255ToHex(warm255),
      accentAHex: rgb255ToHex(accentA255),
      accentBHex: rgb255ToHex(accentB255),
      surfaceHex: rgb255ToHex(surface255),
      bgDeepHex: rgb255ToHex(bgDeep255),
      swatches: [rgb255ToHex(primary255), rgb255ToHex(secondary255), rgb255ToHex(warm255)]
    };
  }

  function extractCoverPalette(img, fallbackHex) {
    const fb = hexToRgb255(fallbackHex || '#4cb4ff');
    const fbOk = rgbToOklch(fb[0], fb[1], fb[2]);
    if (!img || !img.naturalWidth || !img.naturalHeight) {
      return buildOklchHarmony([{ H: fbOk.H, C: Math.max(fbOk.C, 0.14), L: fbOk.L }]);
    }
    try {
      const c = document.createElement('canvas');
      c.width = 48; c.height = 48;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, 48, 48);
      const data = ctx.getImageData(0, 0, 48, 48).data;

      const BINS = 36;
      const bins = new Array(BINS).fill(0).map(() => ({ w: 0, sinH: 0, cosH: 0, cSum: 0, lSum: 0 }));
      let totalW = 0;
      for (let i = 0; i < data.length; i += 4) {
        const ok = rgbToOklch(data[i], data[i + 1], data[i + 2]);
        if (ok.L < 0.12 || ok.L > 0.96 || ok.C < 0.025) continue;
        const w = Math.pow(ok.C, 1.45) * (1 - Math.abs(ok.L - 0.56) * 0.75) + 0.005;
        const idx = Math.floor((ok.H / 360) * BINS) % BINS;
        const rad = ok.H * Math.PI / 180;
        bins[idx].w += w;
        bins[idx].sinH += Math.sin(rad) * w;
        bins[idx].cosH += Math.cos(rad) * w;
        bins[idx].cSum += ok.C * w;
        bins[idx].lSum += ok.L * w;
        totalW += w;
      }
      if (totalW < 0.01) {
        return buildOklchHarmony([{ H: fbOk.H, C: Math.max(fbOk.C, 0.14), L: fbOk.L }]);
      }

      const ranked = bins.map((b, i) => {
        const prev = bins[(i - 1 + BINS) % BINS];
        const next = bins[(i + 1) % BINS];
        const score = b.w + 0.35 * (prev.w + next.w);
        let H = (Math.atan2(b.sinH, b.cosH) * 180) / Math.PI;
        if (H < 0) H += 360;
        return {
          score,
          w: b.w,
          H: b.w > 0 ? H : i * 10 + 5,
          C: b.w > 0 ? b.cSum / b.w : 0.12,
          L: b.w > 0 ? b.lSum / b.w : 0.62
        };
      }).sort((a, b) => b.score - a.score);

      const doms = [];
      for (const cand of ranked) {
        if (cand.w <= 0) continue;
        if (doms.length === 0) {
          doms.push(cand);
        } else if (doms.length < 3 && cand.score >= doms[0].score * 0.09) {
          if (doms.every(d => hueDistDeg(d.H, cand.H) >= 38)) {
            doms.push(cand);
          }
        }
        if (doms.length >= 3) break;
      }
      return buildOklchHarmony(doms.length ? doms : [{ H: fbOk.H, C: 0.14, L: 0.65 }]);
    } catch {
      return buildOklchHarmony([{ H: fbOk.H, C: Math.max(fbOk.C, 0.14), L: fbOk.L }]);
    }
  }

  // =========================================================================
  // Real-Time Web Audio Beat-Onset, Asymmetric-Baseline & Dynamic-Peak Analyzer
  // =========================================================================
  function createAudioAnalyzer(audio) {
    let ctx = null, analyser = null, exportAudioDest = null, freq = null, prevFreq = null, connected = false, failed = false;
    // Asymmetric transient baselines + long-window song/section envelope so verse stays restrained and chorus erupts!
    let avgBass = 0.14, avgFlux = 0.025, avgRms = 0.12;
    let peakBass = 0.28, peakRms = 0.26;
    let longPeakBass = 0.30, longPeakRms = 0.28;
    let sectionRms = 0.08, smoothSection = 0.12;
    let smoothEnergy = 0.06, smoothRms = 0.06, smoothTreble = 0.04, beatHold = 0, lastBeatT = -10;
    let silentFrames = 0;
    const SPEC_BANDS = 28;
    const spectrum = new Float32Array(SPEC_BANDS);

    function ensure() {
      if (connected || failed || !audio) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { failed = true; return; }
        ctx = new AC();
        analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.50; // Crisp transient onset capture
        exportAudioDest = typeof ctx.createMediaStreamDestination === 'function'
          ? ctx.createMediaStreamDestination()
          : null;
        const src = ctx.createMediaElementSource(audio);
        src.connect(analyser);
        analyser.connect(ctx.destination);
        if (exportAudioDest) analyser.connect(exportAudioDest);
        freq = new Uint8Array(analyser.frequencyBinCount);
        prevFreq = new Float32Array(analyser.frequencyBinCount);
        connected = true;
      } catch {
        failed = true;
      }
    }

    function resume() {
      ensure();
      if (ctx && ctx.state === 'suspended') {
        return ctx.resume().catch(() => {});
      }
      return Promise.resolve();
    }

    function getExportAudioStream() {
      ensure();
      return exportAudioDest ? exportAudioDest.stream : null;
    }

    function getAudioContext() {
      ensure();
      return ctx;
    }

    // Track-accurate fallback only if Web Audio is genuinely unavailable or muted
    function synthMusicalEnergy(t, trackIndex, sensitivity) {
      const bpm = trackIndex === 1 ? 104 : trackIndex === 2 ? 72 : 88;
      const beatPeriod = 60 / bpm;
      const phase = (t / beatPeriod) % 1;
      const bar = Math.floor(t / (beatPeriod * 4));
      const phrasePos = ((t * 0.18) + trackIndex * 1.4) % (Math.PI * 2);
      const phraseWave = 0.5 - 0.5 * Math.cos(phrasePos);
      const isQuiet = phraseWave < 0.34;
      const isDrop = phraseWave > 0.72;
      const sectionLevel = isQuiet ? 0.12 : (isDrop ? 0.90 : lerp(0.28, 0.62, clamp((phraseWave - 0.34) / 0.38, 0, 1)));

      const kick = Math.pow(Math.max(0, 1 - phase * 5.2), 2.8);
      const snare = Math.pow(Math.max(0, 1 - Math.abs(phase - 0.5) * 7.0), 2.5) * (trackIndex === 2 ? 0.22 : 0.76);
      const barAccent = (bar % 4 === 3) ? 1.22 : (bar % 2 === 0 ? 1.0 : 0.84);

      const sensNorm = clamp((sensitivity - 0.35) / 1.65, 0, 1);
      const contrastPow = lerp(0.92, 1.55, sensNorm);

      let rawRms;
      if (isQuiet) rawRms = 0.06 + 0.06 * kick;
      else if (isDrop) rawRms = 0.52 + 0.44 * Math.max(kick, snare) * barAccent;
      else rawRms = 0.20 + 0.36 * Math.max(kick, snare * 0.75) * barAccent;

      const rms = clamp(Math.pow(clamp(rawRms, 0, 1), contrastPow) * lerp(0.75, 1.15, sensNorm), 0.04, 1);
      let beat = 0;
      if (!isQuiet) {
        if (phase < 0.062) {
          const drive = (isDrop ? 1.28 : 0.66) * barAccent * lerp(0.62, 1.22, sensNorm);
          beat = Math.tanh(drive * 0.88);
        } else if (isDrop && Math.abs(phase - 0.5) < 0.046 && trackIndex !== 2) {
          const drive = 0.78 * lerp(0.60, 1.18, sensNorm);
          beat = Math.tanh(drive * 0.85);
        }
      } else if (phase < 0.038 && bar % 2 === 0 && sensNorm > 0.48) {
        beat = 0.22;
      }

      return {
        energy: clamp(rms + beat * 0.34, 0.04, 1),
        rms,
        bass: clamp((isQuiet ? 0.09 : isDrop ? 0.65 : 0.32) + kick * 0.48, 0, 1),
        flux: beat * 0.46,
        beat,
        sectionLevel
      };
    }

    function sample(playing, dt, nowSec, trackIndex, sensitivity) {
      const sensNorm = clamp((sensitivity - 0.35) / 1.65, 0, 1);
      if (!playing) {
        smoothEnergy = lerp(smoothEnergy, 0.0, clamp(dt * 4.8, 0, 1));
        smoothRms = lerp(smoothRms, 0.0, clamp(dt * 4.8, 0, 1));
        smoothTreble = lerp(smoothTreble, 0.0, clamp(dt * 4.8, 0, 1));
        smoothSection = lerp(smoothSection, 0.08, clamp(dt * 1.6, 0, 1));
        beatHold = Math.max(0, beatHold - dt * 4.5);
        for (let b = 0; b < SPEC_BANDS; b++) spectrum[b] = lerp(spectrum[b], 0.0, clamp(dt * 6.0, 0, 1));
        return { energy: smoothEnergy, rms: smoothRms, bass: 0, treble: smoothTreble, flux: 0, beat: 0, beatHold, sectionLevel: smoothSection, liveAudio: false, spectrum };
      }

      let energy = 0, rms = 0, bass = 0, treble = 0, flux = 0, beat = 0, liveAudio = false;
      if (connected && analyser && freq && ctx && ctx.state === 'running' && !audio.muted) {
        analyser.getByteFrequencyData(freq);
        let subSum = 0, bSum = 0, mSum = 0, hSum = 0, sqSum = 0, posFlux = 0, lowFlux = 0;
        const nBins = 128;
        for (let i = 0; i < nBins; i++) {
          const v = freq[i] / 255;
          sqSum += v * v;
          if (i <= 2) subSum += v;
          if (i <= 7) bSum += v;
          else if (i <= 44) mSum += v;
          else hSum += v;
          const diff = v - prevFreq[i];
          if (diff > 0) {
            if (i <= 10) lowFlux += diff * 2.1;
            posFlux += diff * (i <= 12 ? 1.95 : i <= 48 ? 1.20 : 0.55);
          }
          prevFreq[i] = v;
        }

        const sub = subSum / 3;
        bass = bSum / 8;
        const mid = mSum / 37;
        const high = hSum / 83;
        treble = high;
        rms = Math.sqrt(sqSum / nBins);
        flux = posFlux / 24;
        const total = bass * 0.46 + mid * 0.36 + high * 0.18;

        if (total > 0.002 || rms > 0.002) {
          silentFrames = 0;
          liveAudio = true;
          for (let b = 0; b < SPEC_BANDS; b++) {
            const u = b / (SPEC_BANDS - 1);
            const bin0 = Math.floor(Math.pow(u, 1.55) * 108);
            const bin1 = Math.max(bin0 + 1, Math.floor(Math.pow((b + 1) / SPEC_BANDS, 1.55) * 112));
            let acc = 0;
            for (let k = bin0; k < bin1 && k < nBins; k++) acc += freq[k] / 255;
            const val = clamp((acc / Math.max(1, bin1 - bin0)) * (0.92 + u * 0.52), 0, 1);
            const rate = val > spectrum[b] ? 16.0 : 6.5;
            spectrum[b] = lerp(spectrum[b], val, clamp(dt * rate, 0, 1));
          }

          // Medium (~9s) + Long-window (~22s) peak trackers prevent quiet verses from auto-gaining to chorus loudness!
          peakBass     = Math.max(bass, lerp(peakBass,     Math.max(0.22, bass), clamp(dt * 0.11, 0, 1)));
          peakRms      = Math.max(rms,  lerp(peakRms,      Math.max(0.20, rms),  clamp(dt * 0.11, 0, 1)));
          longPeakBass = Math.max(bass, lerp(longPeakBass, Math.max(0.28, bass), clamp(dt * 0.045, 0, 1)));
          longPeakRms  = Math.max(rms,  lerp(longPeakRms,  Math.max(0.26, rms),  clamp(dt * 0.045, 0, 1)));

          // Slow section-energy envelope distinguishes calm verse vs full chorus
          const secRate = rms > sectionRms ? 0.62 : 0.34;
          sectionRms = lerp(sectionRms, rms, clamp(dt * secRate, 0, 1));
          const relSection = clamp((sectionRms / Math.max(0.24, longPeakRms) - 0.24) / 0.58, 0, 1);
          const absSection = clamp((sectionRms - 0.055) / 0.30, 0, 1);
          const targetSection = clamp(relSection * 0.68 + absSection * 0.32, 0, 1);
          smoothSection = lerp(smoothSection, targetSection, clamp(dt * 1.8, 0, 1));

          // Slow asymmetric baseline tracking (~0.85/s rise, ~1.35/s fall) so hits cleanly pierce baseline!
          const bassRate = bass > avgBass ? 0.85 : 1.35;
          const fluxRate = flux > avgFlux ? 0.90 : 1.50;
          avgBass = lerp(avgBass, bass, clamp(dt * bassRate, 0, 1));
          avgFlux = lerp(avgFlux, flux, clamp(dt * fluxRate, 0, 1));
          avgRms  = lerp(avgRms,  rms,  clamp(dt * 0.95, 0, 1));

          // Relative onset ratios anchored to longPeakBass so quiet verses don't falsely saturate
          const bassExcess = Math.max(0, bass - avgBass * lerp(1.22, 1.05, sensNorm));
          const fluxExcess = Math.max(0, flux - avgFlux * lerp(1.48, 1.10, sensNorm));
          const subPunch   = Math.max(0, (sub + lowFlux * 0.22) - avgBass * 1.12);
          const refBass = Math.max(0.26, longPeakBass * 0.58 + peakBass * 0.42);
          const onsetScore = (bassExcess * 1.65 + fluxExcess * 1.30 + subPunch * 0.85) / refBass;

          const baseThreshold = lerp(0.30, 0.088, sensNorm);
          const minGap = lerp(0.29, 0.165, sensNorm);
          const sinceBeat = nowSec - lastBeatT;
          // Smooth post-hit refractory threshold boost prevents machine-gunning at high sensitivity
          const refractory = Math.exp(-Math.max(0, sinceBeat - minGap) / 0.22) * 0.36;
          const effThreshold = baseThreshold * (1.0 + refractory) * lerp(1.22, 0.88, smoothSection);

          if (onsetScore > effThreshold && sinceBeat > minGap) {
            const normLoud = clamp(rms / Math.max(0.24, longPeakRms), 0.12, 1.12);
            const secGain = lerp(0.42, 1.18, smoothSection);
            const excess = onsetScore - effThreshold * 0.45;
            const rawDrive = (excess / (baseThreshold * 0.85 + 0.16)) * (0.34 + 0.66 * normLoud) * secGain * lerp(0.65, 1.24, sensNorm);
            // Smooth tanh soft compression preserves dynamic headroom between light syllables and heavy drops
            beat = clamp(Math.tanh(rawDrive * 0.90), 0.15, 0.99);
            lastBeatT = nowSec;
            beatHold = beat;
          }

          // Normalized dynamic energy preserving loud/quiet phrase contrast
          const normRms = clamp(rms / Math.max(0.24, longPeakRms), 0.02, 1.0);
          const contrastExp = lerp(1.00, 1.68, sensNorm);
          energy = clamp(Math.pow(normRms, contrastExp) * (0.42 + 0.58 * clamp(total * 2.1, 0.08, 1.0)) + Math.tanh(onsetScore * 0.72) * 0.45, 0.03, 1.0);
        } else {
          silentFrames++;
        }
      } else {
        silentFrames++;
      }

      if (!liveAudio && silentFrames > 10) {
        const s = synthMusicalEnergy(audio.currentTime || nowSec, trackIndex, sensitivity);
        energy = s.energy;
        rms = s.rms;
        bass = s.bass;
        treble = clamp(s.rms * 0.65 + s.beat * 0.35, 0, 1);
        flux = s.flux;
        smoothSection = lerp(smoothSection, s.sectionLevel, clamp(dt * 1.8, 0, 1));
        if (s.beat > 0.18 && (nowSec - lastBeatT) > lerp(0.29, 0.165, sensNorm)) {
          beat = s.beat;
          lastBeatT = nowSec;
          beatHold = beat;
        }
        for (let b = 0; b < SPEC_BANDS; b++) {
          const u = b / (SPEC_BANDS - 1);
          const arch = Math.exp(-Math.pow((u - 0.5) / 0.42, 2));
          const wave = 0.5 + 0.5 * Math.sin(nowSec * (3.2 + (b % 5) * 0.7) + b * 0.65);
          const target = clamp((s.rms * 0.75 + s.beat * 0.42) * arch * (0.55 + 0.55 * wave), 0.03, 1.0);
          spectrum[b] = lerp(spectrum[b], target, clamp(dt * 9.0, 0, 1));
        }
      }

      beatHold = Math.max(beat, beatHold - dt * 3.8);
      const attackRate = energy > smoothEnergy ? 12.5 : 5.6;
      smoothEnergy = lerp(smoothEnergy, energy, clamp(dt * attackRate, 0, 1));
      smoothRms = lerp(smoothRms, rms, clamp(dt * 6.5, 0, 1));
      smoothTreble = lerp(smoothTreble, treble, clamp(dt * 7.0, 0, 1));
      return { energy: smoothEnergy, rms: smoothRms, bass, treble: smoothTreble, flux, beat, beatHold, sectionLevel: smoothSection, liveAudio, spectrum };
    }

    return { resume, sample, ensure, getExportAudioStream, getAudioContext };
  }

  // =========================================================================
  // WebGL2 Shaders
  // =========================================================================
  const GROUND_VS = `#version 300 es
  in vec2 aPos;
  out vec2 vUv;
  void main() {
    vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
    gl_Position = vec4(aPos, 0.0, 1.0);
  }`;

  const GROUND_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 fragColor;

  uniform sampler2D uPlate;
  uniform vec2 uRes;
  uniform float uTime;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uWarmAccent;
  uniform vec3 uAccentA;
  uniform vec3 uAccentB;
  uniform float uColorFollow;
  uniform float uGroundDim;
  uniform float uGlow;
  uniform float uEnergy;
  uniform float uBeatEnv;
  uniform int uImpactCount;
  uniform vec4 uImpacts[28];
  uniform int uMicroCount;
  uniform vec4 uMicroDrops[32];
  uniform int uBloomCount;
  uniform vec4 uBloomDrops[16];
  uniform int uReturnCount;
  uniform vec4 uReturnDrops[40];
  uniform float uBgScale;
  uniform float uBgOffsetY;

  float mirrorCoord(float v) {
    float m = mod(v, 2.0);
    return m > 1.0 ? 2.0 - m : m;
  }

  vec2 mirrorUv(vec2 p) {
    return clamp(vec2(mirrorCoord(p.x), mirrorCoord(p.y)), vec2(0.001), vec2(0.999));
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  // Domain-warped multi-scale puddle cluster mask (breaks uniform stone speckles into organic pools!)
  float fbmPuddle(vec2 p) {
    vec2 warp = vec2(vnoise(p * 1.35 + 3.1), vnoise(p * 1.35 + 17.7)) - 0.5;
    float n1 = vnoise(p + warp * 0.90);
    float n2 = vnoise(p * 2.40 - warp * 0.65 + 9.4);
    float n3 = vnoise(p * 5.20 + warp * 0.40 + 21.8);
    return n1 * 0.56 + n2 * 0.30 + n3 * 0.14;
  }

  // Optical prism / thin-film rainbow spectrum helper for crisp wet-stone & droplet refraction
  vec3 spectralRainbow(float t) {
    return clamp(0.55 + 0.45 * cos(6.28318 * (t + vec3(0.00, 0.33, 0.67))), 0.0, 1.0);
  }

  // Strictly stone-locked cell shimmer: NO fuzzy Gaussian blob, only per-pebble phase & color tint
  vec2 stoneCellPulse(vec2 p, float t, float seedOff, float sweepMod) {
    vec2 id = floor(p);
    float rnd = hash21(id + seedOff);
    float activeMask = smoothstep(0.24, 0.84, rnd);
    float phase = hash21(id + seedOff + 73.1) * 6.2831;
    float freq = (1.15 + hash21(id + seedOff + 97.3) * 2.55) * (1.0 + sweepMod * 0.55);
    float pulse = pow(0.5 + 0.5 * sin(t * freq + phase + sweepMod * 1.45), 3.2) * activeMask;
    float hueSel = hash21(id + seedOff + 129.5);
    return vec2(pulse, hueSel);
  }

  void main() {
    float aspect = uRes.x / uRes.y;
    vec2 uv = vUv;
    vec2 duv = vec2(0.0);
    float rippleSpark = 0.0;
    float impactBloomRim = 0.0;
    float impactBloomCrest = 0.0;
    float impactBloomWet = 0.0;
    float splashRefl = 0.0;
    float edgeCatch = 0.0;
    float impactFacetGlint = 0.0;
    float microShimmer = 0.0;
    float microRim = 0.0;
    float bloomRim = 0.0;
    float bloomCore = 0.0;
    float bloomWet = 0.0;
    float retRim = 0.0;
    float retSharpRim = 0.0;
    float retCore = 0.0;
    float retWet = 0.0;

    // 1. Hero Firework Subtle Liquid Ground Bloom & Broken Gravel-Facet Reflections (Screen Space, 0.96s)
    for (int i = 0; i < 28; i++) {
      if (i >= uImpactCount) break;
      vec4 imp = uImpacts[i];
      float age = imp.z;
      float str = imp.w;
      if (age <= 0.0 || age > 0.96) continue;

      vec2 d = uv - imp.xy;
      vec2 ed = vec2(d.x * aspect, d.y * 2.25);
      float dist = length(ed);
      if (dist > 0.22 * str + 0.03) continue;

      float tNorm = clamp(age / 0.94, 0.0, 1.0);
      float rSpread = (0.012 + 0.105 * pow(tNorm, 0.58)) * str;
      float ringW = (0.0065 + 0.0145 * tNorm) * (0.76 + 0.24 * str);
      float outerRing = exp(-pow((dist - rSpread) / ringW, 2.0));
      float outerSharp = exp(-pow((dist - rSpread) / (ringW * 0.46), 2.0));
      float rMid = rSpread * 0.58;
      float midRing = exp(-pow((dist - rMid) / (ringW * 0.75), 2.0)) * 0.28 * smoothstep(0.06, 0.22, tNorm);

      float fade = smoothstep(0.0, 0.022, age) * (1.0 - smoothstep(0.16, 0.92, age));
      float wave = sin((dist - rSpread) * 195.0 - age * 10.5);
      float ringSum = outerRing * 0.92 + midRing * 0.42;

      if (dist > 0.0005 && ringSum > 0.01) {
        vec2 dir = ed / dist;
        duv += dir * (ringSum * (0.45 + 0.55 * wave) * fade * str * 0.0052);
      }
      rippleSpark += max(0.0, wave) * (outerRing + midRing * 0.35) * fade * str;
      impactBloomRim += ringSum * fade * str;
      impactBloomCrest += (outerSharp * 0.78 + midRing * 0.24) * fade * str;
      float wetPool = (1.0 - smoothstep(rSpread * 0.48, rSpread * 1.02, dist)) * smoothstep(0.015, 0.12, tNorm) * (1.0 - smoothstep(0.18, 0.85, tNorm));
      impactBloomWet += wetPool * str;

      if (d.y > -0.006 && d.y < 0.21 * str && abs(d.x) < 0.105 * str) {
        float rx = exp(-pow(d.x / (0.040 * str + 0.009), 2.0));
        float ry = exp(-max(0.0, d.y) / (0.082 * str + 0.020));
        float rfade = (1.0 - smoothstep(0.08, 0.52, age)) * smoothstep(0.0, 0.02, age);
        splashRefl += rx * ry * rfade * str;
      }

      if (age > 0.03 && age < 0.42 && dist < 0.095 * str + 0.01) {
        float lFade = smoothstep(0.03, 0.11, age) * (1.0 - smoothstep(0.16, 0.42, age));
        edgeCatch += exp(-pow(dist / (0.055 * str + 0.010), 2.0)) * lFade * str;
      }

      if (age < 0.24 && dist < 0.060 * str) {
        float pFade = (1.0 - age / 0.24);
        impactFacetGlint += exp(-pow(dist / (0.028 * str + 0.005), 2.0)) * pFade * str;
      }
    }

    // 2. Micro-Drizzle & Delicate Secondary Returning-Droplet Water-Film Micro-Wobbles (Screen Space, 32 slots)
    for (int i = 0; i < 32; i++) {
      if (i >= uMicroCount) break;
      vec4 md = uMicroDrops[i];
      float age = md.z;
      float str = clamp(md.w, 0.10, 1.10);
      if (age <= 0.0 || age > 0.56) continue;

      vec2 d = uv - md.xy;
      vec2 ed = vec2(d.x * aspect, d.y * 2.30);
      float dist = length(ed);
      float maxDist = 0.032 + 0.052 * str;
      if (dist > maxDist) continue;

      float rFront = age * (0.044 + 0.068 * str);
      float ringW = 0.0055 + 0.0110 * age * (0.55 + 0.45 * str);
      float env = exp(-pow((dist - rFront) / ringW, 2.0));
      float fade = (1.0 - smoothstep(0.10, 0.54, age)) * smoothstep(0.0, 0.025, age);
      float wobble = sin((dist - rFront) * 300.0 - age * 15.0);

      if (dist > 0.0004 && env > 0.01) {
        duv += (ed / dist) * (wobble * env * fade * (str * str * 0.0042));
      }
      float pin = exp(-pow(dist / (0.0055 + 0.0040 * str), 2.0)) * (1.0 - smoothstep(0.0, 0.18, age));
      microShimmer += (max(0.0, wobble) * env * 0.58 + pin * 0.72) * fade * str;
      microRim += env * fade * str;
    }

    // 2.5. Heavy Random Raindrops Blooming / Spreading on Wet Ground (Screen Space, 16 slots)
    float bloomCrest = 0.0;
    for (int i = 0; i < 16; i++) {
      if (i >= uBloomCount) break;
      vec4 bd = uBloomDrops[i];
      float age = bd.z;
      float sc = bd.w;
      if (age <= 0.0 || age > 1.28) continue;

      vec2 d = uv - bd.xy;
      vec2 ed = vec2(d.x * aspect, d.y * 2.25);
      float dist = length(ed);
      if (dist > 0.20 * sc) continue;

      float tNorm = clamp(age / 1.15, 0.0, 1.0);
      float rSpread = (0.010 + 0.096 * pow(tNorm, 0.62)) * sc;
      float ringW = (0.0045 + 0.0115 * tNorm) * sc;
      float outerRing = exp(-pow((dist - rSpread) / ringW, 2.0));
      float outerSharp = exp(-pow((dist - rSpread) / (ringW * 0.38), 2.0));
      float rInner = rSpread * 0.60;
      float innerRing = exp(-pow((dist - rInner) / (ringW * 0.62), 2.0)) * 0.52 * smoothstep(0.06, 0.24, tNorm);
      float fade = smoothstep(0.0, 0.035, age) * (1.0 - smoothstep(0.26, 1.12, age));
      float wave = sin((dist - rSpread) * 210.0 - age * 10.0);

      if (dist > 0.0005 && (outerRing > 0.01 || innerRing > 0.01)) {
        duv += (ed / dist) * ((outerRing * 0.82 + innerRing * 0.48) * (0.45 + 0.55 * wave) * fade * sc * 0.0072);
      }
      float coreWet = exp(-pow(dist / (0.012 * sc + 0.008 * tNorm), 2.0)) * (1.0 - smoothstep(0.03, 0.24, tNorm));
      float wetPool = (1.0 - smoothstep(rSpread * 0.55, rSpread * 1.04, dist)) * smoothstep(0.02, 0.14, tNorm) * (1.0 - smoothstep(0.24, 0.92, tNorm));
      bloomRim += (outerRing * 0.85 + innerRing * 0.52) * fade * sc;
      bloomCrest += (outerSharp * 0.80 + innerRing * 0.35) * fade * sc;
      bloomCore += coreWet * sc;
      bloomWet += wetPool * sc;
    }

    // 2.8. Splashed Firework Droplets Returning to Ground -> Subtle Perceptible Water-Film Ripples (40 dedicated slots)
    for (int i = 0; i < 40; i++) {
      if (i >= uReturnCount) break;
      vec4 rd = uReturnDrops[i];
      float age = rd.z;
      float sc = clamp(rd.w, 0.25, 1.05);
      if (age <= 0.0 || age > 0.60) continue;

      vec2 d = uv - rd.xy;
      vec2 ed = vec2(d.x * aspect, d.y * 2.32);
      float dist = length(ed);
      if (dist > 0.072 * sc + 0.008) continue;

      float tNorm = clamp(age / 0.58, 0.0, 1.0);
      float rSpread = (0.004 + 0.036 * pow(tNorm, 0.56)) * sc;
      float ringW = (0.0020 + 0.0044 * tNorm) * (0.70 + 0.30 * sc);
      float outerRing = exp(-pow((dist - rSpread) / ringW, 2.0));
      float outerSharp = exp(-pow((dist - rSpread) / (ringW * 0.45), 2.0));
      float innerRing = exp(-pow((dist - rSpread * 0.54) / (ringW * 0.68), 2.0)) * 0.40 * smoothstep(0.06, 0.24, tNorm);
      float fade = smoothstep(0.0, 0.020, age) * (1.0 - smoothstep(0.14, 0.58, age));
      float wave = sin((dist - rSpread) * 280.0 - age * 14.0);

      if (dist > 0.0004 && (outerRing > 0.01 || innerRing > 0.01)) {
        duv += (ed / dist) * ((outerRing * 0.85 + innerRing * 0.42) * (0.45 + 0.55 * wave) * fade * sc * 0.0046);
      }
      float kiss = exp(-pow(dist / (0.0048 * sc + 0.0032 * tNorm), 2.0)) * (1.0 - smoothstep(0.015, 0.12, tNorm));
      float pool = (1.0 - smoothstep(rSpread * 0.40, rSpread * 1.02, dist)) * smoothstep(0.015, 0.12, tNorm) * (1.0 - smoothstep(0.16, 0.54, tNorm));
      retRim += (outerRing * 0.86 + innerRing * 0.44) * fade * sc;
      retSharpRim += outerSharp * fade * sc;
      retCore += kiss * sc;
      retWet += pool * sc;
    }

    // Proportional Background Scale & Vertical Pan with Seamless Mirror Tiling (Zero Edge Stretching!)
    float bgSc = max(1.0, uBgScale);
    vec2 bgUv = (uv - vec2(0.5)) / bgSc + vec2(0.5, 0.5 - uBgOffsetY * 0.45);
    vec2 suvRaw = bgUv + duv / bgSc;
    vec2 suv = mirrorUv(suvRaw);
    vec2 stepUv = (1.0 / uRes) / bgSc;
    vec3 base = texture(uPlate, suv).rgb;
    vec3 n0 = texture(uPlate, mirrorUv(suvRaw + vec2(stepUv.x, 0.0))).rgb;
    vec3 n1 = texture(uPlate, mirrorUv(suvRaw - vec2(stepUv.x, 0.0))).rgb;
    vec3 n2 = texture(uPlate, mirrorUv(suvRaw + vec2(0.0, stepUv.y))).rgb;
    vec3 n3 = texture(uPlate, mirrorUv(suvRaw - vec2(0.0, stepUv.y))).rgb;
    vec3 blurTap = (n0 + n1 + n2 + n3) * 0.25;
    vec3 highPass = base - blurTap;
    vec3 sharpBase = clamp(base + highPass * 0.34, 0.0, 1.0);

    vec3 wideBlur = (
      texture(uPlate, mirrorUv(suvRaw + vec2(stepUv.x * 2.4, stepUv.y * 2.0))).rgb +
      texture(uPlate, mirrorUv(suvRaw - vec2(stepUv.x * 2.4, stepUv.y * 2.0))).rgb +
      texture(uPlate, mirrorUv(suvRaw + vec2(-stepUv.x * 2.4, stepUv.y * 2.0))).rgb +
      texture(uPlate, mirrorUv(suvRaw + vec2(stepUv.x * 2.4, -stepUv.y * 2.0))).rgb
    ) * 0.25;

    // Sweet-Spot UI Quiet Zones (Anchored in Screen Space so Red Box 2 mid-lower gravel shines cleanly while title/bar/controls stay dark & legible)
    float topQuiet = smoothstep(0.23, 0.02, uv.y);
    float botQuiet = smoothstep(0.59, 0.82, uv.y);
    float uiQuiet = clamp(max(topQuiet, botQuiet), 0.0, 1.0);

    vec3 plateCol = mix(sharpBase, mix(sharpBase, wideBlur, 0.14), uiQuiet);
    float luma = dot(plateCol, vec3(0.299, 0.587, 0.114));
    float blurLuma = dot(blurTap, vec3(0.299, 0.587, 0.114));
    float ridgePeak = smoothstep(0.010, 0.115, luma - blurLuma);

    // Preserve natural wet gravel crevices (pure deep black) & sharp specular stone facets
    float creviceKeep = smoothstep(0.052, 0.175, luma);
    float specMask = pow(smoothstep(0.10, 0.48, luma), 1.18);
    float facetMask = clamp(pow(smoothstep(0.125, 0.46, luma), 1.88) * (0.76 + 0.64 * ridgePeak), 0.0, 1.0);

    // Detect monochrome/analogous cover palettes (e.g. green-on-green) to gently enrich night-street micro warm/cool contrast
    float hueProximity = clamp(dot(normalize(uPrimary + vec3(0.001)), normalize(uSecondary + vec3(0.001))), 0.0, 1.0);
    float monoBoost = smoothstep(0.84, 0.992, hueProximity);

    // Neutralize dry brownish mineral bias on wet stones so cover colors & prism refractions read cleanly across the whole ground
    vec3 lumaGray = vec3(luma);
    vec3 wetPlate = mix(plateCol, lumaGray * 0.96, uColorFollow * smoothstep(0.07, 0.30, luma) * 0.78);

    // 3. Organic Multi-Scale Puddle Clustering Mask (Locked to Background Space)
    float puddleNoise = fbmPuddle(vec2(bgUv.x * 3.4, bgUv.y * 6.8));
    float puddleCluster = smoothstep(0.28, 0.74, puddleNoise);
    float microPool = smoothstep(0.32, 0.76, vnoise(suvRaw * vec2(14.0, 28.0) + vec2(4.2, -2.7)));

    // 3.5. Whole-Ground Swaying Street / Passing Vehicle Headlight Shimmer ("整个地面灯光晃动")
    float cycA = fract(uTime * 0.145);
    float sweepPosA = mix(-0.45, 1.45, cycA);
    float diagCoordA = bgUv.x * 0.88 + (bgUv.y - 0.45) * 0.28;
    float sweepGateA = smoothstep(0.03, 0.20, cycA) * (1.0 - smoothstep(0.78, 0.97, cycA));
    float sweepA = exp(-pow((diagCoordA - sweepPosA) / 0.26, 2.0)) * sweepGateA;

    float cycB = fract(uTime * 0.095 + 0.43);
    float sweepPosB = mix(1.38, -0.38, cycB);
    float diagCoordB = bgUv.x * 0.84 - (bgUv.y - 0.50) * 0.22;
    float sweepGateB = smoothstep(0.04, 0.22, cycB) * (1.0 - smoothstep(0.74, 0.96, cycB));
    float sweepB = exp(-pow((diagCoordB - sweepPosB) / 0.30, 2.0)) * sweepGateB * 0.82;

    float globalSway = 0.5 + 0.5 * sin(uTime * 1.35 + bgUv.x * 3.8 + bgUv.y * 2.6 + 0.6 * sin(uTime * 0.72 - bgUv.y * 4.2));
    float shimmerRipple = 0.76 + 0.24 * sin(uTime * 3.4 + bgUv.x * 7.2 - bgUv.y * 5.4);
    float carSweep = clamp((sweepA + sweepB * 0.92 + globalSway * 0.42) * shimmerRipple, 0.0, 1.35);

    // 4. Primary Hero Light Source = Album Cover Dominant Color (Pure cover-tinted lamp glow, NO rainbow in top-right lamp zone)
    float lampZone = exp(-(pow((bgUv.x - 0.71) / 0.24, 2.0) + pow((bgUv.y - 0.30) / 0.13, 2.0)));
    lampZone *= smoothstep(0.12, 0.25, uv.y) * (1.0 - topQuiet * 0.82);

    vec3 coverMainLight = mix(uPrimary * 1.48, mix(uSecondary * 1.24, vec3(0.96, 0.99, 1.0), 0.44), smoothstep(0.36, 0.82, luma));
    vec3 fallbackWarmLamp = vec3(1.0, 0.78, 0.42) * 1.35;
    vec3 heroLampColor = mix(fallbackWarmLamp, coverMainLight, uColorFollow);

    vec3 coolCover = mix(vec3(0.42, 0.78, 1.0), mix(uPrimary, uSecondary, clamp(bgUv.x * 0.65 + 0.15, 0.0, 1.0)), uColorFollow);

    float organicAtten = mix(0.46, 1.06, puddleCluster * 0.74 + microPool * 0.26);
    float swayFacetBoost = mix(0.84, 1.28, clamp(carSweep * 0.74, 0.0, 1.0));
    float zoneKeep = max(organicAtten * mix(1.0, swayFacetBoost, 0.65 * facetMask), lampZone * (0.94 + 0.14 * globalSway));

    // Base wet stones stay anchored to cover OKLCH palette (natural cover mood without painting large stones rainbow)
    float pebbleSeed = hash21(floor(suvRaw * vec2(115.0, 240.0)) + 19.7);
    float regionTint = vnoise(suvRaw * vec2(4.6, 9.2) + vec2(7.3, -4.1));
    float pSel = fract(pebbleSeed * 0.72 + regionTint * 0.42);
    vec3 nightAmber = vec3(1.0, 0.74, 0.36);
    vec3 coolMoonCyan = vec3(0.74, 0.93, 1.0);

    vec3 harmonyHue = uPrimary * 1.18;
    if (pSel < 0.38) harmonyHue = uPrimary * 1.22;
    else if (pSel < 0.60) harmonyHue = mix(uPrimary, uSecondary, 0.58) * 1.18;
    else if (pSel < 0.76) harmonyHue = mix(uAccentA, mix(uPrimary, coolMoonCyan, 0.30 * monoBoost), 0.32) * 1.18;
    else if (pSel < 0.89) harmonyHue = mix(uAccentB, mix(uWarmAccent, nightAmber, 0.34 * monoBoost), 0.36) * 1.16;
    else harmonyHue = mix(uWarmAccent, mix(uSecondary, nightAmber, 0.40 * monoBoost), 0.34) * 1.16;

    vec3 facetColor = mix(coolCover, harmonyHue, uColorFollow * 0.92);

    // Crisp pebble wet-sheen coloration
    vec3 coverAmbientBase = mix(uPrimary * 1.02, mix(uSecondary, uAccentA, 0.45), regionTint);
    vec3 ambientWet = mix(wetPlate, wetPlate * (0.60 + 0.68 * coverAmbientBase), uColorFollow * smoothstep(0.08, 0.34, luma) * 0.76);
    vec3 baseWet = mix(ambientWet, lumaGray * (facetColor * 1.54), clamp(specMask * (0.64 + 0.30 * uColorFollow), 0.0, 0.94));

    // Strict gravel-crevice rejection & sharper specular inside lampZone so upper-right stays clean cover light
    float lampCrevice = smoothstep(0.075, 0.22, luma);
    float lampSpec = pow(facetMask, 1.38) * (0.65 + 0.88 * ridgePeak);
    vec3 lampLit = (lumaGray * (0.30 + 1.24 * lampSpec)) * heroLampColor * lampCrevice * (1.0 + 0.24 * uBeatEnv + 0.14 * (globalSway - 0.5));
    vec3 tintedSpec = mix(baseWet * zoneKeep, lampLit, clamp(lampZone * lampCrevice * 0.96, 0.0, 1.0));

    // 5. Restrained Twinkling Rainbow Micro-Specks ("一点点彩虹小碎光" — ONLY on tiny sharp stone facets & micro-twinkles!)
    vec2 cellA = stoneCellPulse(suvRaw * vec2(66.0, 138.0), uTime, 11.3, carSweep);
    vec2 cellB = stoneCellPulse(vec2(suvRaw.x * 108.0 + suvRaw.y * 22.0, suvRaw.y * 224.0 - suvRaw.x * 20.0), uTime, 57.9, carSweep * 1.25);
    float twInt = clamp(cellA.x * 0.80 + cellB.x * 0.74, 0.0, 1.30);
    float hueSel = cellA.x >= cellB.x ? cellA.y : cellB.y;
    vec3 rawPrismSpark = spectralRainbow(fract(hueSel * 3.17 + regionTint * 0.45 + carSweep * 0.24));
    float psLuma = dot(rawPrismSpark, vec3(0.299, 0.587, 0.114));
    vec3 prismSpark = clamp(mix(vec3(psLuma), rawPrismSpark, 1.24) * 1.44, 0.0, 1.65);

    vec3 microStreetHue = uPrimary * 1.32;
    if (hueSel < 0.24) microStreetHue = uPrimary * 1.34;
    else if (hueSel < 0.42) microStreetHue = mix(uSecondary * 1.30, prismSpark, 0.52);
    else if (hueSel < 0.62) microStreetHue = mix(prismSpark, coolMoonCyan * 1.36, 0.34);
    else if (hueSel < 0.80) microStreetHue = mix(prismSpark, nightAmber * 1.38, 0.38);
    else microStreetHue = prismSpark;

    // Sparse tiny sharp pinpoint rainbow glints inside the mid/lower gravel zone (never large blocks, never top-right lampZone)
    float tinyPinSeed = hash21(floor(suvRaw * vec2(142.0, 300.0)) + 29.4);
    float tinyPinMask = smoothstep(0.76, 0.97, tinyPinSeed) * pow(ridgePeak, 2.0) * pow(facetMask, 1.55) * creviceKeep;
    vec3 tinyPinRaw = spectralRainbow(fract(tinyPinSeed * 5.73 + regionTint * 0.38 + carSweep * 0.20));
    float tpLuma = dot(tinyPinRaw, vec3(0.299, 0.587, 0.114));
    vec3 tinyPinPrism = clamp(mix(vec3(tpLuma), tinyPinRaw, 1.24) * 1.38, 0.0, 1.60);

    // Passing vehicle headlight adds warm amber (sweepA) & cool cyan-prism (sweepB) directional micro-ripple
    vec3 sweepWarmCol = mix(nightAmber * 1.34, prismSpark, 0.36);
    vec3 sweepCoolCol = mix(coolMoonCyan * 1.34, prismSpark, 0.44);
    vec3 passingLightHue = mix(microStreetHue, sweepWarmCol, clamp(sweepA * 0.46, 0.0, 0.76));
    passingLightHue = mix(passingLightHue, sweepCoolCol, clamp(sweepB * 0.42, 0.0, 0.72));

    float focusMask = (1.0 - topQuiet * 0.74) * (1.0 - botQuiet * 0.86);
    float peripheralMask = (1.0 - lampZone * 0.84) * mix(0.50, 1.06, puddleCluster);
    float pulseBoost = (0.54 + 0.24 * uEnergy + 0.34 * uBeatEnv) * (0.88 + carSweep * 0.62);
    float crispGlintCarrier = pow(facetMask, 1.28) * (0.44 + 0.92 * pow(ridgePeak, 1.35)) * creviceKeep;
    float twinkleGlow = mix(0.72, 1.48, clamp(uGlow / 1.5, 0.0, 1.0));
    vec3 streetTwinkle = passingLightHue * (twInt * crispGlintCarrier * focusMask * peripheralMask * pulseBoost * twinkleGlow)
                       + tinyPinPrism * (tinyPinMask * 0.52 * focusMask * peripheralMask * (0.80 + 0.45 * carSweep) * twinkleGlow);

    float groundDim = clamp(uGroundDim, 0.0, 1.5);
    float baseDimMul = groundDim <= 0.75
      ? mix(1.06, 0.54, groundDim)
      : mix(0.67, 0.14, clamp((groundDim - 0.75) / 0.75, 0.0, 1.0));
    float glintDimMul = mix(1.0, 0.38, smoothstep(0.70, 1.50, groundDim));
    float splashReflDimMul = mix(1.0, 0.45, smoothstep(0.75, 1.50, groundDim));
    float splashGlow = mix(0.84, 1.44, clamp(uGlow / 1.5, 0.0, 1.0));

    vec3 tinted = tintedSpec * mix(0.48, 1.05, creviceKeep);
    tinted *= baseDimMul;
    tinted += streetTwinkle * glintDimMul;
    // Whole-ground swaying headlight & streetlamp sheen strictly on crisp wet stone ridges
    vec3 grazingSweepCol = mix(mix(coverAmbientBase, sweepWarmCol, 0.36 + 0.28 * monoBoost), sweepCoolCol, clamp(sweepB * 0.65, 0.0, 0.65));
    tinted += grazingSweepCol * (crispGlintCarrier * carSweep * 0.34 * twinkleGlow * focusMask * (1.0 - lampZone * 0.65) * glintDimMul);

    // Beat-responsive crisp pebble facet breathing
    tinted += heroLampColor * (crispGlintCarrier * (0.06 + 0.20 * uEnergy + 0.30 * uBeatEnv) * uGlow * focusMask * max(lampZone, puddleCluster * 0.44) * glintDimMul);

    // Hero firework liquid ground bloom (zero soft circular halo on landing; strictly sharp pebble-edge catch & wet reflection)
    vec3 heroBloomCol = mix(vec3(0.50, 0.84, 1.0), uPrimary * 1.30, uColorFollow);
    vec3 heroLightGlow = mix(heroBloomCol, vec3(0.94, 0.98, 1.0), 0.28);
    float sharpPebbleEdges = pow(ridgePeak, 1.65) * pow(facetMask, 1.55) * creviceKeep;
    tinted += heroBloomCol * impactBloomWet * (0.006 + 0.48 * specMask + 0.40 * facetMask) * 0.11 * uGlow * focusMask * splashReflDimMul;
    tinted += mix(heroBloomCol, vec3(0.95, 0.99, 1.0), 0.32) * impactBloomRim * (0.010 + 0.990 * pow(facetMask, 1.36)) * 0.34 * uGlow * focusMask * splashReflDimMul;
    tinted += mix(heroBloomCol, vec3(0.98, 0.99, 1.0), 0.48) * impactBloomCrest * (0.012 + 0.44 * specMask + 0.46 * facetMask) * 0.18 * uGlow * focusMask * splashReflDimMul;
    tinted += mix(heroBloomCol, vec3(0.96, 0.99, 1.0), 0.36) * rippleSpark * pow(facetMask, 1.32) * 0.54 * uGlow * focusMask * splashReflDimMul;
    // Crisp nearby small pebble edges catching light ONLY as splash erupts (never a glowing ring before bloom)
    tinted += heroLightGlow * edgeCatch * sharpPebbleEdges * 0.46 * twinkleGlow * focusMask * splashReflDimMul;
    tinted += mix(heroBloomCol, vec3(0.96, 0.99, 1.0), 0.32) * splashRefl * facetMask * 1.08 * uGlow * focusMask * splashReflDimMul;
    tinted += mix(heroBloomCol, vec3(1.0), 0.52) * impactFacetGlint * (0.06 + 0.94 * facetMask) * 1.18 * uGlow * focusMask * splashReflDimMul;

    // Delicate micro-drizzle water-film shimmer
    vec3 microRippleCol = mix(uPrimary * 1.24, vec3(0.92, 0.97, 1.0), 0.32);
    tinted += microRippleCol * microShimmer * (0.14 + 0.86 * facetMask) * 0.58 * uGlow * focusMask * glintDimMul;
    tinted += mix(microRippleCol, vec3(0.95, 0.99, 1.0), 0.36) * microRim * (0.04 + 0.96 * pow(facetMask, 1.30)) * 0.28 * uGlow * focusMask * splashReflDimMul;

    // Heavy random raindrop liquid ground bloom (gentle natural puddle shimmer, secondary under hero splash)
    vec3 bloomTint = mix(uPrimary * 1.24, mix(uSecondary * 1.18, uAccentA * 1.14, 0.36), 0.34);
    vec3 bloomCol = mix(vec3(0.54, 0.86, 1.0), bloomTint, uColorFollow);
    tinted += bloomCol * bloomWet * (0.010 + 0.52 * specMask + 0.42 * facetMask) * 0.14 * uGlow * focusMask * splashReflDimMul;
    tinted += mix(bloomCol, vec3(0.94, 0.98, 1.0), 0.30) * bloomRim * (0.015 + 0.985 * pow(facetMask, 1.25)) * 0.36 * uGlow * focusMask * splashReflDimMul;
    tinted += mix(bloomCol, vec3(0.96, 0.99, 1.0), 0.46) * bloomCrest * (0.020 + 0.48 * specMask + 0.40 * facetMask) * 0.20 * uGlow * focusMask * splashReflDimMul;
    tinted += mix(bloomCol, vec3(0.98, 0.99, 1.0), 0.56) * bloomCore * (0.045 + 0.955 * facetMask) * 0.52 * uGlow * focusMask * splashReflDimMul;

    // Returned splashed droplets spreading subtly on the water surface right where ballistic rays touch down
    vec3 retCol = mix(heroBloomCol, vec3(0.94, 0.98, 1.0), 0.36);
    tinted += heroBloomCol * retWet * (0.016 + 0.42 * specMask + 0.34 * facetMask) * 0.06 * splashGlow * focusMask * splashReflDimMul;
    tinted += retCol * retRim * (0.11 + 0.89 * pow(specMask, 0.92)) * 0.22 * splashGlow * focusMask * splashReflDimMul;
    tinted += mix(retCol, vec3(0.99, 1.0, 1.0), 0.50) * retSharpRim * (0.10 + 0.90 * facetMask) * 0.28 * splashGlow * focusMask * splashReflDimMul;
    tinted += mix(retCol, vec3(1.0), 0.52) * retCore * (0.10 + 0.90 * specMask) * 0.26 * splashGlow * focusMask * splashReflDimMul;

    // 6. Sweet-Spot Top & Bottom Transitions (Continuous dark gravel, quiet bright specks around UI)
    float topAtten = mix(1.0, 0.31, pow(topQuiet, 0.95));
    float botAtten = mix(1.0, 0.30, pow(botQuiet, 0.92));
    tinted *= topAtten * botAtten;

    float uiCapWeight = clamp(max(topQuiet * 0.95, botQuiet * 1.05), 0.0, 1.0);
    float capLimit = mix(1.0, 0.21, uiCapWeight);
    float lumNow = max(dot(tinted, vec3(0.299, 0.587, 0.114)), 0.0001);
    if (lumNow > capLimit) {
      float excess = lumNow - capLimit;
      float compressed = capLimit + (excess / (1.0 + excess * 7.5)) * 0.22;
      tinted *= compressed / lumNow;
    }

    tinted = clamp(tinted, 0.0, 1.0);
    tinted = mix(tinted, tinted * tinted * (3.0 - 2.0 * tinted), 0.16);

    fragColor = vec4(tinted, 1.0);
  }`;

  const RIBBON_VS = `#version 300 es
  in vec2 aPos;
  in vec2 aUV;
  in vec4 aParams;
  out vec2 vUV;
  out vec4 vParams;
  out float vScreenY;
  void main() {
    vUV = aUV;
    vParams = aParams;
    vScreenY = 0.5 - aPos.y * 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }`;

  const RIBBON_FS = `#version 300 es
  precision highp float;
  in vec2 vUV;
  in vec4 vParams;
  in float vScreenY;
  out vec4 fragColor;

  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uWarmAccent;
  uniform vec3 uAccentA;
  uniform vec3 uAccentB;
  uniform float uColorFollow;
  uniform float uGlow;
  uniform float uSplashAlpha;

  vec3 spectralRainbow(float t) {
    return clamp(0.56 + 0.44 * cos(6.28318 * (t + vec3(0.00, 0.33, 0.67))), 0.0, 1.0);
  }

  void main() {
    float u = vUV.x;
    float v = abs(vUV.y);
    float alpha = vParams.x;
    float bright = vParams.y;
    float tintMix = vParams.z;
    float kind = vParams.w;

    float splashOpacity = (kind < 0.5) ? 1.0 : clamp(uSplashAlpha, 0.0, 1.5);
    if (splashOpacity < 0.004) discard;
    alpha *= splashOpacity;

    // Complete top-nav avoidance for splashes (dissolves cleanly to ~0 above vScreenY < 0.145)
    float botFade = smoothstep(0.75, 0.56, vScreenY);
    if (kind < 0.5) {
      float rainTopFade = smoothstep(0.05, 0.165, vScreenY);
      alpha *= mix(0.04, 1.0, rainTopFade) * mix(0.14, 1.0, botFade);
    } else {
      float splashTopFade = smoothstep(0.125, 0.215, vScreenY);
      splashTopFade *= splashTopFade;
      alpha *= splashTopFade * mix(0.16, 1.0, botFade);
    }
    if (alpha < 0.004) discard;

    // Screen-space pixel-adaptive Gaussian AA prevents thin diagonal filaments from breaking into dotted beads
    float aaV = max(fwidth(vUV.y), 0.08);
    float coreSigma = (kind < 0.5) ? max(0.36, aaV * 0.90) : max(0.32, aaV * 0.85);
    float haloSigma = max(0.68, aaV * 1.45);
    float core = exp(-0.5 * (v / coreSigma) * (v / coreSigma));
    float halo = exp(-0.5 * (v / haloSigma) * (v / haloSigma)) * ((kind < 0.5) ? 0.34 : 0.46);
    float edgeAA = 1.0 - smoothstep(1.0 - aaV * 1.15, 1.0, v);
    float radial = (core + halo) * edgeAA;
    if (radial < 0.010) discard;

    float along = 1.0;
    if (kind < 0.5) {
      // Smooth motion-blur rain curtain: no periodic sin beading, gentle head density fading into night sky
      float tailFade = pow(smoothstep(0.0, 0.88, u), 1.35);
      float headCap = smoothstep(1.0, 0.86, u);
      float headBody = exp(-pow((u - 0.86) / 0.14, 2.0)) * 0.20;
      along = tailFade * headCap + headBody * core;
    } else if (kind < 1.5) {
      float tail = pow(smoothstep(0.0, 0.72, u), 1.12);
      float tip = smoothstep(1.0, 0.88, u);
      float headGlint = exp(-pow((u - 0.84) / 0.16, 2.0)) * 0.65;
      along = (tail * tip) + headGlint * core;
    } else if (kind < 2.5) {
      along = smoothstep(0.0, 0.08, u) * pow(smoothstep(1.0, 0.06, u), 0.68);
    } else {
      float d2 = (u - 0.5) * (u - 0.5) * 4.0 + v * v;
      if (d2 > 1.0) discard;
      along = exp(-d2 * 3.2);
      radial = 1.0;
      core = exp(-d2 * 5.2);
    }

    // Decouple airborne splash crystal core from ground uGlow so lowering ground glow never dulls water cores
    float glowNorm = clamp((uGlow - 0.55) / 1.30, 0.0, 1.0);
    float haloGlow = mix(0.84, 1.38, glowNorm);
    float coreGlow = mix(1.02, 1.34, glowNorm);
    float effGlow = (kind < 0.5)
      ? mix(0.66, 1.04, glowNorm)
      : (kind > 2.5 ? coreGlow : mix(haloGlow, coreGlow, clamp(core, 0.0, 1.0)));

    float intensity = radial * along * alpha * bright * effGlow;
    if (intensity < 0.004) discard;

    // Hero droplets stay primary-led, with a delicate touch of optical rainbow dispersion on splash filaments & droplets
    float hueProximity = clamp(dot(normalize(uPrimary + vec3(0.001)), normalize(uSecondary + vec3(0.001))), 0.0, 1.0);
    float monoBoost = smoothstep(0.84, 0.992, hueProximity);
    vec3 rawPrismRim = spectralRainbow(fract(tintMix * 2.63 + u * 0.34 + v * 0.42));
    float prLuma = dot(rawPrismRim, vec3(0.299, 0.587, 0.114));
    vec3 prismRim = clamp(mix(vec3(prLuma), rawPrismRim, 1.24) * 1.26, 0.0, 1.50);
    vec3 coolIceRim = vec3(0.80, 0.95, 1.0);
    vec3 warmAmberRim = vec3(1.0, 0.82, 0.52);
    vec3 subAccent = uPrimary;
    if (tintMix < 0.50) {
      subAccent = mix(uPrimary, mix(uPrimary * 1.12, coolIceRim, 0.28 + 0.16 * monoBoost), smoothstep(0.18, 0.50, tintMix) * 0.44);
    } else if (tintMix < 0.68) {
      subAccent = mix(uPrimary, mix(uSecondary * 1.15, coolIceRim, 0.24 * monoBoost), 0.56);
    } else if (tintMix < 0.84) {
      subAccent = mix(uPrimary, mix(uAccentA * 1.16, prismRim, 0.34), 0.58);
    } else {
      subAccent = mix(mix(uWarmAccent * 1.14, warmAmberRim, 0.32 * monoBoost), mix(uAccentB * 1.15, prismRim, 0.36), 0.46);
    }
    float haloEdge = clamp((1.0 - core) * 1.18, 0.0, 1.0);
    float splashPrismAmt = (kind >= 0.5)
      ? clamp(haloEdge * (0.48 + 0.14 * monoBoost) + (tintMix > 0.62 ? 0.30 : 0.10) + (kind > 2.5 ? 0.16 : 0.0), 0.0, 0.72)
      : haloEdge * 0.16;
    vec3 refractedHue = mix(subAccent, prismRim, splashPrismAmt);
    vec3 coverHue = mix(mix(vec3(0.36, 0.78, 1.0), prismRim, haloEdge * 0.28), refractedHue, uColorFollow);
    vec3 whiteCore = mix(coverHue * 1.12 + vec3(0.28), vec3(0.97, 0.99, 1.0), (kind < 0.5) ? 0.52 : 0.68);
    float coreMix = (kind < 0.5)
      ? clamp(core * 0.42, 0.0, 0.56)
      : clamp(core * (0.32 + 0.36 * clamp(bright, 0.0, 1.35)), 0.0, 0.82);
    vec3 col = mix(coverHue * (kind < 0.5 ? 1.12 : 1.34), whiteCore, coreMix);

    float outA = clamp(intensity * (kind < 0.5 ? 0.16 : (kind > 1.5 ? 0.32 : 0.24)) * min(splashOpacity, 1.25), 0.0, 0.76);
    fragColor = vec4(col * intensity, outA);
  }`;

  function compileShader(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error('Shader compile failed: ' + log);
    }
    return s;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const p = gl.createProgram();
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p);
      gl.deleteProgram(p);
      throw new Error('Program link failed: ' + log);
    }
    return p;
  }

  // =========================================================================
  // Main Rain Fireworks Engine — Unified 3D Perspective + Beat Physics + Returning-Droplet Ripples
  // =========================================================================
  function createRainEngine(canvas, options = {}) {
    const W = options.width || 804;
    const H = options.height || 1748;
    canvas.width = W;
    canvas.height = H;
    const aspect = W / H;

    // Unified 50 deg downward-looking 3D camera
    const CAM_H = 3.2;
    const PITCH = 50 * Math.PI / 180;
    const SIN_P = Math.sin(PITCH);
    const COS_P = Math.cos(PITCH);
    const FOCAL = 1.18;

    function project3D(wx, wy, wz) {
      const dy = wy - CAM_H;
      const cz = -dy * SIN_P + wz * COS_P;
      if (cz <= 0.18) return null;
      const cy = dy * COS_P + wz * SIN_P;
      const invZ = FOCAL / cz;
      return {
        u: 0.5 + (wx * invZ) / aspect,
        v: 0.5 - cy * invZ,
        persp: invZ,
        cz
      };
    }

    function screenToGround(u, v) {
      const ndcX = (u - 0.5) * aspect / FOCAL;
      const ndcY = (0.5 - v) / FOCAL;
      const dirX = ndcX;
      const dirY = ndcY * COS_P - SIN_P;
      const dirZ = ndcY * SIN_P + COS_P;
      if (dirY >= -0.04) return null;
      const t = -CAM_H / dirY;
      return { x: dirX * t, y: 0, z: dirZ * t, dist: t };
    }

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true
    });
    if (!gl) throw new Error('WebGL2 unavailable');

    const groundProg = createProgram(gl, GROUND_VS, GROUND_FS);
    const ribbonProg = createProgram(gl, RIBBON_VS, RIBBON_FS);

    const groundVao = gl.createVertexArray();
    gl.bindVertexArray(groundVao);
    const groundVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, groundVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const gPosLoc = gl.getAttribLocation(groundProg, 'aPos');
    gl.enableVertexAttribArray(gPosLoc);
    gl.vertexAttribPointer(gPosLoc, 2, gl.FLOAT, false, 0, 0);

    const gU = {};
    for (const n of ['uPlate', 'uRes', 'uTime', 'uPrimary', 'uSecondary', 'uWarmAccent', 'uAccentA', 'uAccentB', 'uColorFollow', 'uGroundDim', 'uGlow', 'uEnergy', 'uBeatEnv', 'uImpactCount', 'uImpacts', 'uMicroCount', 'uMicroDrops', 'uBloomCount', 'uBloomDrops', 'uReturnCount', 'uReturnDrops', 'uBgScale', 'uBgOffsetY']) {
      gU[n] = gl.getUniformLocation(groundProg, n);
    }

    const MAX_QUADS = 36000;
    const FLOATS_PER_VERT = 8;
    const vData = new Float32Array(MAX_QUADS * 4 * FLOATS_PER_VERT);
    const iData = new Uint32Array(MAX_QUADS * 6);
    for (let q = 0; q < MAX_QUADS; q++) {
      const vi = q * 4, ii = q * 6;
      iData[ii] = vi; iData[ii + 1] = vi + 1; iData[ii + 2] = vi + 2;
      iData[ii + 3] = vi + 2; iData[ii + 4] = vi + 1; iData[ii + 5] = vi + 3;
    }

    const ribbonVao = gl.createVertexArray();
    gl.bindVertexArray(ribbonVao);
    const ribbonVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ribbonVbo);
    gl.bufferData(gl.ARRAY_BUFFER, vData.byteLength, gl.DYNAMIC_DRAW);
    const ribbonIbo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ribbonIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, iData, gl.STATIC_DRAW);

    const rPosLoc = gl.getAttribLocation(ribbonProg, 'aPos');
    const rUvLoc = gl.getAttribLocation(ribbonProg, 'aUV');
    const rParLoc = gl.getAttribLocation(ribbonProg, 'aParams');
    const stride = FLOATS_PER_VERT * 4;
    gl.enableVertexAttribArray(rPosLoc);
    gl.vertexAttribPointer(rPosLoc, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(rUvLoc);
    gl.vertexAttribPointer(rUvLoc, 2, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(rParLoc);
    gl.vertexAttribPointer(rParLoc, 4, gl.FLOAT, false, stride, 16);
    gl.bindVertexArray(null);

    const rU = {};
    for (const n of ['uPrimary', 'uSecondary', 'uWarmAccent', 'uAccentA', 'uAccentB', 'uColorFollow', 'uGlow', 'uSplashAlpha']) {
      rU[n] = gl.getUniformLocation(ribbonProg, n);
    }

    const plateTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, plateTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([10, 12, 16, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    let plateLoaded = false;

    function loadPlate(src) {
      const img = new Image();
      img.onload = () => {
        gl.bindTexture(gl.TEXTURE_2D, plateTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        plateLoaded = true;
      };
      img.src = src;
    }

    const params = {
      rainWidth: 1.0,
      splashDensity: 1.0,
      splashDuration: 1.0,
      splashWidth: 1.0,
      splashOpacity: 1.0,
      splashSize: 1.0,
      spread: 1.0,
      density: 1.0,
      glow: 1.15,
      sensitivity: 1.15,
      groundDim: 0.22,
      bgScale: 1.0,
      bgOffsetY: 0.0,
      colorFollow: 1.0
    };

    let curPrimary = [0.50, 0.85, 0.38];
    let curSecondary = [0.38, 0.82, 0.72];
    let curWarm = [0.95, 0.76, 0.42];
    let curAccentA = [0.44, 0.76, 0.90];
    let curAccentB = [0.88, 0.56, 0.74];
    let tgtPrimary = [...curPrimary];
    let tgtSecondary = [...curSecondary];
    let tgtWarm = [...curWarm];
    let tgtAccentA = [...curAccentA];
    let tgtAccentB = [...curAccentB];

    function setPalette(pal, instant = false) {
      if (!pal) return;
      tgtPrimary = [...pal.primary];
      tgtSecondary = [...(pal.secondary || pal.primary)];
      tgtWarm = [...(pal.warm || pal.accent || [0.96, 0.76, 0.42])];
      tgtAccentA = [...(pal.accentA || pal.secondary || pal.primary)];
      tgtAccentB = [...(pal.accentB || pal.warm || pal.secondary || pal.primary)];
      if (instant) {
        curPrimary = [...tgtPrimary];
        curSecondary = [...tgtSecondary];
        curWarm = [...tgtWarm];
        curAccentA = [...tgtAccentA];
        curAccentB = [...tgtAccentB];
      }
    }

    let seed = 133742;
    function rand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const randRange = (a, b) => a + (b - a) * rand();

    const falling = [];
    const splashes = [];
    const microSplashes = [];
    const impacts = [];
    const microDrops = [];
    const bloomDrops = [];
    const returnDrops = [];
    const pendingReturns = []; // Returning splashed droplets scheduled to hit wy = 0 -> secondary ripples!
    const impactBuf = new Float32Array(28 * 4);
    const microBuf = new Float32Array(32 * 4);
    const bloomBuf = new Float32Array(16 * 4);
    const returnBuf = new Float32Array(40 * 4);

    let simTime = 0;
    let fallAccum = 0;
    let microAccum = 0;
    let patterAccum = 0;
    let bloomAccum = 0;
    let heroCooldown = 0;
    let lastHeroX = 0.5;
    let curEnergy = 0.08;
    let curBeatEnv = 0.0;
    let sectionEnv = 0.14;
    let longRmsPeak = 0.28;
    let beatTriggerCount = 0;
    let secondaryRippleCount = 0;
    let bloomDropCount = 0;

    function pickSafeHeroU() {
      for (let tries = 0; tries < 6; tries++) {
        const candidate = randRange(0.24, 0.76);
        if (Math.abs(candidate - lastHeroX) > 0.15) {
          lastHeroX = candidate;
          return candidate;
        }
      }
      lastHeroX = randRange(0.25, 0.75);
      return lastHeroX;
    }

    function spawnMicroPatter(u, v, strength = null) {
      const mu = u !== undefined ? u : randRange(0.06, 0.94);
      const mv = v !== undefined ? v : randRange(0.19, 0.56);
      microDrops.push({
        x: mu,
        y: mv,
        age: 0.001,
        strength: strength !== null ? strength : randRange(0.45, 1.05)
      });
      if (microDrops.length > 32) microDrops.shift();
    }

    function spawnReturnBloom(u, v, strength = 0.55) {
      returnDrops.push({
        x: clamp(u, 0.04, 0.96),
        y: clamp(v, 0.17, 0.62),
        age: 0.001,
        strength: clamp(strength, 0.30, 0.95)
      });
      if (returnDrops.length > 40) returnDrops.shift();
    }

    // Solve exact landing time tFall > 0 when a 3D dragged ballistic droplet returns to wy = 0
    function solveLandingTime(vy, g, k) {
      let t = (2 * vy) / g; // vacuum estimate
      // 3 Newton iterations for y(t) = (vy + g/k)*(1 - exp(-k*t))/k - (g/k)*t = 0
      const A = vy + g / k;
      const B = g / k;
      for (let it = 0; it < 3; it++) {
        const e = Math.exp(-k * t);
        const y = (A * (1 - e)) / k - B * t;
        const dy = A * e - B;
        if (Math.abs(dy) < 1e-4) break;
        t = clamp(t - y / dy, 0.08, 1.15);
      }
      return t;
    }

    function spawnDrop3D(triggerStrength = 0, forcedU = null, forcedV = null) {
      if (falling.length > 900) return;
      const isHero = triggerStrength > 0;
      const tu = forcedU !== null ? forcedU : (isHero ? pickSafeHeroU() : randRange(0.04, 0.96));
      const tv = forcedV !== null ? forcedV : (isHero ? randRange(0.30, 0.54) : randRange(0.14, 0.60));
      const g = screenToGround(tu, tv);
      if (!g) return;

      const vy = -(isHero ? randRange(7.4, 9.6) : randRange(5.8, 8.6));
      const windX = randRange(-0.42, -0.22);
      const windZ = randRange(-0.18, 0.12);
      const startY = isHero ? randRange(1.8, 3.2) : randRange(1.6, 4.4);
      const flightT = startY / (-vy);

      falling.push({
        x: g.x - windX * flightT,
        y: startY,
        z: g.z - windZ * flightT,
        tx: g.x, tz: g.z,
        tu, tv,
        vx: windX, vy, vz: windZ,
        shutter: isHero ? randRange(0.055, 0.082) : randRange(0.036, 0.068),
        width: isHero ? randRange(1.20, 1.62) : randRange(0.72, 1.24),
        bright: isHero ? randRange(0.88, 1.32) : randRange(0.30, 0.88),
        tint: rand(),
        triggerStrength,
        isHeavyBloom: false,
        bloomScale: 0
      });
    }

    function spawnHeavyBloomDrop(forcedU = null, forcedV = null) {
      if (falling.length > 900) return;
      const tu = forcedU !== null ? forcedU : randRange(0.10, 0.90);
      const tv = forcedV !== null ? forcedV : randRange(0.18, 0.66);
      const g = screenToGround(tu, tv);
      if (!g) return;

      const vy = -randRange(6.8, 8.8);
      const windX = randRange(-0.36, -0.18);
      const windZ = randRange(-0.14, 0.10);
      const startY = randRange(1.9, 3.6);
      const flightT = startY / (-vy);

      falling.push({
        x: g.x - windX * flightT,
        y: startY,
        z: g.z - windZ * flightT,
        tx: g.x, tz: g.z,
        tu, tv,
        vx: windX, vy, vz: windZ,
        shutter: randRange(0.050, 0.074),
        width: randRange(1.12, 1.55),
        bright: randRange(0.85, 1.18),
        tint: rand(),
        triggerStrength: 0,
        isHeavyBloom: true,
        bloomScale: randRange(0.88, 1.55)
      });
    }

    function spawnBloomSplash(u, v, scale = 1.1) {
      const sc = clamp(scale, 0.75, 1.65);
      bloomDrops.push({
        x: clamp(u, 0.06, 0.94),
        y: clamp(v, 0.16, 0.68),
        age: 0.001,
        scale: sc,
        maxAge: randRange(0.95, 1.25)
      });
      if (bloomDrops.length > 16) bloomDrops.shift();
      bloomDropCount++;
      // Tiny low-profile ground kiss (3–4 short beads) so the spreading liquid bloom stays the hero
      if (microSplashes.length <= 90) {
        const g = screenToGround(u, v);
        if (g) {
          const rays = 3 + Math.floor(rand() * 2);
          const items = [];
          for (let i = 0; i < rays; i++) {
            const az = randRange(0, Math.PI * 2);
            const el = randRange(0.22, 0.55);
            items.push({
              dx: Math.cos(az) * Math.cos(el),
              dy: Math.sin(el),
              dz: Math.sin(az) * Math.cos(el),
              len: randRange(0.032, 0.065) * sc,
              bright: randRange(0.65, 1.15),
              width: randRange(0.75, 1.15)
            });
          }
          microSplashes.push({ wx: g.x, wz: g.z, age: 0, life: randRange(0.09, 0.14), tint: rand(), items });
        }
      }
    }

    function spawnSplash(u, v, strength) {
      const sizeMul = clamp(params.splashSize ?? 1.0, 0.40, 1.80);
      const sRaw = clamp(strength, 0.24, 1.58);
      const marginU = clamp(0.22 + 0.05 * sRaw * params.spread * Math.min(sizeMul, 1.35), 0.22, 0.34);
      const iu = clamp(u, marginU, 1 - marginU);
      const iv = clamp(v, 0.29, 0.54);
      const g = screenToGround(iu, iv);
      if (!g) return;

      impacts.push({ x: iu, y: iv, age: 0.001, strength: clamp(sRaw * lerp(0.82, 1.16, clamp((sizeMul - 0.4) / 1.4, 0, 1)), 0.22, 1.65) });
      if (impacts.length > 28) impacts.shift();

      const worldScale = sRaw * sizeMul * lerp(0.82, 1.18, clamp((iv - 0.26) / 0.30, 0, 1));
      const energyNorm = clamp((sRaw - 0.24) / 1.24, 0, 1);

      const lobeA = randRange(0, Math.PI * 2);
      const lobeB = lobeA + randRange(1.3, 3.8);
      const lobeBias = randRange(0.42, 0.76);

      // 1. 3D Curved Organic Liquid Crown Fan (richer arched liquid cluster, less dry dandelion spikes)
      const crownCount = Math.round(lerp(12, 66, Math.pow(energyNorm, 0.85)));
      const crownRays = [];
      for (let i = 0; i < crownCount; i++) {
        const frac = (i + randRange(-0.42, 0.42)) / Math.max(1, crownCount);
        const azimuth = frac * Math.PI * 2 + randRange(-0.18, 0.18);
        const clusterGain = 0.56 + 0.64 * Math.sin(frac * Math.PI * 3.1 + lobeA);
        const isLong = rand() < lerp(0.18, 0.38, energyNorm);
        const len3D = (isLong ? randRange(0.28, 0.58) : randRange(0.12, 0.34)) * worldScale * clusterGain * (0.78 + 0.24 * params.spread);
        const elev = randRange(0.34, 0.94);
        crownRays.push({
          dx: Math.cos(azimuth) * Math.cos(elev),
          dy: Math.sin(elev),
          dz: Math.sin(azimuth) * Math.cos(elev),
          droop: randRange(0.24, 0.52),
          maxLen: len3D,
          width: (isLong ? randRange(0.95, 1.58) : randRange(0.70, 1.24)) * lerp(0.80, 1.18, energyNorm),
          bright: randRange(0.46, 1.32) * (rand() < 0.34 ? 1.28 : 0.78) * lerp(0.80, 1.18, energyNorm),
          life: (isLong ? randRange(0.13, 0.24) : randRange(0.09, 0.17)) * lerp(0.85, 1.15, energyNorm),
          tint: rand()
        });
      }

      // 2. 3D Shattered Crystal Beads & Dense Liquid Base Impact Cluster
      const beadCount = Math.round(lerp(14, 72, Math.pow(energyNorm, 0.85)));
      const beads = [];
      for (let i = 0; i < beadCount; i++) {
        const ang = randRange(0, Math.PI * 2);
        const isBaseCluster = rand() < 0.48;
        const rad = (isBaseCluster ? randRange(0.01, 0.085) : randRange(0.03, 0.16)) * worldScale;
        const spd = (isBaseCluster ? randRange(0.45, 1.45) : randRange(0.95, 2.55)) * worldScale;
        beads.push({
          ox: Math.cos(ang) * rad,
          oz: Math.sin(ang) * rad,
          vx: Math.cos(ang) * spd * (isBaseCluster ? 0.62 : 0.78),
          vy: (isBaseCluster ? randRange(0.85, 2.15) : randRange(1.45, 3.35)) * worldScale,
          vz: Math.sin(ang) * spd * (isBaseCluster ? 0.62 : 0.78),
          gravity: isBaseCluster ? randRange(9.5, 14.5) : randRange(7.5, 11.5),
          size: (isBaseCluster ? randRange(1.40, 2.95) : randRange(0.90, 2.10)) * lerp(0.80, 1.20, energyNorm),
          bright: randRange(0.56, 1.48) * lerp(0.84, 1.18, energyNorm),
          life: (isBaseCluster ? randRange(0.11, 0.24) : randRange(0.18, 0.40)) * lerp(0.86, 1.16, energyNorm),
          tint: rand()
        });
      }

      // 3. 3D Parabolic Curving Ballistic Firework Arcs + Exact Secondary Returning-Droplet Ripples!
      const arcCount = Math.round(lerp(12, 132, Math.pow(energyNorm, 0.95)));
      const arcs = [];
      const spreadMul = params.spread;
      const speedScale = lerp(0.46, 1.38, Math.pow(energyNorm, 0.92)) * (0.76 + 0.24 * spreadMul) * Math.pow(sizeMul, 0.65);
      const targetSecondaryDrops = Math.round(lerp(10, 26, energyNorm));
      const returnStride = Math.max(1, Math.floor(arcCount / targetSecondaryDrops));
      const durMul = clamp(params.splashDuration ?? 1.0, 0.40, 2.40);
      const durLifeMul = Math.pow(durMul, 0.58);
      const physScale = 1 / lerp(1.0, durMul, 0.26);
      let maxArcEndAge = 0;

      for (let i = 0; i < arcCount; i++) {
        let phi = randRange(0, Math.PI * 2);
        if (rand() < lobeBias) {
          const targetLobe = rand() < 0.55 ? lobeA : lobeB;
          phi = targetLobe + randRange(-1.05, 1.05);
        }
        const tier = rand();
        const isHighJet = tier < lerp(0.08, 0.40, Math.pow(energyNorm, 1.15));
        const isMidSpray = tier >= 0.34 && tier < 0.78;
        const elev = isHighJet ? randRange(0.76, 1.20) : (isMidSpray ? randRange(0.40, 0.88) : randRange(0.22, 0.52));

        const vBase = isHighJet
          ? (randRange(3.2, 6.0) * Math.pow(rand(), 0.50) + 1.9)
          : (isMidSpray
              ? (randRange(1.8, 4.6) * Math.pow(rand(), 0.58) + 1.05)
              : (randRange(1.1, 3.4) * Math.pow(rand(), 0.65) + 0.72));
        const v0 = vBase * speedScale;

        let vx = Math.cos(phi) * Math.cos(elev) * v0 * 0.88 * spreadMul;
        const vz = Math.sin(phi) * Math.cos(elev) * v0 * 0.78 * spreadMul;
        let vy = Math.sin(elev) * v0 * (0.98 + 0.14 * energyNorm);

        const drag = randRange(0.38, 0.96);
        const gravity = randRange(21.5, 29.0);

        const apexT = clamp(vy / (gravity + vy * drag * 0.55), 0.08, 0.32);
        const apexY = Math.max(0.05, (vy * vy) / (2.0 * gravity * (1.0 + drag * 0.14)));
        const apexP = project3D(g.x + vx * apexT, apexY, g.z + vz * apexT);
        if (apexP) {
          if (apexP.u < 0.05 || apexP.u > 0.95) {
            vx *= 0.56;
          }
          // Clamp extreme high-elevation jets cleanly below top navigation bar
          if (apexP.v < 0.185) {
            const vScale = clamp((iv - 0.185) / Math.max(0.04, iv - apexP.v), 0.42, 0.88);
            vy *= vScale;
          }
        }

        const delay = randRange(0, 0.026);
        const ox = randRange(-0.04, 0.04) * worldScale;
        const oz = randRange(-0.04, 0.04) * worldScale;

        const isGlint = rand() < lerp(0.30, 0.46, energyNorm);
        let arcLife = randRange(0.24, 0.54) * lerp(0.70, 1.18, energyNorm);
        const arcObj = {
          ox, oz,
          vx, vy, vz,
          drag, gravity,
          shutter: randRange(0.048, 0.082) * (isHighJet ? 1.08 : 0.92),
          width: (isGlint ? randRange(1.02, 1.66) : randRange(0.66, 1.14)) * lerp(0.80, 1.16, energyNorm),
          bright: (isGlint ? randRange(0.98, 1.66) : randRange(0.38, 0.84)) * lerp(0.80, 1.18, energyNorm),
          glintFreq: randRange(12, 26),
          glintPhase: randRange(0, Math.PI * 2),
          delay,
          life: arcLife,
          hasBeadTip: rand() < lerp(0.50, 0.80, energyNorm),
          tint: rand()
        };
        arcs.push(arcObj);

        // Schedule exact physics-computed secondary returning-droplet water-film ripples when arcs land back on wy = 0
        if (i % returnStride === 0 && pendingReturns.length < 160) {
          const tFall = solveLandingTime(vy, gravity, drag);
          const factor = (1 - Math.exp(-drag * tFall)) / drag;
          const xLand = g.x + ox + vx * factor;
          const zLand = g.z + oz + vz * factor;
          const pLand = project3D(xLand, 0, zLand);
          if (pLand && pLand.u > 0.04 && pLand.u < 0.96 && pLand.v > 0.17 && pLand.v < 0.60 && Math.hypot(pLand.u - iu, pLand.v - iv) > 0.024) {
            const minNeedLife = (delay + tFall + 0.02) / durLifeMul;
            if (arcObj.life < minNeedLife) arcObj.life = minNeedLife;
            if (delay + tFall > maxArcEndAge) maxArcEndAge = delay + tFall;
            pendingReturns.push({
              triggerAt: simTime + (delay + tFall) / physScale,
              u: pLand.u,
              v: pLand.v,
              strength: clamp(lerp(0.46, 0.84, energyNorm) * randRange(0.88, 1.08), 0.42, 0.88)
            });
          }
        }
      }

      splashes.push({
        wx: g.x, wz: g.z,
        u: iu, v: iv,
        age: 0,
        maxAge: Math.max(lerp(0.36, 0.68, energyNorm), maxArcEndAge / durLifeMul + 0.03),
        strength: sRaw,
        arcCount,
        crownRays,
        beads,
        arcs
      });
      if (splashes.length > 36) splashes.shift();
    }

    function spawnMicroSplash(u, v) {
      if (microSplashes.length > 90) return;
      const g = screenToGround(u, v);
      if (!g) return;
      const rays = 5 + Math.floor(rand() * 5);
      const items = [];
      for (let i = 0; i < rays; i++) {
        const az = randRange(0, Math.PI * 2);
        const el = randRange(0.35, 1.15);
        items.push({
          dx: Math.cos(az) * Math.cos(el),
          dy: Math.sin(el),
          dz: Math.sin(az) * Math.cos(el),
          len: randRange(0.045, 0.115),
          bright: randRange(0.36, 0.98),
          width: randRange(0.52, 0.98)
        });
      }
      microSplashes.push({ wx: g.x, wz: g.z, age: 0, life: randRange(0.08, 0.15), tint: rand(), items });
    }

    function evalArc3D(sp, a, t) {
      const k = a.drag;
      const e = Math.exp(-k * t);
      const factor = (1 - e) / k;
      const wx = sp.wx + a.ox + a.vx * factor;
      const wz = sp.wz + a.oz + a.vz * factor;
      const wy = Math.max(0.0, (a.vy + a.gravity / k) * factor - (a.gravity / k) * t);
      const p = project3D(wx, wy, wz);
      if (p) p.wy = wy;
      return p;
    }

    let quadCount = 0;
    function pushQuad(x0, y0, x1, y1, hw0, hw1, u0, u1, alpha, bright, tintMix, kind) {
      if (quadCount >= MAX_QUADS) return;
      const px0 = x0 * W, py0 = y0 * H;
      const px1 = x1 * W, py1 = y1 * H;
      const dx = px1 - px0, dy = py1 - py0;
      const len = Math.hypot(dx, dy);
      if (len < 0.10) return;
      // Screen-space pixel floor with coverage compensation prevents thin diagonal filaments from breaking into dots
      const minHw = kind < 0.5 ? 1.15 : 1.35;
      const avgHw = (hw0 + hw1) * 0.5;
      if (avgHw < minHw) {
        alpha *= clamp(avgHw / minHw, 0.26, 1.0);
      }
      hw0 = Math.max(hw0, minHw);
      hw1 = Math.max(hw1, minHw);
      const nx = -dy / len, ny = dx / len;

      const ax = ((px0 + nx * hw0) / W) * 2 - 1, ay = 1 - ((py0 + ny * hw0) / H) * 2;
      const bx = ((px0 - nx * hw0) / W) * 2 - 1, by = 1 - ((py0 - ny * hw0) / H) * 2;
      const cx = ((px1 + nx * hw1) / W) * 2 - 1, cy = 1 - ((py1 + ny * hw1) / H) * 2;
      const dx2 = ((px1 - nx * hw1) / W) * 2 - 1, dy2 = 1 - ((py1 - ny * hw1) / H) * 2;

      let o = quadCount * 4 * FLOATS_PER_VERT;
      vData[o++] = ax; vData[o++] = ay; vData[o++] = u0; vData[o++] = 1; vData[o++] = alpha; vData[o++] = bright; vData[o++] = tintMix; vData[o++] = kind;
      vData[o++] = bx; vData[o++] = by; vData[o++] = u0; vData[o++] = -1; vData[o++] = alpha; vData[o++] = bright; vData[o++] = tintMix; vData[o++] = kind;
      vData[o++] = cx; vData[o++] = cy; vData[o++] = u1; vData[o++] = 1; vData[o++] = alpha; vData[o++] = bright; vData[o++] = tintMix; vData[o++] = kind;
      vData[o++] = dx2; vData[o++] = dy2; vData[o++] = u1; vData[o++] = -1; vData[o++] = alpha; vData[o++] = bright; vData[o++] = tintMix; vData[o++] = kind;
      quadCount++;
    }

    function pushBead(x, y, radiusPx, alpha, bright, tintMix) {
      if (quadCount >= MAX_QUADS) return;
      const rx = (radiusPx / W) * 2;
      const ry = (radiusPx / H) * 2;
      const cx = x * 2 - 1;
      const cy = 1 - y * 2;
      let o = quadCount * 4 * FLOATS_PER_VERT;
      vData[o++] = cx - rx; vData[o++] = cy + ry; vData[o++] = 0; vData[o++] = 1; vData[o++] = alpha; vData[o++] = bright; vData[o++] = tintMix; vData[o++] = 3;
      vData[o++] = cx - rx; vData[o++] = cy - ry; vData[o++] = 0; vData[o++] = -1; vData[o++] = alpha; vData[o++] = bright; vData[o++] = tintMix; vData[o++] = 3;
      vData[o++] = cx + rx; vData[o++] = cy + ry; vData[o++] = 1; vData[o++] = 1; vData[o++] = alpha; vData[o++] = bright; vData[o++] = tintMix; vData[o++] = 3;
      vData[o++] = cx + rx; vData[o++] = cy - ry; vData[o++] = 1; vData[o++] = -1; vData[o++] = alpha; vData[o++] = bright; vData[o++] = tintMix; vData[o++] = 3;
      quadCount++;
    }

    function step(dt, { playing = true, energy = 0.14, rms = null, beat = 0, sectionLevel = null } = {}) {
      dt = clamp(dt, 0.001, 0.05);
      simTime += dt;

      const sensNorm = clamp((params.sensitivity - 0.35) / 1.65, 0, 1);
      const effRms = rms !== null ? rms : energy;
      curEnergy = playing ? energy : lerp(curEnergy, 0, clamp(dt * 4.5, 0, 1));

      // Slow section-energy envelope stratifies quiet verses vs full chorus drops
      if (playing) {
        longRmsPeak = Math.max(effRms, lerp(longRmsPeak, Math.max(0.24, effRms), clamp(dt * 0.05, 0, 1)));
        const inferredSec = clamp((effRms / Math.max(0.22, longRmsPeak) - 0.22) / 0.62, 0, 1);
        const tgtSec = sectionLevel !== null ? clamp(sectionLevel * 0.72 + inferredSec * 0.28, 0, 1) : inferredSec;
        sectionEnv = lerp(sectionEnv, tgtSec, clamp(dt * (tgtSec > sectionEnv ? 1.15 : 0.65), 0, 1));
      } else {
        sectionEnv = lerp(sectionEnv, 0.08, clamp(dt * 2.0, 0, 1));
      }
      const verseFactor = clamp(smoothstepJS(0.14, 0.76, sectionEnv), 0, 1);

      // Sharp beat onset envelope + crisp decay for unmistakable beat-synced breathing!
      if (playing && beat > 0.16) {
        const beatPunch = clamp(Math.tanh(beat * lerp(0.62, 1.32, sensNorm) * lerp(0.75, 1.18, verseFactor)), 0, 1.24);
        curBeatEnv = Math.max(curBeatEnv, beatPunch);
      }
      curBeatEnv *= Math.exp(-dt * lerp(3.8, 5.6, sensNorm));

      const colorRate = clamp(dt * 4.2, 0, 1);
      curPrimary = mixRGB(curPrimary, tgtPrimary, colorRate);
      curSecondary = mixRGB(curSecondary, tgtSecondary, colorRate);
      curWarm = mixRGB(curWarm, tgtWarm, colorRate);
      curAccentA = mixRGB(curAccentA, tgtAccentA, colorRate);
      curAccentB = mixRGB(curAccentB, tgtAccentB, colorRate);

      const dens = clamp(params.density, 0, 3.5);
      const splashDens = clamp(params.splashDensity ?? 1.0, 0, 2.5);
      const splashDur = clamp(params.splashDuration ?? 1.0, 0.40, 2.40);
      // Decouple ballistic physics speed from visual lingering so higher splashDuration never causes cobweb slow-mo
      const physScale = 1 / lerp(1.0, splashDur, 0.26);
      const durLifeMul = Math.pow(splashDur, 0.58);
      const rainEnabled = dens > 0.005;
      const heroEnabled = splashDens > 0.005;
      // Emphasize beatEnv pulse over flat RMS so between-beat gaps breathe and beat hits surge!
      const musicDrive = playing
        ? clamp(Math.pow(clamp(effRms, 0, 1), lerp(1.05, 1.55, sensNorm)) * lerp(0.48, 0.82, sensNorm) + curBeatEnv * lerp(0.44, 0.92, sensNorm), 0, 1.44)
        : 0;

      if (!rainEnabled) {
        fallAccum = 0;
        patterAccum = 0;
        microAccum = 0;
        bloomAccum = 0;
      } else {
        // Non-linear boost above 1.2x so high density settings (2.5x–3.5x) deliver a rich torrential rain curtain
        const dropDens = dens > 1.2 ? 1.2 * Math.pow(dens / 1.2, 1.15) : dens;
        const effectDens = Math.min(dens, 2.2);

        // 1. 3D Falling Rain Density: strong base default rain + vivid beatEnv/musicDrive pulse
        const dropRate = (playing ? lerp(28, 285, clamp(musicDrive, 0, 1.35) / 1.35) : 14) * dropDens;
        fallAccum += dropRate * dt;
        while (fallAccum >= 1) {
          fallAccum -= 1;
          spawnDrop3D(0);
        }

        // 1.5. Random Heavy Raindrops that bloom/spread softly on wet ground
        const bloomRate = (playing ? lerp(0.85, 3.4, clamp(musicDrive, 0, 1.35) / 1.35) : 0.45) * dropDens;
        bloomAccum += bloomRate * dt;
        while (bloomAccum >= 1) {
          bloomAccum -= 1;
          spawnHeavyBloomDrop();
        }

        // 2. Gentle Ambient Micro-Drizzle Patter Wobbles (quiet air + returning splash droplets add on top!)
        const patterRate = (playing ? lerp(10, 42, clamp(musicDrive, 0, 1)) : 4) * effectDens;
        patterAccum += patterRate * dt;
        while (patterAccum >= 1) {
          patterAccum -= 1;
          spawnMicroPatter();
        }

        // 3. Background Micro-Splashes
        const microRate = (playing ? lerp(3, 68, clamp(musicDrive, 0, 1.2) / 1.2) : 0) * effectDens;
        microAccum += microRate * dt;
        while (microAccum >= 1) {
          microAccum -= 1;
          spawnMicroSplash(randRange(0.07, 0.93), randRange(0.19, 0.56));
        }
      }

      // 4. Hero Rain-Fireworks — Verse/Chorus Stratified Beat Onsets with Soft Compression
      heroCooldown = Math.max(0, heroCooldown - dt);
      if (playing && heroEnabled) {
        const beatThresh = lerp(0.36, 0.15, sensNorm);
        const maxConcurrentSplashes = Math.max(2, Math.round(lerp(4, 18, verseFactor) * clamp(splashDens, 0.35, 1.85)));
        if (beat >= beatThresh && heroCooldown <= 0) {
          const rawBeatDrive = beat * lerp(0.62, 1.34, sensNorm) * lerp(0.70, 1.20, verseFactor);
          const scaledBeat = 0.24 + 1.24 * Math.tanh(rawBeatDrive * 0.88);
          const beatNorm = clamp((scaledBeat - 0.28) / 1.12, 0, 1);
          const roomLeft = Math.max(0, maxConcurrentSplashes - splashes.length);
          if (roomLeft > 0 || scaledBeat > 1.08) {
            beatTriggerCount++;
            let baseBurst;
            if (verseFactor < 0.35) {
              baseBurst = (scaledBeat > 0.82 && rand() < 0.38) ? 2 : 1;
            } else if (verseFactor < 0.68) {
              baseBurst = scaledBeat > 0.96 ? (rand() < 0.55 ? 3 : 2) : (scaledBeat > 0.58 ? 2 : 1);
            } else {
              baseBurst = scaledBeat > 1.04 ? (rand() < 0.65 ? 3 : 4) : (scaledBeat > 0.68 ? (rand() < 0.60 ? 2 : 3) : 2);
            }
            const scaledBurst = baseBurst * splashDens;
            const rawBurst = clamp(Math.floor(scaledBurst) + (rand() < (scaledBurst % 1) ? 1 : 0), 0, 6);
            const burstCount = Math.min(rawBurst, Math.max(1, roomLeft));

            const verseSize = lerp(0.32, 0.68, beatNorm);
            const chorusSize = lerp(0.84, 1.52, beatNorm);
            const baseSize = lerp(verseSize, chorusSize, verseFactor);

            for (let b = 0; b < burstCount; b++) {
              const sizeScale = clamp(
                baseSize * lerp(0.88, 1.12, rand()) * (0.80 + 0.20 * Math.min(Math.max(dens, splashDens), 1.8)),
                0.26, 1.56
              );
              if (b === 0 || (b === 1 && scaledBeat > 0.94 && verseFactor > 0.45)) {
                const hu = pickSafeHeroU();
                const hv = randRange(0.30, 0.53);
                const g = screenToGround(hu, hv);
                if (g) {
                  falling.push({
                    x: g.x - (-0.30) * 0.08, y: 0.65, z: g.z,
                    tx: g.x, tz: g.z, tu: hu, tv: hv,
                    vx: -0.30, vy: -8.8, vz: 0,
                    shutter: 0.068, width: 1.32, bright: 1.08, tint: rand(), triggerStrength: 0
                  });
                }
                spawnSplash(hu, hv, sizeScale);
              } else {
                spawnDrop3D(sizeScale * 0.90);
              }
            }
            const baseCd = lerp(0.30, 0.12, clamp(beatNorm * 0.65 + verseFactor * 0.35, 0, 1));
            heroCooldown = baseCd / clamp(Math.sqrt(Math.max(splashDens, 0.25)), 0.50, 1.60);
          }
        } else if (heroCooldown <= 0 && splashes.length < maxConcurrentSplashes) {
          // Non-beat gap: calm verses stay sparse and delicate while preserving beat contrast
          const isQuiet = effRms < 0.24 || verseFactor < 0.30;
          const ambientInterval = (isQuiet ? 2.85 : 1.65) / (Math.max(0.45, Math.min(dens, 2.2)) * clamp(splashDens, 0.15, 2.5));
          if (rand() < dt / ambientInterval) {
            const tinySize = isQuiet ? randRange(0.24, 0.35) : randRange(0.30, 0.46);
            spawnDrop3D(tinySize);
            heroCooldown = (isQuiet ? 0.85 : 0.62) / clamp(splashDens, 0.40, 2.1);
          }
        }
      }

      // 5. Trigger Secondary Returning-Droplet Water-Film Blooms as splashed water drops hit wy = 0!
      for (let i = pendingReturns.length - 1; i >= 0; i--) {
        if (simTime >= pendingReturns[i].triggerAt) {
          const ev = pendingReturns[i];
          spawnReturnBloom(ev.u, ev.v, ev.strength);
          secondaryRippleCount++;
          pendingReturns.splice(i, 1);
        }
      }

      // 6. Advance 3D falling raindrops
      for (let i = falling.length - 1; i >= 0; i--) {
        const d = falling[i];
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y <= 0) {
          if (d.isHeavyBloom) {
            spawnBloomSplash(d.tu, d.tv, d.bloomScale || 1.1);
          } else if (d.triggerStrength > 0) {
            spawnSplash(d.tu, d.tv, d.triggerStrength);
          } else if (d.tv >= 0.16 && d.tv <= 0.58) {
            if (rand() < 0.36) spawnMicroPatter(d.tu, d.tv, 0.72);
            else if (playing && rand() < lerp(0.06, 0.24, clamp(musicDrive, 0, 1))) spawnMicroSplash(d.tu, d.tv);
          }
          falling.splice(i, 1);
        }
      }

      for (let i = splashes.length - 1; i >= 0; i--) {
        splashes[i].age += dt * physScale;
        if (splashes[i].age >= splashes[i].maxAge * durLifeMul) splashes.splice(i, 1);
      }

      for (let i = microSplashes.length - 1; i >= 0; i--) {
        microSplashes[i].age += dt;
        if (microSplashes[i].age >= microSplashes[i].life) microSplashes.splice(i, 1);
      }

      for (let i = impacts.length - 1; i >= 0; i--) {
        impacts[i].age += dt * lerp(1.0, physScale, 0.60);
        if (impacts[i].age >= 0.96) impacts.splice(i, 1);
      }

      for (let i = microDrops.length - 1; i >= 0; i--) {
        microDrops[i].age += dt;
        if (microDrops[i].age >= 0.56) microDrops.splice(i, 1);
      }

      for (let i = bloomDrops.length - 1; i >= 0; i--) {
        bloomDrops[i].age += dt;
        if (bloomDrops[i].age >= bloomDrops[i].maxAge) bloomDrops.splice(i, 1);
      }

      for (let i = returnDrops.length - 1; i >= 0; i--) {
        returnDrops[i].age += dt;
        if (returnDrops[i].age >= 0.60) returnDrops.splice(i, 1);
      }
    }

    function render() {
      gl.viewport(0, 0, W, H);
      gl.disable(gl.DEPTH_TEST);

      // PASS 1: Wet Crushed-Gravel Ground + Cover-Color Hero Light + Organic Puddle Clusters + Secondary Ripples
      gl.disable(gl.BLEND);
      gl.useProgram(groundProg);
      gl.bindVertexArray(groundVao);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, plateTex);
      gl.uniform1i(gU.uPlate, 0);
      gl.uniform2f(gU.uRes, W, H);
      gl.uniform1f(gU.uTime, simTime);
      gl.uniform3fv(gU.uPrimary, curPrimary);
      gl.uniform3fv(gU.uSecondary, curSecondary);
      gl.uniform3fv(gU.uWarmAccent, curWarm);
      gl.uniform3fv(gU.uAccentA, curAccentA);
      gl.uniform3fv(gU.uAccentB, curAccentB);
      gl.uniform1f(gU.uColorFollow, params.colorFollow);
      gl.uniform1f(gU.uGroundDim, params.groundDim);
      gl.uniform1f(gU.uGlow, params.glow);
      gl.uniform1f(gU.uEnergy, curEnergy);
      gl.uniform1f(gU.uBeatEnv, curBeatEnv);

      const nImp = Math.min(28, impacts.length);
      gl.uniform1i(gU.uImpactCount, nImp);
      for (let i = 0; i < nImp; i++) {
        const imp = impacts[i];
        impactBuf[i * 4] = imp.x;
        impactBuf[i * 4 + 1] = imp.y;
        impactBuf[i * 4 + 2] = imp.age;
        impactBuf[i * 4 + 3] = imp.strength;
      }
      gl.uniform4fv(gU.uImpacts, impactBuf);

      const nMicro = Math.min(32, microDrops.length);
      gl.uniform1i(gU.uMicroCount, nMicro);
      for (let i = 0; i < nMicro; i++) {
        const md = microDrops[i];
        microBuf[i * 4] = md.x;
        microBuf[i * 4 + 1] = md.y;
        microBuf[i * 4 + 2] = md.age;
        microBuf[i * 4 + 3] = md.strength;
      }
      gl.uniform4fv(gU.uMicroDrops, microBuf);

      const nBloom = Math.min(16, bloomDrops.length);
      gl.uniform1i(gU.uBloomCount, nBloom);
      for (let i = 0; i < nBloom; i++) {
        const bd = bloomDrops[i];
        bloomBuf[i * 4] = bd.x;
        bloomBuf[i * 4 + 1] = bd.y;
        bloomBuf[i * 4 + 2] = bd.age;
        bloomBuf[i * 4 + 3] = bd.scale;
      }
      gl.uniform4fv(gU.uBloomDrops, bloomBuf);

      const nRet = Math.min(40, returnDrops.length);
      gl.uniform1i(gU.uReturnCount, nRet);
      for (let i = 0; i < nRet; i++) {
        const rd = returnDrops[i];
        returnBuf[i * 4] = rd.x;
        returnBuf[i * 4 + 1] = rd.y;
        returnBuf[i * 4 + 2] = rd.age;
        returnBuf[i * 4 + 3] = rd.strength;
      }
      gl.uniform4fv(gU.uReturnDrops, returnBuf);
      gl.uniform1f(gU.uBgScale, clamp(params.bgScale ?? 1.0, 1.0, 2.5));
      gl.uniform1f(gU.uBgOffsetY, clamp(params.bgOffsetY ?? 0.0, -0.5, 0.5));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // PASS 2: Unified 3D Perspective Rain Streaks, Curved Liquid Crowns & Parabolic Firework Arcs
      quadCount = 0;
      const rw = params.rainWidth;
      const splashOpacity = clamp(params.splashOpacity ?? 1.0, 0.0, 1.5);
      const drawSplashes = splashOpacity > 0.004;
      const splashW = clamp(params.splashWidth ?? 1.0, 0.35, 2.00);

      if (rw > 0.005) {
        const rwEff = rw <= 1.0 ? rw : 1.0 + (rw - 1.0) * 0.58;
        for (let i = 0; i < falling.length; i++) {
          const d = falling[i];
          const hy = Math.max(0, d.y);
          const ty = hy - d.vy * d.shutter;
          const tx = d.x - d.vx * d.shutter;
          const tz = d.z - d.vz * d.shutter;
          const pTail = project3D(tx, ty, tz);
          const pHead = project3D(d.x, hy, d.z);
          if (!pTail || !pHead) continue;
          const depthScale = clamp(pHead.persp * 3.4, 0.45, 1.55);
          const hw = Math.min(d.width * rwEff * depthScale * 0.72, 2.15);
          const distFade = clamp(depthScale * 0.95, 0.42, 1.0);
          pushQuad(pTail.u, pTail.v, pHead.u, pHead.v, hw * 0.46, hw, 0, 1, 0.48 * distFade, d.bright * 0.86, d.tint, 0);
        }
      }

      if (drawSplashes) {
        const splashDur = clamp(params.splashDuration ?? 1.0, 0.40, 2.40);
        const durLifeMul = Math.pow(splashDur, 0.58);
        const beadLifeMul = lerp(1.0, durLifeMul, 0.55);
        const trailMul = lerp(0.80, 1.28, clamp((splashDur - 0.40) / 2.0, 0, 1));

        for (let i = 0; i < microSplashes.length; i++) {
          const m = microSplashes[i];
          const pBase = project3D(m.wx, 0, m.wz);
          if (!pBase) continue;
          const depthScale = clamp(pBase.persp * 3.4, 0.55, 1.45);
          const p = m.age / m.life;
          const grow = Math.sin(clamp(p * 1.45, 0, 1) * Math.PI * 0.5);
          const fade = 1 - Math.pow(p, 1.45);
          for (let j = 0; j < m.items.length; j++) {
            const it = m.items[j];
            const r = it.len * grow;
            const pTip = project3D(m.wx + it.dx * r, Math.max(0, it.dy * r), m.wz + it.dz * r);
            if (!pTip) continue;
            pushQuad(pBase.u, pBase.v, pTip.u, pTip.v, it.width * 0.80 * splashW * depthScale, it.width * 0.25 * splashW * depthScale, 0, 1, fade * 0.84, it.bright, m.tint, 2);
          }
        }

        for (let i = 0; i < splashes.length; i++) {
          const sp = splashes[i];
          const pOrigin = project3D(sp.wx, 0, sp.wz);
          if (!pOrigin) continue;
          const baseDepth = clamp(pOrigin.persp * 3.5, 0.62, 1.45);

          for (let j = 0; j < sp.crownRays.length; j++) {
            const r = sp.crownRays[j];
            const rLife = r.life * beadLifeMul;
            if (sp.age > rLife) continue;
            const p = sp.age / rLife;
            const grow = 1 - Math.pow(1 - clamp(p * 1.85, 0, 1), 3);
            const fade = 1 - Math.pow(p, 1.32);
            const len = r.maxLen * grow;
            const pMid = project3D(sp.wx + r.dx * len * 0.52, Math.max(0, r.dy * len * 0.58), sp.wz + r.dz * len * 0.52);
            const pEnd = project3D(sp.wx + r.dx * len, Math.max(0, r.dy * len * (1 - r.droop * grow)), sp.wz + r.dz * len);
            if (!pMid || !pEnd) continue;
            const hwBase = r.width * 1.24 * splashW * baseDepth;
            const hwMid = r.width * 0.74 * splashW * baseDepth;
            const hwTip = r.width * 0.28 * splashW * baseDepth;
            pushQuad(pOrigin.u, pOrigin.v, pMid.u, pMid.v, hwBase, hwMid, 0, 0.5, fade * 0.94, r.bright, r.tint, 2);
            pushQuad(pMid.u, pMid.v, pEnd.u, pEnd.v, hwMid, hwTip, 0.5, 1.0, fade * 0.86, r.bright * 0.92, r.tint, 2);
          }

          for (let j = 0; j < sp.beads.length; j++) {
            const b = sp.beads[j];
            const bLife = b.life * beadLifeMul;
            if (sp.age > bLife) continue;
            const p = sp.age / bLife;
            const wx = sp.wx + b.ox + b.vx * sp.age;
            const wy = Math.max(0, b.vy * sp.age - 0.5 * b.gravity * sp.age * sp.age);
            const wz = sp.wz + b.oz + b.vz * sp.age;
            const pb = project3D(wx, wy, wz);
            if (!pb) continue;
            const dScale = clamp(pb.persp * 3.5, 0.55, 1.45);
            const beadGroundFade = smoothstepJS(0.0, 0.025, wy + 0.008);
            pushBead(pb.u, pb.v, b.size * (0.78 + 0.30 * splashW) * dScale, (1 - p) * 0.96 * beadGroundFade, b.bright, b.tint);
          }

          const SEG = 8;
          for (let j = 0; j < sp.arcs.length; j++) {
            const a = sp.arcs[j];
            const tNow = sp.age - a.delay;
            const effLife = a.life * durLifeMul;
            if (tNow <= 0.002 || tNow >= effLife) continue;
            const p = tNow / effLife;
            const tStart = Math.max(0, tNow - a.shutter * trailMul);
            if (tNow - tStart < 0.004) continue;

            const headP = evalArc3D(sp, a, tNow);
            if (!headP) continue;
            const groundFade = smoothstepJS(0.0, 0.024, headP.wy + 0.004);
            if (groundFade < 0.02) continue;

            const glint = 0.68 + 0.68 * Math.pow(0.5 + 0.5 * Math.sin(tNow * a.glintFreq + a.glintPhase), 2.0);
            const fade = smoothstepJS(0, 0.06, p) * (1 - Math.pow(p, 1.55)) * groundFade;
            const alpha = fade * 1.04;
            const bright = a.bright * glint * 1.14;

            let prev = evalArc3D(sp, a, tStart);
            if (!prev) continue;
            for (let sIdx = 1; sIdx <= SEG; sIdx++) {
              const frac = sIdx / SEG;
              const prevFrac = (sIdx - 1) / SEG;
              const curr = (sIdx === SEG) ? headP : evalArc3D(sp, a, lerp(tStart, tNow, frac));
              if (!curr) break;
              const hwMax = a.width * 1.24 * splashW * clamp(curr.persp * 3.5, 0.55, 1.45);
              const hw0 = hwMax * lerp(0.32, 1.0, prevFrac);
              const hw1 = hwMax * lerp(0.32, 1.0, frac);
              pushQuad(prev.u, prev.v, curr.u, curr.v, hw0, hw1, prevFrac, frac, alpha, bright, a.tint, 1);
              prev = curr;
            }

            if (a.hasBeadTip && p > 0.22 && p < 0.96) {
              const tip = evalArc3D(sp, a, tNow + 0.010);
              if (tip && tip.wy > 0.004) {
                const dScale = clamp(tip.persp * 3.5, 0.55, 1.45);
                pushBead(tip.u, tip.v, (1.18 + a.width * 0.66) * splashW * dScale, alpha * 0.88, bright * 1.15, a.tint);
              }
            }
          }
        }
      }

      if (quadCount > 0) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(ribbonProg);
        gl.bindVertexArray(ribbonVao);
        gl.uniform3fv(rU.uPrimary, curPrimary);
        gl.uniform3fv(rU.uSecondary, curSecondary);
        gl.uniform3fv(rU.uWarmAccent, curWarm);
        gl.uniform3fv(rU.uAccentA, curAccentA);
        gl.uniform3fv(rU.uAccentB, curAccentB);
        gl.uniform1f(rU.uColorFollow, params.colorFollow);
        gl.uniform1f(rU.uGlow, params.glow);
        gl.uniform1f(rU.uSplashAlpha, splashOpacity);

        gl.bindBuffer(gl.ARRAY_BUFFER, ribbonVbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, vData.subarray(0, quadCount * 4 * FLOATS_PER_VERT));
        gl.drawElements(gl.TRIANGLES, quadCount * 6, gl.UNSIGNED_INT, 0);
        gl.bindVertexArray(null);
      }
    }

    function smoothstepJS(e0, e1, x) {
      const t = clamp((x - e0) / (e1 - e0), 0, 1);
      return t * t * (3 - 2 * t);
    }

    function seedScene(mode = 'drizzle') {
      falling.length = 0; splashes.length = 0; microSplashes.length = 0; impacts.length = 0; microDrops.length = 0; bloomDrops.length = 0; returnDrops.length = 0; pendingReturns.length = 0;
      curBeatEnv = 0;
      sectionEnv = mode === 'burst' ? 0.88 : 0.14;
      if (mode === 'burst') {
        curBeatEnv = 0.95;
        for (let i = 0; i < 88; i++) spawnDrop3D(0);
        for (let i = 0; i < 18; i++) spawnMicroPatter(randRange(0.08, 0.92), randRange(0.20, 0.56));
        for (let i = 0; i < 20; i++) spawnMicroSplash(randRange(0.08, 0.92), randRange(0.20, 0.56));
        spawnBloomSplash(0.30, 0.50, 1.30);
        spawnBloomSplash(0.72, 0.42, 1.12);
        spawnSplash(0.36, 0.44, 1.38);
        for (let k = 0; k < 10; k++) step(0.016, { playing: true, energy: 0.92, rms: 0.86, beat: 0 });
        spawnSplash(0.66, 0.37, 1.24);
        for (let k = 0; k < 5; k++) step(0.016, { playing: true, energy: 0.92, rms: 0.86, beat: 0 });
        spawnSplash(0.51, 0.50, 1.12);
        for (let k = 0; k < 2; k++) step(0.016, { playing: true, energy: 0.94, rms: 0.88, beat: 0 });
      } else {
        for (let i = 0; i < 14; i++) spawnDrop3D(0);
        for (let i = 0; i < 16; i++) spawnMicroPatter(randRange(0.08, 0.92), randRange(0.20, 0.56));
        for (let i = 0; i < 4; i++) spawnMicroSplash(randRange(0.08, 0.92), randRange(0.20, 0.55));
        spawnBloomSplash(0.58, 0.48, 1.18);
        spawnSplash(0.46, 0.45, 0.34);
        for (let k = 0; k < 7; k++) step(0.016, { playing: true, energy: 0.12, rms: 0.10, beat: 0 });
      }
      render();
    }

    function getStats() {
      let sumScale = 0, maxScale = 0, sumArcs = 0;
      for (let i = 0; i < splashes.length; i++) {
        const s = splashes[i];
        sumScale += s.strength;
        if (s.strength > maxScale) maxScale = s.strength;
        sumArcs += s.arcCount;
      }
      let maxImpactAge = 0;
      for (let i = 0; i < impacts.length; i++) {
        if (impacts[i].age > maxImpactAge) maxImpactAge = impacts[i].age;
      }
      let sumRetStr = 0;
      for (let i = 0; i < pendingReturns.length; i++) sumRetStr += pendingReturns[i].strength;
      const n = splashes.length;
      return {
        falling: falling.length,
        splashes: n,
        avgSplashScale: n ? +(sumScale / n).toFixed(3) : 0,
        maxSplashScale: +maxScale.toFixed(3),
        avgArcCount: n ? Math.round(sumArcs / n) : 0,
        impacts: impacts.length,
        maxImpactAge: +maxImpactAge.toFixed(3),
        micro: microSplashes.length,
        microDrops: microDrops.length,
        bloomDrops: bloomDrops.length,
        bloomDropCount,
        returnDrops: returnDrops.length,
        pendingReturns: pendingReturns.length,
        avgReturnStrength: pendingReturns.length ? +(sumRetStr / pendingReturns.length).toFixed(3) : 0,
        secondaryRippleCount,
        beatTriggerCount,
        quads: quadCount,
        energy: +curEnergy.toFixed(3),
        beatEnv: +curBeatEnv.toFixed(3),
        sensitivity: +params.sensitivity.toFixed(2),
        density: +params.density.toFixed(2),
        rainWidth: +params.rainWidth.toFixed(2),
        splashDensity: +(params.splashDensity ?? 1.0).toFixed(2),
        splashDuration: +(params.splashDuration ?? 1.0).toFixed(2),
        splashWidth: +(params.splashWidth ?? 1.0).toFixed(2),
        splashOpacity: Math.round((params.splashOpacity ?? 1.0) * 100),
        splashSize: +(params.splashSize ?? 1.0).toFixed(2),
        groundDim: Math.round((params.groundDim ?? 0.22) * 100),
        bgScale: +(params.bgScale ?? 1.0).toFixed(2),
        bgOffsetY: Math.round((params.bgOffsetY ?? 0.0) * 100),
        fallingDrawn: params.rainWidth > 0.005 ? falling.length : 0,
        primary: rgb01ToHex(curPrimary),
        secondary: rgb01ToHex(curSecondary),
        warm: rgb01ToHex(curWarm),
        accentA: rgb01ToHex(curAccentA),
        accentB: rgb01ToHex(curAccentB)
      };
    }

    return {
      params,
      loadPlate,
      setPalette,
      step,
      render,
      spawnSplash,
      spawnMicroPatter,
      seedScene,
      project3D,
      screenToGround,
      isPlateLoaded: () => plateLoaded,
      getStats
    };
  }

  root.RainFireworks = {
    createRainEngine,
    createAudioAnalyzer,
    extractCoverPalette,
    rgbToOklch,
    paletteRGB
  };
})(globalThis);
