(() => {
  'use strict';

  const BASE = 'assets/research/rain-fireworks/live/';
  const DESIGN_W = 402;
  const DESIGN_H = 874;
  const UI_SCALE = 3;
  const UI_W = DESIGN_W * UI_SCALE;
  const UI_H = DESIGN_H * UI_SCALE;
  const RAIN_W = 804;
  const RAIN_H = 1748;

  const PRESET_MOODS = [
    { id: 'cold-blue', label: '冷蓝', note: '《YOU》', hex: '#5ea8ff' },
    { id: 'dusk-pink', label: '暮粉', note: '《Lover》', hex: '#d27cb8' },
    { id: 'warm-amber', label: '暖琥珀', note: 'Amber', hex: '#e29d4e' },
    { id: 'olive-green', label: '橄榄绿', note: 'Olive', hex: '#8fae5c' }
  ];

  const DEFAULT_LYRICS = [
    [8.26, 'I go through my routine'],
    [10.25, 'From morning to the night'],
    [15.75, 'I do my best to breathe'],
    [18.15, 'And pass along the time'],
    [22.45, 'I got a job, I got bills that I should'],
    [24.99, 'Give a shit about'],
    [26.25, 'And I got trash on the counters'],
    [28.01, 'I should probably throw it out'],
    [30.18, "And there's a sound in my engine"],
    [32.03, "And it's getting pretty loud"],
    [34.02, "I don't even notice"],
    [36.55, 'All I ever think about is you'],
    [38.96, 'And talk about you'],
    [41.07, 'And dream about you'],
    [43.99, 'A million other things'],
    [45.39, 'That I should do'],
    [46.83, 'Than talk about you'],
    [48.63, 'And cry about you'],
    [51.49, 'But all I ever think about is you'],
    [55.78, 'You, you'],
    [59.3, 'Oh all I ever think about is you'],
    [63.31, 'You, you'],
    [69.07, 'I picture where you are'],
    [71.74, 'And try to put me there'],
    [77.47, 'A morbid fantasy'],
    [79.53, 'Leading nowhere'],
    [83.86, 'I got some people who call me'],
    [85.65, "But still I don't pick up the phone"],
    [87.98, "I'm distracted in public, and"],
    [89.87, "I'm depressed when I'm at home"],
    [91.66, "I'm a mess at the moment"],
    [93.37, 'Trying to get through this alone'],
    [95.76, 'No matter where I go'],
    [98.03, 'All I ever think about is you'],
    [100.52, 'And talk about you'],
    [102.45, 'And dream about you'],
    [105.44, 'A million other things'],
    [106.89, 'That I should do'],
    [108.25, 'Than talk about you'],
    [110.2, 'And cry about you'],
    [112.82, 'But all I ever think about is you'],
    [116.78, 'You, you'],
    [120.73, 'Oh all I ever think about is you'],
    [124.78, 'You, you'],
    [128.46, 'All I ever think about is'],
    [130.53, "Love don't ever disappear"],
    [132.37, "Love don't ever die"],
    [134.27, 'Searching for a piece of you'],
    [136.15, "In someone else's eyes"],
    [138.16, 'Thought that I was ready'],
    [139.57, 'Yeah I thought that I was fine'],
    [141.66, "But I'm not"],
    [143.96, 'Cause all I ever think about is you'],
    [147.23, 'You, you'],
    [151.7, 'All I ever think about is you'],
    [154.33, 'And talk about you'],
    [156.25, 'And dream about you'],
    [158.85, 'A million other things'],
    [160.58, 'That I should do'],
    [161.94, 'Than talk about you'],
    [163.92, 'And cry about you'],
    [166.85, 'Oh all I ever think about is you'],
    [170.71, 'You, you'],
    [174.59, 'Oh all I ever think about is you'],
    [178.68, 'You, you']
  ];

  const scriptCache = new Map();
  function loadScriptOnce(src) {
    if (scriptCache.has(src)) return scriptCache.get(src);
    const p = new Promise((resolve, reject) => {
      const existing = [...document.scripts].find((s) => s.getAttribute('src') === src);
      if (existing) {
        if (existing.dataset.loaded === '1') { resolve(true); return; }
        existing.addEventListener('load', () => resolve(true), { once: true });
        existing.addEventListener('error', () => reject(new Error('Failed to load ' + src)), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = () => { script.dataset.loaded = '1'; resolve(true); };
      script.onerror = () => { scriptCache.delete(src); reject(new Error('Failed to load ' + src)); };
      document.head.appendChild(script);
    });
    scriptCache.set(src, p);
    return p;
  }

  function ensureEngines() {
    const tasks = [];
    if (!globalThis.RainFireworks) tasks.push(loadScriptOnce(BASE + 'rain-engine.js'));
    if (!globalThis.Scheme1FX) tasks.push(loadScriptOnce(BASE + 'scheme1-fx.js'));
    return Promise.all(tasks);
  }

  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  const formatTime = (sec) => {
    const s = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  function rgb01To255(c) {
    return [
      Math.round(clamp(c?.[0] ?? 0, 0, 1) * 255),
      Math.round(clamp(c?.[1] ?? 0, 0, 1) * 255),
      Math.round(clamp(c?.[2] ?? 0, 0, 1) * 255)
    ];
  }

  function parseFilenameMeta(filename) {
    const clean = String(filename || '未命名曲目').replace(/\.[^.]+$/, '').trim();
    const match = clean.match(/^(.+?)\s*[-–—]\s*(.+)$/);
    if (match) {
      return { artist: match[1].trim() || '本地音频', title: match[2].trim() || clean };
    }
    return { artist: '本地音频', title: clean || '未命名曲目' };
  }

  function decodeId3Text(bytes, encodingByte) {
    if (!bytes || !bytes.length) return '';
    try {
      if (encodingByte === 1 || encodingByte === 2) {
        const label = encodingByte === 2 ? 'utf-16be' : 'utf-16';
        return new TextDecoder(label).decode(bytes).replace(/\0+$/g, '').trim();
      }
      if (encodingByte === 3) {
        return new TextDecoder('utf-8').decode(bytes).replace(/\0+$/g, '').trim();
      }
      return new TextDecoder('latin1').decode(bytes).replace(/\0+$/g, '').trim();
    } catch (_) {
      let out = '';
      for (let i = 0; i < bytes.length; i++) {
        if (bytes[i] !== 0) out += String.fromCharCode(bytes[i]);
      }
      return out.trim();
    }
  }

  function readSynchsafe(view, off) {
    return ((view.getUint8(off) & 0x7f) << 21)
      | ((view.getUint8(off + 1) & 0x7f) << 14)
      | ((view.getUint8(off + 2) & 0x7f) << 7)
      | (view.getUint8(off + 3) & 0x7f);
  }

  async function parseId3v2(file) {
    const result = { title: '', artist: '', coverBlob: null };
    if (!file || typeof file.slice !== 'function') return result;
    const maxBytes = Math.min(file.size || 0, 2 * 1024 * 1024);
    if (maxBytes < 10) return result;
    let buf;
    try {
      buf = await file.slice(0, maxBytes).arrayBuffer();
    } catch (_) {
      return result;
    }
    const view = new DataView(buf);
    const bytes = new Uint8Array(buf);
    if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return result;
    const verMajor = bytes[3];
    const flags = bytes[5];
    const tagSize = readSynchsafe(view, 6);
    const tagEnd = Math.min(buf.byteLength, 10 + tagSize);
    let pos = 10;

    if (verMajor === 3 && (flags & 0x40) && pos + 4 <= tagEnd) {
      pos += 4 + view.getUint32(pos, false);
    } else if (verMajor === 4 && (flags & 0x40) && pos + 4 <= tagEnd) {
      pos += readSynchsafe(view, pos);
    }

    while (pos + 10 <= tagEnd) {
      if (bytes[pos] === 0) break;
      const frameId = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
      if (!/^[A-Z0-9]{4}$/.test(frameId)) break;
      const frameSize = verMajor === 4 ? readSynchsafe(view, pos + 4) : view.getUint32(pos + 4, false);
      pos += 10;
      if (frameSize <= 0 || pos + frameSize > tagEnd) break;
      const frameData = bytes.subarray(pos, pos + frameSize);
      pos += frameSize;

      if (frameId === 'TIT2' && !result.title && frameData.length > 1) {
        result.title = decodeId3Text(frameData.subarray(1), frameData[0]);
      } else if (frameId === 'TPE1' && !result.artist && frameData.length > 1) {
        result.artist = decodeId3Text(frameData.subarray(1), frameData[0]);
      } else if (frameId === 'APIC' && !result.coverBlob && frameData.length > 4) {
        const enc = frameData[0];
        let cursor = 1;
        let mimeEnd = cursor;
        while (mimeEnd < frameData.length && frameData[mimeEnd] !== 0) mimeEnd++;
        let mime = 'image/jpeg';
        if (mimeEnd > cursor) {
          mime = new TextDecoder('latin1').decode(frameData.subarray(cursor, mimeEnd)) || mime;
        }
        cursor = mimeEnd + 1;
        if (cursor >= frameData.length) continue;
        cursor += 1; // picture type
        if (enc === 1 || enc === 2) {
          while (cursor + 1 < frameData.length && !(frameData[cursor] === 0 && frameData[cursor + 1] === 0)) {
            cursor += 2;
          }
          cursor += 2;
        } else {
          while (cursor < frameData.length && frameData[cursor] !== 0) cursor++;
          cursor += 1;
        }
        if (cursor < frameData.length) {
          const imgBytes = frameData.subarray(cursor);
          if (imgBytes.length > 32) {
            result.coverBlob = new Blob([imgBytes], { type: mime.includes('/') ? mime : 'image/jpeg' });
          }
        }
      }
    }
    return result;
  }

  function svgIcon(name) {
    if (name === 'prev') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6h2v12H6zM18.5 6.8v10.4L10 12l8.5-5.2z" fill="currentColor" stroke="none"/></svg>';
    }
    if (name === 'next') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 6h2v12h-2zM5.5 6.8L14 12l-8.5 5.2V6.8z" fill="currentColor" stroke="none"/></svg>';
    }
    if (name === 'pause') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5.5" width="4" height="13" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5.5" width="4" height="13" rx="1.2" fill="currentColor" stroke="none"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 5.8v12.4L18.5 12 7.5 5.8z" fill="currentColor" stroke="none"/></svg>';
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function truncateText(ctx, text, maxW) {
    const str = String(text || '');
    if (ctx.measureText(str).width <= maxW) return str;
    let out = str;
    while (out.length > 1 && ctx.measureText(out + '…').width > maxW) {
      out = out.slice(0, -1);
    }
    return out + '…';
  }

  async function mount(container, options = {}) {
    if (!container) throw new Error('Missing container for RainFireworksLiveStage');
    await ensureEngines();

    const RF = globalThis.RainFireworks;
    const S1 = globalThis.Scheme1FX;
    if (!RF || !S1) throw new Error('Live engines unavailable');

    const stageEl = options.stageEl || container.closest('.study-stage');
    const ac = new AbortController();
    const { signal } = ac;
    const objectUrls = new Set();

    const trackUrl = (url) => {
      if (url && String(url).startsWith('blob:')) objectUrls.add(url);
      return url;
    };

    const viewport = document.createElement('div');
    viewport.className = 'study-live-viewport';
    viewport.innerHTML = `
      <canvas class="study-live-canvas-rain" width="${RAIN_W}" height="${RAIN_H}" aria-hidden="true"></canvas>
      <canvas class="study-live-canvas-ui" width="${UI_W}" height="${UI_H}" aria-hidden="true"></canvas>
      <canvas class="study-live-canvas-fx" width="${UI_W}" height="${UI_H}" aria-hidden="true"></canvas>
      <input type="range" class="study-live-range" min="0" max="1000" step="1" value="0" aria-label="拖动进度条">
      <div class="study-live-transport" role="group" aria-label="播放控制">
        <button type="button" class="study-live-btn is-prev" data-live-prev aria-label="上一首">${svgIcon('prev')}</button>
        <button type="button" class="study-live-btn is-primary" data-live-play aria-label="播放">${svgIcon('play')}</button>
        <button type="button" class="study-live-btn is-next" data-live-next aria-label="下一首">${svgIcon('next')}</button>
      </div>
      <div class="study-live-fallback" hidden>当前浏览器不支持 WebGL2，已保留音频与歌词预览。</div>
    `;
    container.replaceChildren(viewport);

    const rainCanvas = viewport.querySelector('.study-live-canvas-rain');
    const uiCanvas = viewport.querySelector('.study-live-canvas-ui');
    const fxCanvas = viewport.querySelector('.study-live-canvas-fx');
    const rangeInput = viewport.querySelector('.study-live-range');
    const prevBtn = viewport.querySelector('[data-live-prev]');
    const playBtn = viewport.querySelector('[data-live-play]');
    const nextBtn = viewport.querySelector('[data-live-next]');
    const fallbackNotice = viewport.querySelector('.study-live-fallback');

    const uiCtx = uiCanvas.getContext('2d');
    const fxCtx = fxCanvas.getContext('2d');

    const audio = new Audio();
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';
    audio.volume = 0.88;

    let rain = null;
    let webglFailed = false;
    try {
      rain = RF.createRainEngine(rainCanvas, { width: RAIN_W, height: RAIN_H });
      rain.loadPlate(BASE + 'wet-asphalt-plate.jpg');
    } catch (err) {
      webglFailed = true;
      fallbackNotice.hidden = false;
      options.onError?.('WebGL2 不可用，已切换为音频与歌词模式');
    }

    const analyzer = RF.createAudioAnalyzer(audio);
    const scheme1 = S1.createScheme1Engine();
    scheme1.setWaveHeightScale?.(1.0);
    // Deliberately skip scheme1.loadDottedFont() to avoid loading the 6.6MB font.

    const overlayImg = new Image();
    overlayImg.decoding = 'async';
    overlayImg.onload = () => drawUiChrome();
    overlayImg.src = BASE + 'player-overlay.png';

    const tracks = [
      {
        id: 'default-you',
        title: 'YOU',
        artist: 'Appleby',
        audioUrl: BASE + 'you.mp3',
        coverUrl: BASE + 'you-cover.webp',
        lyrics: DEFAULT_LYRICS,
        fallbackHex: '#5ea8ff',
        isLocal: false
      }
    ];

    let trackIndex = 0;
    let currentMood = 'cold-blue';
    let currentPalette = null;
    let currentCoverImg = null;
    let destroyed = false;
    let rafId = 0;
    let lastTs = 0;
    let animT = 0;
    let isSeeking = false;
    let lastGlowBeat = -1;
    let lastGlowPrimary = '';
    let lastTransportKey = '';
    let isReady = false;
    let coverLoadSeq = 0;

    let curSig = { energy: 0, rms: 0, bass: 0, treble: 0, flux: 0, beat: 0, beatHold: 0, sectionLevel: 0.14, liveAudio: false };

    function emitState() {
      const t = tracks[trackIndex] || tracks[0];
      options.onStateChange?.({
        playing: !audio.paused && !audio.ended,
        muted: audio.muted,
        trackIndex,
        trackCount: tracks.length,
        title: t?.title || '',
        artist: t?.artist || '',
        hasLyrics: Boolean(t?.lyrics?.length),
        mood: currentMood,
        currentTime: audio.currentTime || 0,
        duration: Number.isFinite(audio.duration) ? audio.duration : 0,
        webglFailed
      });
    }

    function applyPalette(pal, instant = false) {
      if (!pal) return;
      currentPalette = pal;
      rain?.setPalette(pal, instant);
      const stops = (pal.uiPalette && pal.uiPalette.length >= 3)
        ? pal.uiPalette.map(rgb01To255)
        : [rgb01To255(pal.primary), rgb01To255(pal.secondary || pal.primary), rgb01To255(pal.warm || pal.primary)];
      scheme1.setPaletteRGB(stops);
      drawUiChrome();
      updateTransportColors();
      updateStageGlow(0, true);
    }

    function updateTransportColors() {
      const key = currentPalette?.primaryHex || '';
      if (key === lastTransportKey) return;
      lastTransportKey = key;
      const btns = [
        [prevBtn, 0.28],
        [playBtn, 0.50],
        [nextBtn, 0.72]
      ];
      for (const [btn, tPos] of btns) {
        if (!btn) continue;
        const c = scheme1.resolveFloatingTransportIconColors?.(true, 0, 1, tPos);
        if (c && c.color) {
          btn.style.color = c.color;
          btn.style.filter = c.glow ? `drop-shadow(0 0 3.5px ${c.glow})` : '';
        }
      }
    }

    function updateStageGlow(beat, force = false) {
      if (!stageEl || !currentPalette) return;
      const pKey = currentPalette.primaryHex || '';
      const bVal = Math.round(clamp(beat, 0, 1) * 1000) / 1000;
      if (!force && pKey === lastGlowPrimary && Math.abs(bVal - lastGlowBeat) < 0.008) return;
      lastGlowPrimary = pKey;
      lastGlowBeat = bVal;

      const wash = rgb01To255(currentPalette.surface || [0.06, 0.09, 0.13]);
      const g1 = rgb01To255(currentPalette.primary || [0.35, 0.60, 0.95]);
      const g2 = rgb01To255(currentPalette.secondary || currentPalette.warm || currentPalette.primary);

      const wDark = [Math.round(wash[0] * 0.85), Math.round(wash[1] * 0.85), Math.round(wash[2] * 0.85)];
      const g1Dim = [Math.round(g1[0] * 0.62), Math.round(g1[1] * 0.62), Math.round(g1[2] * 0.62)];

      stageEl.style.setProperty('--stage-wash-rgb', `${wDark[0]}, ${wDark[1]}, ${wDark[2]}`);
      stageEl.style.setProperty('--stage-glow-1-rgb', `${g1Dim[0]}, ${g1Dim[1]}, ${g1Dim[2]}`);
      stageEl.style.setProperty('--stage-glow-2-rgb', `${g2[0]}, ${g2[1]}, ${g2[2]}`);
      stageEl.style.setProperty('--stage-beat', String(bVal));
      options.onGlowChange?.({ wash: wDark, glow1: g1Dim, glow2: g2, beat: bVal });
    }

    function loadCoverFromUrl(url, fallbackHex = '#5ea8ff', instant = false) {
      const seq = ++coverLoadSeq;
      const img = new Image();
      img.decoding = 'async';
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (destroyed || seq !== coverLoadSeq) return;
        currentCoverImg = img;
        const pal = RF.extractCoverPalette(img, fallbackHex);
        applyPalette(pal, instant);
      };
      img.onerror = () => {
        if (destroyed || seq !== coverLoadSeq) return;
        currentCoverImg = null;
        applyPalette(RF.extractCoverPalette(null, fallbackHex), instant);
      };
      img.src = url;
    }

    function selectTrack(index, autoplay = false) {
      if (!tracks.length) return;
      trackIndex = (index + tracks.length) % tracks.length;
      const t = tracks[trackIndex];
      audio.src = t.audioUrl;
      audio.load();
      rangeInput.value = '0';

      if (t.lyrics && t.lyrics.length) {
        scheme1.buildLyricsTimeline?.(t.lyrics, Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 196);
      } else {
        scheme1.buildLyricsTimeline?.([], 196);
      }

      if (t.coverUrl) {
        loadCoverFromUrl(t.coverUrl, t.fallbackHex || '#5ea8ff', !isReady);
      } else {
        currentCoverImg = null;
        applyPalette(RF.extractCoverPalette(null, t.fallbackHex || '#5ea8ff'), !isReady);
      }

      options.onTrackChange?.(t, trackIndex, tracks.length);
      drawUiChrome();
      updatePlayIcon();
      emitState();

      if (autoplay) {
        play();
      }
    }

    function updatePlayIcon() {
      const playing = !audio.paused && !audio.ended;
      playBtn.innerHTML = svgIcon(playing ? 'pause' : 'play');
      playBtn.setAttribute('aria-label', playing ? '暂停' : '播放');
    }

    async function play() {
      if (destroyed) return;
      try {
        await analyzer.resume();
        await audio.play();
      } catch (err) {
        options.onError?.('请点击播放按钮开始音频');
      }
      updatePlayIcon();
      emitState();
    }

    function pause() {
      audio.pause();
      updatePlayIcon();
      emitState();
    }

    function togglePlay() {
      if (audio.paused || audio.ended) return play();
      pause();
    }

    function setMuted(muted) {
      audio.muted = Boolean(muted);
      emitState();
    }

    function toggleMute() {
      setMuted(!audio.muted);
    }

    function prevTrack() {
      if (tracks.length <= 1) {
        audio.currentTime = 0;
        return;
      }
      selectTrack(trackIndex - 1, !audio.paused);
    }

    function nextTrack() {
      if (tracks.length <= 1) {
        audio.currentTime = 0;
        return;
      }
      selectTrack(trackIndex + 1, !audio.paused);
    }

    function applyPresetMood(moodId) {
      const mood = PRESET_MOODS.find((m) => m.id === moodId) || PRESET_MOODS[0];
      currentMood = mood.id;
      const pal = RF.extractCoverPalette(null, mood.hex);
      applyPalette(pal, false);
      emitState();
    }

    function loadCoverFile(file) {
      if (!file) return;
      const url = trackUrl(URL.createObjectURL(file));
      const t = tracks[trackIndex];
      if (t) t.coverUrl = url;
      currentMood = 'custom';
      loadCoverFromUrl(url, '#5ea8ff', false);
      emitState();
    }

    async function loadAudioFiles(fileList) {
      const files = [...(fileList || [])].filter((f) => f && f.size > 0);
      if (!files.length) return;
      let firstAddedIdx = -1;
      for (const file of files) {
        const audioUrl = trackUrl(URL.createObjectURL(file));
        const fallbackMeta = parseFilenameMeta(file.name);
        const id3 = await parseId3v2(file);
        if (destroyed) return;
        const coverUrl = id3.coverBlob ? trackUrl(URL.createObjectURL(id3.coverBlob)) : null;
        const entry = {
          id: 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
          title: id3.title || fallbackMeta.title,
          artist: id3.artist || fallbackMeta.artist,
          audioUrl,
          coverUrl,
          lyrics: [],
          fallbackHex: PRESET_MOODS.find((m) => m.id === currentMood)?.hex || '#5ea8ff',
          isLocal: true
        };
        if (firstAddedIdx < 0) firstAddedIdx = tracks.length;
        tracks.push(entry);
      }
      if (firstAddedIdx >= 0) {
        selectTrack(firstAddedIdx, true);
      }
    }

    function drawUiChrome() {
      const t = tracks[trackIndex] || tracks[0];
      uiCtx.save();
      uiCtx.setTransform(UI_SCALE, 0, 0, UI_SCALE, 0, 0);
      uiCtx.globalCompositeOperation = 'source-over';
      uiCtx.clearRect(0, 0, DESIGN_W, DESIGN_H);

      if (overlayImg.complete && overlayImg.naturalWidth > 0) {
        uiCtx.drawImage(overlayImg, 0, 0, DESIGN_W, DESIGN_H);
        for (const rect of [[20, 661.5, 362, 8.2], [22, 680, 36, 14], [344, 680, 36, 14], [88, 728, 226, 46], [20, 588, 195, 58]]) {
          uiCtx.clearRect(...rect);
        }
        const badge = (text, font, x, y, w, h) => {
          uiCtx.font = font;
          const left = 26 + Math.min(uiCtx.measureText(text).width, 178) + 6;
          uiCtx.drawImage(overlayImg, x * 920 / 402, y * 2000 / 874, w * 920 / 402, h * 2000 / 874, left, y, w, h);
        };
        const titleFont = `600 18.5px ${S1.FONT_FAMILY}`;
        const artistFont = `400 12.5px ${S1.FONT_FAMILY}`;
        badge(t?.title || 'YOU', titleFont, 87, 593, 31, 21);
        badge(t?.artist || 'Appleby', artistFont, 98, 620, 37, 21);
      }

      uiCtx.textBaseline = 'middle';
      uiCtx.textAlign = 'left';
      uiCtx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      uiCtx.font = `600 18.5px ${S1.FONT_FAMILY}`;
      uiCtx.fillText(truncateText(uiCtx, t?.title || 'YOU', 178), 26, 605, 178);
      uiCtx.fillStyle = 'rgba(255, 255, 255, 0.64)';
      uiCtx.font = `400 12.5px ${S1.FONT_FAMILY}`;
      uiCtx.fillText(truncateText(uiCtx, t?.artist || 'Appleby', 178), 26, 630, 178);

      if (scheme1.getUiChromeGradientRgba) {
        uiCtx.globalCompositeOperation = 'source-atop';
        const grad = uiCtx.createLinearGradient(26, 0, 376, 0);
        grad.addColorStop(0.0, scheme1.getUiChromeGradientRgba(0.0, 0.80, 0.32, 178));
        grad.addColorStop(0.5, scheme1.getUiChromeGradientRgba(0.5, 0.80, 0.32, 178));
        grad.addColorStop(1.0, scheme1.getUiChromeGradientRgba(1.0, 0.80, 0.32, 178));
        uiCtx.fillStyle = grad;
        uiCtx.fillRect(0, 48, DESIGN_W, DESIGN_H - 48);
      }
      uiCtx.restore();
    }

    function renderLiveProgressAndTime(ctx, songTime, songDur) {
      const p = songDur > 0 ? clamp(songTime / songDur, 0, 1) : 0;
      const barX = 26.01;
      const barW = 349.34;
      const barY = 664.46;
      const dotMetrics = scheme1.getProgressBarDotMetrics?.(songTime, songDur || 1) || { x: barX, y: barY, ratio: p };
      const dotX = songDur > 0 ? dotMetrics.x : barX;
      const dotY = dotMetrics.y;

      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
      ctx.fillRect(barX, barY, barW, 2);

      if (p > 0.0005) {
        const pGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
        pGrad.addColorStop(0.0, scheme1.rgbaFromPalette?.(0.0, 0.92, 0.16) || 'rgba(130,190,255,0.92)');
        pGrad.addColorStop(0.5, scheme1.rgbaFromPalette?.(0.5, 0.95, 0.22) || 'rgba(160,210,255,0.95)');
        pGrad.addColorStop(1.0, scheme1.rgbaFromPalette?.(1.0, 0.92, 0.16) || 'rgba(130,190,255,0.92)');
        ctx.fillStyle = pGrad;
        ctx.fillRect(barX, barY, barW * p, 2);
      }

      const dotRgb = scheme1.samplePaletteRGB?.(p, 0.55) || [200, 232, 255];
      const glowRgb = scheme1.samplePaletteRGB?.(p, 0.10) || [130, 195, 255];
      ctx.shadowColor = `rgba(${glowRgb[0] | 0}, ${glowRgb[1] | 0}, ${glowRgb[2] | 0}, 0.85)`;
      ctx.shadowBlur = 8;
      ctx.fillStyle = `rgb(${dotRgb[0] | 0}, ${dotRgb[1] | 0}, ${dotRgb[2] | 0})`;
      ctx.beginPath();
      ctx.arc(dotX, dotY, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.font = `400 10px ${S1.FONT_FAMILY}`;
      ctx.fillStyle = scheme1.getUiChromeGradientRgba?.(0.5, 0.58, 0.34, 178) || 'rgba(255, 255, 255, 0.50)';
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.fillText(formatTime(songTime), 26, 690);
      ctx.textAlign = 'right';
      ctx.fillText(formatTime(songDur), 376, 690);
      ctx.restore();
    }

    function renderFrame(ts) {
      if (destroyed) return;
      rafId = requestAnimationFrame(renderFrame);
      const dt = clamp(lastTs ? (ts - lastTs) / 1000 : 1 / 60, 0.001, 0.05);
      lastTs = ts;
      animT += dt;

      const playing = !audio.paused && !audio.ended;
      const songDur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 196;
      const songTime = audio.currentTime || 0;

      const sig = analyzer.sample(playing, dt, animT, trackIndex, rain?.params?.sensitivity ?? 1.15);
      curSig = sig;

      if (rain) {
        rain.step(dt, {
          playing,
          energy: sig.energy,
          rms: sig.rms,
          beat: sig.beat,
          sectionLevel: sig.sectionLevel
        });
        rain.render();
      }

      if (!isSeeking && songDur > 0) {
        rangeInput.value = String(Math.round(clamp(songTime / songDur, 0, 1) * 1000));
      }

      const waveState = {
        centerX: 0.5,
        energy: isPlayingEnergy(playing, sig),
        beatStrength: Math.max(sig.beat || 0, sig.beatHold || 0),
        bands: null,
        isRealAudioDriven: Boolean(sig.liveAudio)
      };
      scheme1.stepSparks?.(dt, animT, waveState, playing, true);

      fxCtx.save();
      fxCtx.setTransform(UI_SCALE, 0, 0, UI_SCALE, 0, 0);
      fxCtx.clearRect(0, 0, DESIGN_W, DESIGN_H);
      const activeTrack = tracks[trackIndex];
      scheme1.render(fxCtx, {
        songTime,
        songDur,
        animT,
        sig,
        playing,
        uiTint: true,
        bottomWave: true,
        playheadEmit: true,
        showLyrics: Boolean(activeTrack?.lyrics?.length)
      });
      renderLiveProgressAndTime(fxCtx, songTime, songDur);
      fxCtx.restore();

      const glowBeat = playing ? clamp((sig.beatHold || 0) * 0.72 + (sig.energy || 0) * 0.36, 0, 1) : 0;
      updateStageGlow(glowBeat, false);
    }

    function isPlayingEnergy(playing, sig) {
      return playing ? Math.min(1.1, 0.5 + (sig.energy || 0) * 0.6) : 0.24;
    }

    prevBtn.addEventListener('click', prevTrack, { signal });
    playBtn.addEventListener('click', togglePlay, { signal });
    nextBtn.addEventListener('click', nextTrack, { signal });

    rangeInput.addEventListener('pointerdown', () => { isSeeking = true; }, { signal });
    rangeInput.addEventListener('pointerup', () => { isSeeking = false; }, { signal });
    rangeInput.addEventListener('input', () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      if (dur > 0) {
        audio.currentTime = (Number(rangeInput.value) / 1000) * dur;
      }
    }, { signal });

    audio.addEventListener('loadedmetadata', () => {
      const t = tracks[trackIndex];
      if (t?.lyrics?.length) {
        scheme1.buildLyricsTimeline?.(t.lyrics, Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 196);
      }
      emitState();
    }, { signal });
    audio.addEventListener('play', () => { updatePlayIcon(); emitState(); }, { signal });
    audio.addEventListener('pause', () => { updatePlayIcon(); emitState(); }, { signal });
    audio.addEventListener('ended', () => {
      if (tracks.length > 1) {
        selectTrack(trackIndex + 1, true);
      } else {
        audio.currentTime = 0;
        updatePlayIcon();
        emitState();
      }
    }, { signal });

    selectTrack(0, options.autoplay !== false);
    rain?.seedScene('drizzle');
    isReady = true;
    rafId = requestAnimationFrame(renderFrame);

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      cancelAnimationFrame(rafId);
      ac.abort();
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch (_) {}
      try {
        const gl = rainCanvas.getContext('webgl2');
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
      } catch (_) {}
      objectUrls.forEach((url) => {
        try { URL.revokeObjectURL(url); } catch (_) {}
      });
      objectUrls.clear();
      viewport.remove();
    }

    function getDebugState() {
      const t = tracks[trackIndex] || tracks[0];
      return {
        playing: !audio.paused && !audio.ended,
        muted: audio.muted,
        trackIndex,
        trackCount: tracks.length,
        title: t?.title || '',
        artist: t?.artist || '',
        hasLyrics: Boolean(t?.lyrics?.length),
        mood: currentMood,
        currentTime: +(audio.currentTime || 0).toFixed(2),
        duration: Number.isFinite(audio.duration) ? +audio.duration.toFixed(2) : 0,
        energy: +(curSig.energy || 0).toFixed(3),
        beat: +(curSig.beat || 0).toFixed(3),
        palette: currentPalette ? {
          primary: currentPalette.primaryHex,
          secondary: currentPalette.secondaryHex,
          warm: currentPalette.warmHex
        } : null,
        webglFailed,
        rainStats: rain?.getStats?.() || null
      };
    }

    return {
      destroy,
      play,
      pause,
      togglePlay,
      setMuted,
      toggleMute,
      prevTrack,
      nextTrack,
      loadAudioFiles,
      loadCoverFile,
      applyPresetMood,
      getDebugState
    };
  }

  globalThis.RainFireworksLiveStage = {
    mount,
    PRESET_MOODS
  };
})();
