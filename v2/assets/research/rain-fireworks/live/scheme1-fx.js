'use strict';
(function (root) {
  // =========================================================================
  // 1:1 Port of phenakistoscope-vinyl.html Scheme-1 Visual Engine:
  // - DottedSongtiCircle 3-stage glyph crystallization + 3-color gradient
  // - uiThemeTint (getUiChromeGradientRGB + resolveFloatingTransportIconColors)
  // - bottomWaveEnabled (13-row organic LED dot-matrix mountain + 16-slot glowLUT + crest sparks)
  // - playheadEmitEnabled (progress bar dot aura + cubic Bezier fountain arcs converging to glyph strokes)
  // =========================================================================
  const DESIGN_W = 402;
  const PLAYER_H = 874;
  const DPR = 3;
  const W = DESIGN_W;
  const H = PLAYER_H;

  const FONT_FAMILY = '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif';
  const LYRIC_FONT_PRESETS = {
    dottedCircle: {
      label: '点点圆点',
      family: '"DottedSongtiCircle", "PingFang SC", "Noto Sans SC", sans-serif',
      cssFamily: 'DottedSongtiCircle',
      url: 'assets/fonts/DottedSongtiCircleRegular.otf',
      weight: '400',
      sizeMul: 1.12,
      minPx: 16,
      maxPx: 25,
      isDotted: true
    },
    pingfang: {
      label: '苹方',
      family: FONT_FAMILY,
      cssFamily: null,
      url: null,
      weight: '300',
      sizeMul: 1.0,
      minPx: 15,
      maxPx: 22,
      isDotted: false
    }
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function hash2(ix, iy) {
    const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function noise2D(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  function fbm2D(x, y) {
    return (
      0.62 * noise2D(x, y) +
      0.28 * noise2D(x * 2.07 + 13.4, y * 2.03 + 7.1) +
      0.10 * noise2D(x * 4.13, y * 4.09)
    );
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createScheme1Engine() {
    let currentRGB = [[149, 187, 70], [49, 184, 141], [242, 144, 160]];
    let fontLoaded = false;
    let lyricFontSerial = 0;
    let dotScale = 1.0;
    let waveHeightScale = 1.0;

    // 16-slot pre-rendered colored radial glow LUT (exact port)
    const GLOW_LUT_SIZE = 16;
    const glowLUT = new Array(GLOW_LUT_SIZE);

    function samplePaletteRGB(t, lift = 0) {
      const k = clamp(t, 0, 1);
      const c0 = currentRGB[0] || [255, 255, 255];
      const c1 = currentRGB[1] || c0;
      const c2 = currentRGB[2] || c1;
      const cA = k <= 0.5 ? c0 : c1;
      const cB = k <= 0.5 ? c1 : c2;
      const u = k <= 0.5 ? k * 2 : (k - 0.5) * 2;
      let r = cA[0] + (cB[0] - cA[0]) * u;
      let g = cA[1] + (cB[1] - cA[1]) * u;
      let b = cA[2] + (cB[2] - cA[2]) * u;
      if (lift > 0) {
        const l = lift > 1 ? 1 : lift;
        r += (255 - r) * l;
        g += (255 - g) * l;
        b += (255 - b) * l;
      }
      return [r, g, b];
    }

    function rgbaFromPalette(t, alpha = 1, lift = 0) {
      const [r, g, b] = samplePaletteRGB(t, lift);
      const a = alpha <= 0 ? 0 : alpha >= 1 ? 1 : +alpha.toFixed(3);
      return `rgba(${r | 0},${g | 0},${b | 0},${a})`;
    }

    function createColorGlowSprite(size, r, g, b) {
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const gctx = off.getContext('2d');
      const half = size * 0.5;
      const hr = (r + (255 - r) * 0.28) | 0;
      const hg = (g + (255 - g) * 0.28) | 0;
      const hb = (b + (255 - b) * 0.28) | 0;
      const ir = r | 0, ig = g | 0, ib = b | 0;
      const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0.0, `rgba(${hr},${hg},${hb},0.95)`);
      grad.addColorStop(0.28, `rgba(${ir},${ig},${ib},0.50)`);
      grad.addColorStop(0.60, `rgba(${ir},${ig},${ib},0.13)`);
      grad.addColorStop(1.0, `rgba(${ir},${ig},${ib},0)`);
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, size, size);
      return off;
    }

    function rebuildGlowLUT() {
      for (let i = 0; i < GLOW_LUT_SIZE; i++) {
        const t = i / (GLOW_LUT_SIZE - 1);
        const [r, g, b] = samplePaletteRGB(t, 0);
        glowLUT[i] = createColorGlowSprite(48, r, g, b);
      }
    }
    rebuildGlowLUT();

    function getGlowSprite(t) {
      const idx = clamp(Math.round(clamp(t, 0, 1) * (GLOW_LUT_SIZE - 1)), 0, GLOW_LUT_SIZE - 1);
      return glowLUT[idx];
    }

    // 1:1 exact port of getUiChromeGradientRGB (lines 7865-7926)
    function getUiChromeGradientRGB(t, hotBoost = 0.34, minLuma = 178) {
      const k = t <= 0 ? 0 : t >= 1 ? 1 : t;
      const c0 = currentRGB[0] || [255, 255, 255];
      const c1 = currentRGB[1] || c0;
      const c2 = currentRGB[2] || c1;
      const rgbHue = (rgb) => {
        const r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        const d = mx - mn;
        if (d < 0.08) return null;
        let h = 0;
        if (mx === r) h = ((g - b) / d) % 6;
        else if (mx === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        return ((h * 60) + 360) % 360;
      };
      const hueDist = (a, b) => {
        if (a === null || b === null) return 0;
        const diff = Math.abs(a - b) % 360;
        return diff > 180 ? 360 - diff : diff;
      };
      const h0 = rgbHue(c0), h1 = rgbHue(c1), h2 = rgbHue(c2);
      const maxHueSpan = Math.max(hueDist(h0, h1), hueDist(h1, h2), hueDist(h0, h2));
      const pull = clamp((maxHueSpan - 65) / 85, 0, 0.62);
      const s0 = pull > 0 ? [
        c0[0] + (c1[0] - c0[0]) * pull,
        c0[1] + (c1[1] - c0[1]) * pull,
        c0[2] + (c1[2] - c0[2]) * pull
      ] : c0;
      const s2 = pull > 0 ? [
        c2[0] + (c1[0] - c2[0]) * pull,
        c2[1] + (c1[1] - c2[1]) * pull,
        c2[2] + (c1[2] - c2[2]) * pull
      ] : c2;
      const cA = k <= 0.5 ? s0 : c1;
      const cB = k <= 0.5 ? c1 : s2;
      const u = k <= 0.5 ? k * 2 : (k - 0.5) * 2;
      let r = cA[0] + (cB[0] - cA[0]) * u;
      let g = cA[1] + (cB[1] - cA[1]) * u;
      let b = cA[2] + (cB[2] - cA[2]) * u;
      if (hotBoost > 0) {
        const wb = hotBoost > 1 ? 1 : hotBoost;
        r += (255 - r) * wb;
        g += (255 - g) * wb;
        b += (255 - b) * wb;
      }
      if (minLuma > 0) {
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        if (luma < minLuma) {
          const lift = clamp((minLuma - luma) / Math.max(1, 255 - luma), 0, 0.78);
          r += (255 - r) * lift;
          g += (255 - g) * lift;
          b += (255 - b) * lift;
        }
      }
      return [Math.round(r), Math.round(g), Math.round(b)];
    }

    function getUiChromeGradientRgba(t, alpha, hotBoost = 0.34, minLuma = 178) {
      const [r, g, b] = getUiChromeGradientRGB(t, hotBoost, minLuma);
      const a = alpha <= 0 ? 0 : alpha >= 1 ? 1 : +alpha.toFixed(3);
      return `rgba(${r},${g},${b},${a})`;
    }

    // 1:1 exact port of resolveFloatingTransportIconColors (lines 5833-5862)
    function resolveFloatingTransportIconColors(tinted, bgAlpha = 0, iconAlpha = 1, tPos = 0.5) {
      const bgA = clamp(Number.isFinite(bgAlpha) ? bgAlpha : 0, 0, 1);
      const icA = clamp(Number.isFinite(iconAlpha) ? iconAlpha : 1, 0, 1);
      if (tinted && currentRGB && currentRGB.length === 3) {
        const minLuma = 216;
        const [r, g, b] = getUiChromeGradientRGB(tPos, 0.30 + 0.06 * bgA, minLuma);
        const [gr, gg, gb] = getUiChromeGradientRGB(tPos, 0.14, 140);
        const alpha = (0.90 + 0.06 * bgA) * icA;
        return {
          color: `rgba(${r},${g},${b},${+clamp(alpha, 0, 1).toFixed(3)})`,
          glow: `rgba(${gr},${gg},${gb},${+clamp(0.18 * icA, 0, 1).toFixed(3)})`
        };
      }
      const nr = Math.round(240 + (255 - 240) * bgA);
      const ng = Math.round(245 + (255 - 245) * bgA);
      const na = (0.84 + (0.95 - 0.84) * bgA) * icA;
      return {
        color: `rgba(${nr}, ${ng}, 255, ${na.toFixed(4)})`,
        glow: `rgba(0, 0, 0, ${+clamp(0.28 * icA, 0, 1).toFixed(3)})`
      };
    }

    function setPaletteRGB(rgbList) {
      if (!rgbList || rgbList.length !== 3) return;
      currentRGB = rgbList.map(c => [clamp(c[0], 0, 255), clamp(c[1], 0, 255), clamp(c[2], 0, 255)]);
      rebuildGlowLUT();
    }

    // 1:1 exact port of computeWaveGrid (lines 10085-10108)
    let waveConfig = null;
    function computeWaveGrid(scale = dotScale) {
      const layoutScale = Math.max(0.40, scale);
      const s = W / DESIGN_W; // 1.0 in logical 402x874 space
      const wavePadX = Math.round(26 * s);
      const waveSpanW = Math.max(120, W - wavePadX * 2); // 350pt
      const baseCols = Math.round(clamp(waveSpanW / (7.6 * s), 34, 54)); // 46
      const baseRows = 13;
      const gridFactor = layoutScale <= 1.0 ? 1.0 : 1 + (layoutScale - 1) * 0.62;
      const cols = Math.round(clamp(baseCols / gridFactor, 20, 56));
      const rows = Math.round(clamp(baseRows / gridFactor, 7, 15));
      const cellX = waveSpanW / Math.max(1, cols - 1);
      const waveHeightBudget = Math.round(104 * s);
      const cellY = clamp(waveHeightBudget / rows, 4.8, 18.0);
      const maxBottomDotR = Math.min(cellX * 0.34 * Math.min(layoutScale, 1.35), Math.min(cellX, cellY) * 0.44);
      const bottomY = 665.0 * s - maxBottomDotR;
      waveConfig = { cols, rows, cellX, cellY, padX: wavePadX, bottomY };
    }
    computeWaveGrid(1.0);

    function setDotScale(v) {
      const next = clamp(Number.isFinite(+v) ? +v : 1.0, 0.0, 2.20);
      if (Math.abs(next - dotScale) < 0.001) return dotScale;
      dotScale = next;
      computeWaveGrid(dotScale);
      return dotScale;
    }

    function getDotScale() {
      return dotScale;
    }

    function setWaveHeightScale(v) {
      const next = clamp(Number.isFinite(+v) ? +v : 1.0, 0.0, 2.00);
      waveHeightScale = next;
      return waveHeightScale;
    }

    function getWaveHeightScale() {
      return waveHeightScale;
    }

    // 1:1 exact port of getColumnHeight (lines 9791-9830)
    function getColumnHeight(colIdx, t, waveState) {
      const nx = colIdx / (waveConfig.cols - 1);
      const dx = (nx - waveState.centerX) / 0.245;
      const mainBell = Math.exp(-dx * dx);

      const dx2 = (nx - (waveState.centerX + 0.14)) / 0.16;
      const dx3 = (nx - (waveState.centerX - 0.15)) / 0.16;
      const shoulders = 0.42 * Math.exp(-dx2 * dx2) + 0.38 * Math.exp(-dx3 * dx3);
      const envelope = clamp(mainBell * 0.88 + shoulders * 0.46, 0, 1.10);

      const harmonic =
        0.50 +
        0.26 * Math.sin(nx * 14.5 - t * 3.4 + noise2D(nx * 3.2, t * 0.9) * 2.2) +
        0.24 * Math.sin(nx * 23.0 + t * 2.5);
      const turb = fbm2D(nx * 5.2 + t * 0.48, t * 1.35);

      let bandEnergy = 0.4;
      if (waveState.bands && waveState.bands.length) {
        const bf = nx * (waveState.bands.length - 1);
        const b0 = Math.floor(bf);
        const b1 = Math.min(waveState.bands.length - 1, b0 + 1);
        const frac = bf - b0;
        bandEnergy = waveState.bands[b0] * (1 - frac) + waveState.bands[b1] * frac;
      }

      const organicMix = harmonic * 0.46 + turb * 0.54;
      const rhythmMod = waveState.isRealAudioDriven
        ? 0.14 + 0.22 * organicMix + 0.68 * bandEnergy + 0.42 * waveState.beatStrength * mainBell
        : 0.30 + 0.52 * organicMix + 0.28 * bandEnergy + 0.16 * waveState.beatStrength * mainBell;

      if (waveHeightScale <= 0.005) return 0;

      const safeCeilingRows = Math.max(waveConfig.rows - 0.3, Math.floor((waveConfig.bottomY - 572) / waveConfig.cellY));
      const maxRowsCap = Math.min(safeCeilingRows, (waveConfig.rows - 0.3) * Math.max(1.0, Math.min(1.45, waveHeightScale)));
      const peakRows = envelope * waveState.energy * (waveConfig.rows - 1.1) * rhythmMod * waveHeightScale;

      const baseEnv = Math.exp(-Math.pow((nx - 0.5) / 0.46, 2));
      const baseRows = baseEnv * (0.58 + 0.62 * waveState.energy) * Math.min(1.35, waveHeightScale);

      return clamp(Math.max(peakRows, baseRows), 0, maxRowsCap);
    }

    // =========================================================================
    // DottedSongtiCircle Offline Font Loading + 3-Stage Glyph Cache & Stroke Sampler
    // =========================================================================
    const glyphCache = new Map();
    const textLayerCanvas = document.createElement('canvas');
    textLayerCanvas.width = Math.round(W * DPR);
    textLayerCanvas.height = Math.round(H * DPR);
    const textLayerCtx = textLayerCanvas.getContext('2d');

    let onFontReadyCb = null;
    function loadDottedFont(url, onReady) {
      onFontReadyCb = onReady;
      if (!url || typeof FontFace === 'undefined') return;
      try {
        const face = new FontFace('DottedSongtiCircle', `url("${url}")`, {
          weight: '400',
          style: 'normal'
        });
        face.load().then((loaded) => {
          document.fonts.add(loaded);
          fontLoaded = true;
          lyricFontSerial++;
          glyphCache.clear();
          if (lastLyricsInput) {
            buildLyricsTimeline(lastLyricsInput.lyrics, lastLyricsInput.songDur);
          }
          if (onFontReadyCb) onFontReadyCb();
        }).catch(() => {});
      } catch {}
    }

    function getActiveLyricFontSpec() {
      return LYRIC_FONT_PRESETS.dottedCircle;
    }

    function formatLyricCanvasFont(fontSize) {
      const spec = getActiveLyricFontSpec();
      return `${spec.weight} ${fontSize}px ${spec.family}`;
    }

    // 1:1 exact port of getGlyphData (lines 9950-10079)
    function getGlyphData(ch, fontSize) {
      const fontSpec = getActiveLyricFontSpec();
      const fontCSS = formatLyricCanvasFont(fontSize);
      const key = `${ch}_${fontSize}_${DPR}_${lyricFontSerial}`;
      if (glyphCache.has(key)) return glyphCache.get(key);

      const spriteSize = Math.ceil(fontSize * 2.1);
      const half = spriteSize / 2;

      function makeSprite(blurPx, fillStyle, doublePass) {
        const c = document.createElement('canvas');
        c.width = Math.ceil(spriteSize * DPR);
        c.height = Math.ceil(spriteSize * DPR);
        const g = c.getContext('2d');
        g.scale(DPR, DPR);
        if (blurPx > 0) g.filter = `blur(${blurPx}px)`;
        g.font = fontCSS;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = fillStyle;
        g.fillText(ch, half, half);
        if (doublePass) {
          g.globalAlpha = 0.28;
          g.fillText(ch, half, half);
        }
        return c;
      }

      const sharp = makeSprite(0, '#f2f2f2', false);
      const softBlur = makeSprite(Math.max(fontSpec.isDotted ? 1.25 : 1.5, fontSize * (fontSpec.isDotted ? 0.056 : 0.068)), '#f8f8f8', false);
      const heavyBlur = makeSprite(Math.max(fontSpec.isDotted ? 2.8 : 3.4, fontSize * 0.135), '#ffffff', true);

      const sampleCanvas = document.createElement('canvas');
      const sampleScale = 2;
      const sampleDim = Math.ceil(fontSize * 1.5);
      sampleCanvas.width = sampleDim * sampleScale;
      sampleCanvas.height = sampleDim * sampleScale;
      const sg = sampleCanvas.getContext('2d', { willReadFrequently: true });
      sg.scale(sampleScale, sampleScale);
      sg.font = fontCSS;
      sg.textAlign = 'center';
      sg.textBaseline = 'middle';
      sg.fillStyle = '#ffffff';
      sg.fillText(ch, sampleDim / 2, sampleDim / 2);

      const imgData = sg.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height).data;
      const isPunct = /[，。！？、；：,.!?;:'"’”\-—…]/.test(ch);
      const step = Math.max(1.2, Math.round(fontSize * (isPunct ? 0.11 : 0.135) * sampleScale) / sampleScale);

      function sampleAtStep(st) {
        const pts = [];
        const pxStep = Math.max(1, Math.round(st * sampleScale));
        for (let py = 0; py < sampleCanvas.height; py += pxStep) {
          for (let px = 0; px < sampleCanvas.width; px += pxStep) {
            const a = imgData[(py * sampleCanvas.width + px) * 4 + 3];
            if (a > 72) {
              pts.push({
                dx: px / sampleScale - sampleDim / 2,
                dy: py / sampleScale - sampleDim / 2
              });
            }
          }
        }
        return pts;
      }

      let points = sampleAtStep(step);
      if (!isPunct && points.length < 15 && step > 1.4) {
        points = sampleAtStep(step * 0.65);
      }
      if (!isPunct && points.length < 12 && step > 1.1) {
        points = sampleAtStep(step * 0.45);
      }
      const maxPts = isPunct ? 9 : 28;
      if (points.length > maxPts) {
        const rng = mulberry32(ch.charCodeAt(0) * 9973 + 17);
        for (let i = points.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          const tmp = points[i];
          points[i] = points[j];
          points[j] = tmp;
        }
        const minDistSq = Math.pow(fontSize * 0.115, 2);
        const selected = [];
        for (let i = 0; i < points.length && selected.length < maxPts; i++) {
          const cand = points[i];
          let tooClose = false;
          for (let k = 0; k < selected.length; k++) {
            const ddx = cand.dx - selected[k].dx;
            const ddy = cand.dy - selected[k].dy;
            if (ddx * ddx + ddy * ddy < minDistSq) {
              tooClose = true;
              break;
            }
          }
          if (!tooClose) selected.push(cand);
        }
        points = selected.length >= 14 ? selected : points.slice(0, maxPts);
      }

      const data = { sharp, softBlur, heavyBlur, spriteSize, points, isPunct };
      glyphCache.set(key, data);
      return data;
    }

    // =========================================================================
    // Timeline Builder: Chars + Converging Cubic Bezier Particles per Track Lyrics
    // =========================================================================
    let segments = [];
    let chars = [];
    let particles = [];
    let ambientSparks = [];
    const MAX_SPARKS = 48;
    let sparkSerial = 1;
    let lastLyricsInput = null;

    const measureCanvas = document.createElement('canvas');
    const measureCtx = measureCanvas.getContext('2d');

    function buildLyricsTimeline(lyrics, songDur = 180) {
      lastLyricsInput = { lyrics, songDur };
      segments = [];
      chars = [];
      particles = [];
      if (!lyrics || !lyrics.length) return;

      const fontSpec = getActiveLyricFontSpec();
      const baseFontSize = Math.round(clamp(W * 0.0365 * fontSpec.sizeMul, fontSpec.minPx, fontSpec.maxPx));
      const maxLineW = W - 52; // 350pt safe width
      const lineY = 552; // exact Scheme-1 lyric baseline above 13-row wave

      const defaultWs = { centerX: 0.5, energy: 0.62, beatStrength: 0.25, bands: null, isRealAudioDriven: false };

      for (let segIndex = 0; segIndex < lyrics.length; segIndex++) {
        const [startT, rawText] = lyrics[segIndex];
        const segText = String(rawText || '').trim();
        if (!segText) continue;

        const nextStartT = segIndex + 1 < lyrics.length ? lyrics[segIndex + 1][0] : Math.max(startT + 4.0, songDur);
        const segWindow = Math.max(1.2, nextStartT - startT);

        // Fit fontSize cleanly within maxLineW while preserving DottedSongtiCircle proportion
        let fontSize = baseFontSize;
        const glyphs = Array.from(segText);
        const tracking = fontSpec.isDotted ? 1.6 : 1.0;
        let widths = [];
        let lineW = 0;

        for (let attempt = 0; attempt < 5; attempt++) {
          measureCtx.font = formatLyricCanvasFont(fontSize);
          widths = glyphs.map((ch) => Math.max(fontSize * (/\s/.test(ch) ? 0.34 : 0.42), measureCtx.measureText(ch).width));
          lineW = widths.reduce((a, b) => a + b, 0) + Math.max(0, glyphs.length - 1) * tracking;
          if (lineW <= maxLineW || fontSize <= 14) break;
          fontSize = Math.max(14, Math.floor(fontSize * (maxLineW / lineW) * 0.96));
        }

        const spanLeft = Math.max(26, (W - lineW) * 0.5);
        const spanRight = Math.max(spanLeft + 40, spanLeft + lineW);

        // Adapt char step so the entire line crystallizes comfortably inside its LRC duration
        const visibleCount = glyphs.filter(c => !/\s/.test(c)).length || 1;
        const charStepVal = clamp((segWindow * 0.42) / visibleCount, 0.045, 0.13);
        const lead = 0.42;
        let localCursorT = Math.max(0.02, startT - lead);
        let x = spanLeft;
        const segChars = [];

        for (let i = 0; i < glyphs.length; i++) {
          const ch = glyphs[i];
          const w = widths[i];
          const cx = x + w * 0.5;
          x += w + tracking;
          if (!/\s/.test(ch)) {
            const gData = getGlyphData(ch, fontSize);
            const tStart = localCursorT;
            segChars.push({
              ch,
              cx,
              cy: lineY,
              normX: clamp((cx - waveConfig.padX) / Math.max(1, W - waveConfig.padX * 2), 0.04, 0.96),
              charIdx: i,
              segIndex,
              tStart,
              crystallizeStart: tStart + 0.42,
              crystallizeDur: 0.46,
              segFadeStartT: 0,
              segFadeEndT: 0,
              isPunct: gData.isPunct,
              glyph: gData
            });
            localCursorT += gData.isPunct ? charStepVal * 1.35 : charStepVal;
          } else {
            localCursorT += charStepVal * 0.65;
          }
        }

        const lastCh = segChars[segChars.length - 1];
        const segEndT = lastCh ? lastCh.crystallizeStart + lastCh.crystallizeDur : startT + 0.6;
        const fadeEndT = Math.max(segEndT + 0.25, nextStartT - 0.04);
        const fadeStartT = clamp(fadeEndT - 0.34, segEndT + 0.08, Math.max(segEndT + 0.08, fadeEndT - 0.14));

        for (const c of segChars) {
          c.segFadeStartT = fadeStartT;
          c.segFadeEndT = fadeEndT;
          chars.push(c);

          // 1:1 exact port of particle generation per character (lines 10545-10615)
          const rng = mulberry32((segIndex + 1) * 10007 + (c.charIdx + 1) * 7919 + c.ch.charCodeAt(0) * 31);
          const ordered = c.glyph.points
            .map((p) => ({
              dx: p.dx,
              dy: p.dy,
              sortKey: p.dx * 0.65 + p.dy * 0.25 + (rng() - 0.5) * 16
            }))
            .sort((a, b) => a.sortKey - b.sortKey);

          const count = ordered.length;
          for (let pi = 0; pi < count; pi++) {
            const p = ordered[pi];
            const ratio = count > 1 ? pi / (count - 1) : 0.5;
            const spawnT = Math.max(0.0, c.tStart + ratio * 0.12 + (rng() - 0.5) * 0.035);
            const flightDur = 0.42 + rng() * 0.18;
            const arriveT = spawnT + flightDur;

            const launchNormX = clamp(
              defaultWs.centerX * 0.72 + c.normX * 0.28 + (rng() - 0.5) * 0.28,
              0.12,
              0.88
            );
            const colIdx = Math.round(launchNormX * (waveConfig.cols - 1));
            const colH = getColumnHeight(colIdx, spawnT, defaultWs);
            const launchHeightFactor = 0.78 + rng() * 0.30;

            const sx = waveConfig.padX + colIdx * waveConfig.cellX + (rng() - 0.5) * waveConfig.cellX * 0.8;
            const sy = waveConfig.bottomY - Math.max(1.5, colH * launchHeightFactor) * waveConfig.cellY;

            const tx = c.cx + p.dx;
            const ty = c.cy + p.dy;

            const dx = tx - sx;
            const dy = ty - sy;
            const lift = clamp(Math.abs(dy) * (0.48 + rng() * 0.28), 26, Math.max(100, Math.abs(dy) * 0.72));
            const arcSide = (rng() - 0.5) * 34;

            const cp1x = sx + dx * 0.18 + arcSide * 0.8;
            const cp1y = sy - lift;
            const cp2x = tx - dx * 0.26 + arcSide * 0.4;
            const cp2y = ty + 10 + rng() * 18;

            particles.push({
              colIdx,
              launchColorT: clamp(colIdx / Math.max(1, waveConfig.cols - 1), 0, 1),
              targetColorT: c.normX,
              segFadeEndT: c.segFadeEndT,
              launchHeightFactor,
              sx, sy,
              cp1x, cp1y,
              cp2x, cp2y,
              tx, ty,
              spawnT,
              flightDur,
              arriveT,
              holdEnd: arriveT + 0.11 + rng() * 0.07,
              fadeEnd: arriveT + 0.29 + rng() * 0.10,
              baseRadius: clamp(waveConfig.cellX * (0.14 + rng() * 0.09), 1.25, 2.35),
              landRadius: clamp(fontSize * (0.036 + rng() * 0.016), 0.9, 1.45),
              phase: rng() * Math.PI * 2,
              wobbleX: (rng() - 0.5) * 16,
              wobbleY: (rng() - 0.5) * 13,
              brightness: 0.68 + rng() * 0.32,
              playheadJitterX: (rng() - 0.5) * 3.6,
              playheadJitterY: (rng() - 0.5) * 2.8,
              playheadFanX: 0.14 + rng() * 0.22,
              playheadLiftFrac: 0.52 + rng() * 0.28,
              playheadArcSide: (rng() - 0.5) * 46,
              playheadTailDrop: 8 + rng() * 16
            });
          }
        }

        segments.push({
          text: segText,
          lineY,
          fontSize,
          startT,
          endT: segEndT,
          fadeStartT,
          fadeEndT,
          chars: segChars,
          spanLeft,
          spanRight
        });
      }
    }

    // 1:1 exact port of getProgressBarDotMetrics (lines 11573-11588)
    function getProgressBarDotMetrics(songSec, songDur) {
      const ratio = songDur > 0 ? clamp(songSec / songDur, 0, 1) : 0;
      return {
        x: DESIGN_W * (0.0647 + 0.8690 * ratio),
        y: PLAYER_H * 0.7614,
        ratio
      };
    }

    // 1:1 exact port of evalParticlePos (lines 11546-11570)
    function evalParticlePos(p, u, liveDeltaY, beatLiftPx) {
      const e = 1 - Math.pow(1 - u, 2.55);
      const inv = 1 - e;
      const inv2 = inv * inv;
      const e2 = e * e;

      const syLive = p.sy + liveDeltaY;
      const cp1yLive = p.cp1y + liveDeltaY * 0.65 - beatLiftPx;

      let x =
        inv2 * inv * p.sx +
        3 * inv2 * e * p.cp1x +
        3 * inv * e2 * p.cp2x +
        e2 * e * p.tx;
      let y =
        inv2 * inv * syLive +
        3 * inv2 * e * cp1yLive +
        3 * inv * e2 * p.cp2y +
        e2 * e * p.ty;

      const env = Math.sin(Math.PI * u);
      x += Math.sin(u * 5.0 + p.phase) * p.wobbleX * env;
      y += Math.cos(u * 4.4 + p.phase * 1.2) * p.wobbleY * env;
      return { x, y };
    }

    // 1:1 exact port of evalPlayheadParticlePos (lines 11591-11622)
    function evalPlayheadParticlePos(p, u, spawnDot, beatLiftPx, sScale = 1) {
      const e = 1 - Math.pow(1 - u, 2.35);
      const inv = 1 - e;
      const inv2 = inv * inv;
      const e2 = e * e;

      const sx = spawnDot.x + p.playheadJitterX * sScale;
      const sy = spawnDot.y + p.playheadJitterY * sScale;
      const dx = p.tx - sx;
      const dy = p.ty - sy;
      const lift = clamp(Math.abs(dy) * p.playheadLiftFrac, 54 * sScale, Math.max(132 * sScale, Math.abs(dy) * 0.84));

      const cp1x = sx + dx * p.playheadFanX + p.playheadArcSide * sScale * 0.72;
      const cp1y = sy - lift - beatLiftPx * 0.65;
      const cp2x = p.tx - dx * 0.18 + p.playheadArcSide * sScale * 0.28;
      const cp2y = p.ty + p.playheadTailDrop * sScale;

      let x =
        inv2 * inv * sx +
        3 * inv2 * e * cp1x +
        3 * inv * e2 * cp2x +
        e2 * e * p.tx;
      let y =
        inv2 * inv * sy +
        3 * inv2 * e * cp1y +
        3 * inv * e2 * cp2y +
        e2 * e * p.ty;

      const env = Math.sin(Math.PI * u);
      x += Math.sin(u * 4.8 + p.phase) * p.wobbleX * 0.82 * env;
      y += Math.cos(u * 4.2 + p.phase * 1.15) * p.wobbleY * 0.75 * env;
      return { x, y };
    }

    // 1:1 exact port of spawnBeatSparks (lines 9833-9890)
    function spawnBeatSparks(waveState, t, strength) {
      const count = Math.round(clamp(4 + strength * 6, 4, 10));
      const candidates = [];
      const startCol = Math.max(4, Math.floor(waveConfig.cols * 0.18));
      const endCol = Math.min(waveConfig.cols - 5, Math.ceil(waveConfig.cols * 0.82));
      for (let c = startCol; c <= endCol; c++) {
        candidates.push({ c, h: getColumnHeight(c, t, waveState) });
      }
      candidates.sort((a, b) => b.h - a.h);
      const topPool = candidates.slice(0, Math.min(18, candidates.length));
      if (!topPool.length) return;

      const ceilingY = clamp(552 + 16, H * 0.38, H * 0.64);
      for (let i = 0; i < count; i++) {
        if (ambientSparks.length >= MAX_SPARKS) ambientSparks.shift();
        const pick = topPool[Math.floor(Math.random() * topPool.length)];
        const sx = waveConfig.padX + pick.c * waveConfig.cellX + (Math.random() - 0.5) * waveConfig.cellX * 1.1;
        const sy = waveConfig.bottomY - Math.max(1.6, pick.h * (0.86 + Math.random() * 0.18)) * waveConfig.cellY;
        const maxRise = Math.max(24, sy - ceilingY);
        const rise = clamp(maxRise * (0.48 + Math.random() * 0.48), 20, H * 0.22);
        const driftX = (Math.random() - 0.5) * (28 + strength * 22);
        const dur = 0.65 + Math.random() * 0.55;

        ambientSparks.push({
          id: sparkSerial++,
          colorT: clamp(pick.c / Math.max(1, waveConfig.cols - 1), 0, 1),
          sx, sy, driftX, rise,
          age: 0, dur,
          baseR: clamp(waveConfig.cellX * (0.10 + Math.random() * 0.075), 0.9, 1.85),
          alpha: clamp(0.46 + strength * 0.38 + Math.random() * 0.14, 0.38, 0.90),
          phase: Math.random() * Math.PI * 2,
          sway: (Math.random() - 0.5) * 14
        });
      }
    }

    let lastSparkBeatT = -10;
    const symBands = new Float32Array(16);

    function stepSparks(dt, animT, waveState, playing, bottomWaveEnabled) {
      if (bottomWaveEnabled && dotScale > 0.005 && waveHeightScale > 0.005 && playing && waveState.beatStrength > 0.34 && (animT - lastSparkBeatT) > 0.26) {
        spawnBeatSparks(waveState, animT, waveState.beatStrength);
        lastSparkBeatT = animT;
      }
      for (let i = ambientSparks.length - 1; i >= 0; i--) {
        ambientSparks[i].age += dt;
        if (ambientSparks[i].age >= ambientSparks[i].dur) ambientSparks.splice(i, 1);
      }
    }

    function buildWaveState(animT, sig, playing) {
      const energyRaw = sig ? (sig.energy || 0) : 0;
      const beatRaw = sig ? Math.max(sig.beat || 0, sig.beatHold || 0) : 0;
      const treble = sig ? (sig.treble || 0) : 0;
      const spec = sig && sig.spectrum ? sig.spectrum : null;

      // Build symmetric 16-band profile mirroring real FFT spectrum around center mountain
      for (let i = 0; i < 16; i++) {
        const nx = i / 15;
        const distFromCenter = Math.abs(nx - 0.5) * 2;
        if (spec && spec.length && playing) {
          const sIdx = clamp(Math.floor(distFromCenter * (spec.length - 1)), 0, spec.length - 1);
          symBands[i] = clamp(spec[sIdx] * 1.15, 0.05, 1.0);
        } else {
          const sway = 0.5 + 0.5 * Math.sin(animT * 2.2 + i * 0.65);
          symBands[i] = playing ? (0.28 + 0.45 * sway) : (0.14 + 0.16 * sway);
        }
      }

      const centerDrift = 0.5 + 0.075 * Math.sin(animT * 0.65) + 0.035 * Math.sin(animT * 1.45);
      const energy = playing
        ? clamp(0.46 + energyRaw * 0.62 + beatRaw * 0.24, 0.36, 1.12)
        : clamp(0.24 + 0.05 * Math.sin(animT * 1.6), 0.18, 0.32);

      return {
        centerX: clamp(centerDrift, 0.34, 0.66),
        energy,
        overall: playing ? clamp(energyRaw, 0, 1) : 0.15,
        beatStrength: playing ? clamp(beatRaw, 0, 1) : 0,
        trebleBoost: playing ? clamp(treble, 0, 1) : 0,
        bands: symBands,
        isRealAudioDriven: Boolean(sig && sig.liveAudio)
      };
    }

    // 1:1 exact port of render pass (lines 11715-12055)
    function render(ctx, { songTime, songDur, animT, sig, playing, uiTint, bottomWave, playheadEmit, showLyrics = true }) {
      const waveState = buildWaveState(animT, sig, playing);
      const { cols, rows, cellX, cellY, padX, bottomY } = waveConfig;
      const beatStrength = waveState.beatStrength;
      const trebleBoost = waveState.trebleBoost;
      const safeCapR = Math.min(cellX, cellY) * 0.44;
      const scaledMaxDotR = cellX * 0.34 * dotScale;
      const waveVisible = Boolean(bottomWave && dotScale > 0.005 && waveHeightScale > 0.005);
      const maxSafeRowIdx = Math.max(rows - 1, Math.floor((bottomY - 570) / cellY));

      // 1. Precompute column heights
      const colHeights = new Float32Array(cols);
      let maxColHeight = 0;
      for (let c = 0; c < cols; c++) {
        const ch = getColumnHeight(c, animT, waveState);
        colHeights[c] = ch;
        if (ch > maxColHeight) maxColHeight = ch;
      }

      // 2. Bottom Dot-Matrix Wave Mountain (1:1 exact Pass A + Pass B)
      if (waveVisible) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const dotList = [];

        for (let c = 0; c < cols; c++) {
          const nx = c / (cols - 1);
          const colH = colHeights[c];
          const cx = padX + c * cellX;
          const bellBias = Math.exp(-Math.pow((nx - waveState.centerX) / 0.34, 2));
          const baseBias = Math.exp(-Math.pow((nx - 0.5) / 0.39, 2));
          const maxRow = Math.min(maxSafeRowIdx, Math.ceil(colH + 2.4));

          for (let r = 0; r <= maxRow; r++) {
            const cy = bottomY - r * cellY;
            const relY = r / Math.max(colH, 0.75);
            const shimmer = noise2D(c * 0.44, r * 0.50 - animT * 3.3);
            let val = 0;

            if (relY <= 1.0) {
              const verticalFalloff = Math.pow(1 - relY * 0.54, 0.85);
              const contrastShimmer = smoothstep(0.16, 0.86, shimmer);
              const crestHighlight = relY > 0.72 ? (0.12 * beatStrength + 0.14 * trebleBoost) : 0;
              val = verticalFalloff * (0.18 + 0.92 * contrastShimmer + crestHighlight) * (0.42 + 0.62 * bellBias);
              if (r === 0) {
                val = Math.max(val, baseBias * (0.34 + 0.64 * contrastShimmer));
              } else if (r === 1 && colH < 2.2) {
                val = Math.max(val, baseBias * contrastShimmer * 0.34);
              }
            } else if (relY <= 1.32) {
              const threshold = 0.52 - trebleBoost * 0.10 + (relY - 1.0) * 1.15;
              if (shimmer > threshold) {
                val = (shimmer - threshold) * (2.05 + trebleBoost * 0.55) * (0.45 + 0.55 * bellBias);
              }
            }

            if (val <= 0.06) continue;

            const minR = clamp(0.55 * dotScale, 0.38, safeCapR * 0.48);
            const radius = clamp(Math.pow(val, 0.88) * scaledMaxDotR * 1.20, minR, safeCapR);
            const alpha = clamp(Math.pow(val, 0.72) * (1.14 + beatStrength * 0.12), 0.08, 1.0);
            const colorT = clamp(nx * 0.84 + (r / rows) * 0.20 + (shimmer - 0.5) * 0.14, 0, 1);
            dotList.push(cx, cy, radius, alpha, colorT);

            if (val > 0.55) {
              const glowR = radius * (2.75 + beatStrength * 0.35);
              ctx.globalAlpha = clamp((val - 0.52) * (0.38 + beatStrength * 0.10), 0, 0.42);
              ctx.drawImage(getGlowSprite(colorT), cx - glowR, cy - glowR, glowR * 2, glowR * 2);
            }
          }
        }
        ctx.restore();

        // Pass B: Crisp colored matrix circles with bright LED core lift
        for (let i = 0; i < dotList.length; i += 5) {
          const cx = dotList[i];
          const cy = dotList[i + 1];
          const r = dotList[i + 2];
          const a = dotList[i + 3];
          const cT = dotList[i + 4];
          ctx.fillStyle = rgbaFromPalette(cT, a, Math.max(0, (a - 0.55) * 0.68));
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Scheme-1 Three-Stage Glyph Crystallization Lyrics (DottedSongtiCircle + 3-color source-in gradient)
      const t = songTime;
      let activeSegForGrad = null;
      if (showLyrics) {
        textLayerCtx.save();
        textLayerCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
        textLayerCtx.globalCompositeOperation = 'source-over';
        textLayerCtx.clearRect(0, 0, W, H);

        for (let i = 0; i < chars.length; i++) {
          const ch = chars[i];
          if (t < ch.crystallizeStart || t > ch.segFadeEndT) continue;
          const seg = segments[ch.segIndex];
          if (!seg) continue;

          const exitAlpha = 1 - smoothstep(seg.fadeStartT, seg.fadeEndT, t);
          if (exitAlpha <= 0.005) continue;
          const exitY = -7 * (1 - exitAlpha);
          activeSegForGrad = seg;

          const c = clamp((t - ch.crystallizeStart) / ch.crystallizeDur, 0, 1);
          const g = ch.glyph;
          const half = g.spriteSize / 2;
          const drawX = ch.cx - half;
          const drawY = ch.cy - half + exitY;

          if (c >= 1) {
            textLayerCtx.globalAlpha = exitAlpha;
            textLayerCtx.drawImage(g.sharp, drawX, drawY, g.spriteSize, g.spriteSize);
            continue;
          }

          const heavyAlpha =
            (c < 0.34
              ? smoothstep(0.0, 0.34, c) * 0.46
              : (1 - smoothstep(0.34, 0.72, c)) * 0.46) * exitAlpha;

          const softAlpha =
            (c < 0.50
              ? smoothstep(0.14, 0.50, c) * 0.76
              : (1 - smoothstep(0.50, 0.95, c)) * 0.76) * exitAlpha;

          const sharpAlpha = smoothstep(0.44, 0.98, c) * exitAlpha;

          if (heavyAlpha > 0.01) {
            textLayerCtx.globalAlpha = heavyAlpha;
            textLayerCtx.drawImage(g.heavyBlur, drawX, drawY, g.spriteSize, g.spriteSize);
          }
          if (softAlpha > 0.01) {
            textLayerCtx.globalAlpha = softAlpha;
            textLayerCtx.drawImage(g.softBlur, drawX, drawY, g.spriteSize, g.spriteSize);
          }
          if (sharpAlpha > 0.01) {
            textLayerCtx.globalAlpha = sharpAlpha;
            textLayerCtx.drawImage(g.sharp, drawX, drawY, g.spriteSize, g.spriteSize);
          }
        }

        if (activeSegForGrad) {
          textLayerCtx.globalAlpha = 1;
          textLayerCtx.globalCompositeOperation = 'source-in';
          const grad = textLayerCtx.createLinearGradient(
            activeSegForGrad.spanLeft,
            0,
            activeSegForGrad.spanRight,
            0
          );
          grad.addColorStop(0.0, rgbaFromPalette(0.0, 1, 0.22));
          grad.addColorStop(0.5, rgbaFromPalette(0.5, 1, 0.22));
          grad.addColorStop(1.0, rgbaFromPalette(1.0, 1, 0.22));
          textLayerCtx.fillStyle = grad;
          textLayerCtx.fillRect(0, 0, W, H);
          ctx.drawImage(textLayerCanvas, 0, 0, W, H);
        }
        textLayerCtx.restore();
        ctx.globalAlpha = 1;
      }

      // 4. Beat Ambient Sparks + Rising & Converging Luminous Particle Stream
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // 4A. Beat-driven ambient sparks peeling upward from active wave crests
      if (waveVisible) {
        for (let i = 0; i < ambientSparks.length; i++) {
          const sp = ambientSparks[i];
          const u = clamp(sp.age / sp.dur, 0, 1);
          const ease = 1 - Math.pow(1 - u, 2.2);
          const x = sp.sx + sp.driftX * ease + Math.sin(u * 4.6 + sp.phase) * sp.sway * Math.sin(Math.PI * u);
          const y = sp.sy - sp.rise * ease;
          const fade = smoothstep(0.0, 0.12, u) * (1 - smoothstep(0.45, 1.0, u));
          const a = sp.alpha * fade;
          if (a <= 0.02) continue;

          const r = clamp(sp.baseR * dotScale * (1 - u * 0.35), 0.45, 5.2);
          const glowR = r * (2.45 + beatStrength * 0.45);
          ctx.globalAlpha = a * 0.32;
          ctx.drawImage(getGlowSprite(sp.colorT), x - glowR, y - glowR, glowR * 2, glowR * 2);

          ctx.globalAlpha = 1;
          ctx.fillStyle = rgbaFromPalette(sp.colorT, a, 0.24);
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4B. Rising & Converging Lyrics Particle Stream (from Playhead Dot OR Wave Crest)
      const beatLiftPx = beatStrength * 14;
      const beatBrightnessBoost = 1 + beatStrength * 0.16;
      const audioEmissionFactor = clamp(0.76 + waveState.overall * 0.42 + beatStrength * 0.20, 0.72, 1.15);
      const songDurForEmit = Math.max(1, songDur || 1);
      const liveCurSongSec = clamp(t, 0, songDurForEmit);
      let playheadActiveFlight = 0;

      if (showLyrics && dotScale > 0.005) {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (t < p.spawnT || t > p.fadeEnd || (p.segFadeEndT !== undefined && t > p.segFadeEndT)) continue;

          let x, y, r, alpha, colorT;

          if (t <= p.arriveT) {
            const u = (t - p.spawnT) / p.flightDur;
            if (playheadEmit) {
              playheadActiveFlight += 1;
              const emitAge = Math.max(0, t - p.spawnT);
              const spawnSongSec = clamp(liveCurSongSec - emitAge, 0, songDurForEmit);
              const spawnDot = getProgressBarDotMetrics(spawnSongSec, songDurForEmit);
              colorT = spawnDot.ratio * (1 - u * 0.55) + p.targetColorT * (u * 0.55);

              const pos = evalPlayheadParticlePos(p, u, spawnDot, beatLiftPx, 1);
              x = pos.x;
              y = pos.y;

              const fadeIn = smoothstep(0.0, 0.12, u);
              const rawR = p.baseRadius * (1 - u * 0.42) + p.landRadius * (u * 0.42);
              r = clamp(rawR * dotScale * (1 + beatStrength * 0.08), 0.45, 6.0);
              alpha = clamp(fadeIn * p.brightness * beatBrightnessBoost * audioEmissionFactor, 0, 1);

              if (u > 0.06 && u < 0.86) {
                const prev = evalPlayheadParticlePos(p, Math.max(0, u - 0.036), spawnDot, beatLiftPx, 1);
                ctx.fillStyle = rgbaFromPalette(colorT, alpha * 0.28, 0.20);
                ctx.beginPath();
                ctx.arc(prev.x, prev.y, r * 0.82, 0, Math.PI * 2);
                ctx.fill();
              }
            } else if (bottomWave) {
              colorT = p.launchColorT * (1 - u * 0.45) + p.targetColorT * (u * 0.45);
              const liveColIdx = clamp(Math.round(p.launchColorT * (cols - 1)), 0, cols - 1);
              const liveColH = colHeights[liveColIdx];
              const liveSy = bottomY - Math.max(1.4, liveColH * p.launchHeightFactor) * cellY;
              const liveDeltaY = clamp(liveSy - p.sy, -H * 0.22, H * 0.18);

              const pos = evalParticlePos(p, u, liveDeltaY, beatLiftPx);
              x = pos.x;
              y = pos.y;

              const fadeIn = smoothstep(0.0, 0.14, u);
              const rawR = p.baseRadius * (1 - u * 0.42) + p.landRadius * (u * 0.42);
              r = clamp(rawR * dotScale * (1 + beatStrength * 0.08), 0.45, 6.0);
              alpha = clamp(fadeIn * p.brightness * beatBrightnessBoost * audioEmissionFactor, 0, 1);

              if (u > 0.10 && u < 0.82) {
                const prev = evalParticlePos(p, Math.max(0, u - 0.036), liveDeltaY, beatLiftPx);
                ctx.fillStyle = rgbaFromPalette(colorT, alpha * 0.26, 0.18);
                ctx.beginPath();
                ctx.arc(prev.x, prev.y, r * 0.82, 0, Math.PI * 2);
                ctx.fill();
              }
            } else {
              continue;
            }
          } else {
            x = p.tx;
            y = p.ty;
            colorT = p.targetColorT;
            const shimmer = 0.86 + 0.14 * Math.sin(t * 28 + p.phase);
            if (t <= p.holdEnd) {
              r = clamp(p.landRadius * dotScale, 0.42, 3.8);
              alpha = p.brightness * shimmer;
            } else {
              const fadeU = clamp((t - p.holdEnd) / (p.fadeEnd - p.holdEnd), 0, 1);
              r = clamp(p.landRadius * dotScale * (1 - fadeU * 0.55), 0.35, 3.8);
              alpha = (1 - fadeU) * p.brightness * shimmer;
            }
          }

          if (alpha <= 0.02) continue;

          const glowR = r * (2.50 + beatStrength * 0.35);
          ctx.globalAlpha = clamp(alpha * (0.30 + beatStrength * 0.08), 0, 0.46);
          ctx.drawImage(getGlowSprite(colorT), x - glowR, y - glowR, glowR * 2, glowR * 2);

          ctx.globalAlpha = 1;
          ctx.fillStyle = rgbaFromPalette(colorT, alpha, 0.28);
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (playheadEmit && dotScale > 0.005) {
        // Lyrics hidden: emit gentle upward-drifting micro-glow particles from the playhead dot
        const liveDot = getProgressBarDotMetrics(liveCurSongSec, songDurForEmit);
        const driftCount = playing ? 7 : 3;
        for (let k = 0; k < driftCount; k++) {
          const cycle = ((animT * (0.55 + (k % 3) * 0.16) + k * 0.173) % 1);
          const swayX = Math.sin(cycle * Math.PI * 2.2 + k * 1.9) * (6 + k * 1.4);
          const px = liveDot.x + swayX;
          const py = liveDot.y - 6 - cycle * (24 + beatStrength * 18 + (k % 3) * 8);
          const a = smoothstep(0.0, 0.18, cycle) * (1 - smoothstep(0.42, 1.0, cycle)) * (0.45 + beatStrength * 0.35);
          if (a <= 0.02) continue;
          const r = clamp((1.05 + (k % 3) * 0.28) * dotScale * (1 - cycle * 0.45), 0.45, 3.6);
          const glowR = r * 2.6;
          ctx.globalAlpha = a * 0.35;
          ctx.drawImage(getGlowSprite(liveDot.ratio), px - glowR, py - glowR, glowR * 2, glowR * 2);
          ctx.globalAlpha = 1;
          ctx.fillStyle = rgbaFromPalette(liveDot.ratio, a, 0.30);
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (playheadEmit && dotScale > 0.005) {
        const liveDot = getProgressBarDotMetrics(liveCurSongSec, songDurForEmit);
        const emitPulse = showLyrics ? clamp(playheadActiveFlight / 28, 0.15, 1.0) : (playing ? 0.42 : 0.18);
        const auraR = (7.5 + beatStrength * 4.5 + emitPulse * 4.5) * (0.85 + 0.15 * dotScale);
        ctx.globalAlpha = clamp(0.24 + emitPulse * 0.34 + beatStrength * 0.18, 0.18, 0.68);
        ctx.drawImage(getGlowSprite(liveDot.ratio), liveDot.x - auraR, liveDot.y - auraR, auraR * 2, auraR * 2);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
      return {
        playheadActiveFlight,
        activeSeg: activeSegForGrad ? activeSegForGrad.text : null,
        waveRows: rows,
        waveCols: cols,
        waveVisible,
        maxColHeight: +maxColHeight.toFixed(2),
        ambientSparks: ambientSparks.length,
        dotScale,
        waveHeightScale,
        showLyrics: Boolean(showLyrics)
      };
    }

    return {
      FONT_FAMILY,
      loadDottedFont,
      isFontLoaded: () => fontLoaded || (document.fonts && document.fonts.check('400 18px DottedSongtiCircle')),
      setDotScale,
      getDotScale,
      setWaveHeightScale,
      getWaveHeightScale,
      setPaletteRGB,
      samplePaletteRGB,
      rgbaFromPalette,
      getUiChromeGradientRGB,
      getUiChromeGradientRgba,
      resolveFloatingTransportIconColors,
      getProgressBarDotMetrics,
      buildLyricsTimeline,
      stepSparks,
      render,
      getWaveConfig: () => ({ ...waveConfig })
    };
  }

  root.Scheme1FX = { createScheme1Engine, FONT_FAMILY };
})(globalThis);
