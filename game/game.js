'use strict';

function clamp(v) { return Math.max(0, Math.min(255, Math.round(v))); }


// ═══════════════════════════════════════════════════════════════════
//  ImageDiffer — 픽셀 수준 미세 변형으로 자연스러운 차이점 생성
// ═══════════════════════════════════════════════════════════════════
class ImageDiffer {
  constructor() {
    // 일반 틀린그림찾기 수준 고정 설정
    // modR: 차이 영역 반경(px), hitR: 클릭 판정 반경
    this.cfg = { modR: 30, hitR: 65 };
    this.differences = []; // [{cx, cy, found}]
  }

  async generate(src, maxW) {
    const img = await this._loadImage(src);

    const scale = Math.min(maxW / img.naturalWidth, 1);
    const W = Math.round(img.naturalWidth  * scale);
    const H = Math.round(img.naturalHeight * scale);

    const origCanvas = this._makeCanvas(W, H);
    const modCanvas  = this._makeCanvas(W, H);

    origCanvas.getContext('2d').drawImage(img, 0, 0, W, H);
    modCanvas.getContext('2d').drawImage(img, 0, 0, W, H);

    const modCtx    = modCanvas.getContext('2d');
    const positions = this._spreadPositions(3, W, H);

    positions.forEach(pos => {
      this._applyDiff(modCtx, pos.cx, pos.cy, W, H);
      this.differences.push({ cx: pos.cx, cy: pos.cy, found: false });
    });

    return { origCanvas, modCanvas };
  }

  // ── Private ──────────────────────────────────────────────────────

  _loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      // data: URL과 blob: URL은 same-origin이므로 crossOrigin 불필요
      // SVG 등 외부 파일을 HTTP 서버에서 로드할 때만 crossOrigin 설정
      const needsCORS = !src.startsWith('data:')
                     && !src.startsWith('blob:')
                     && window.location.protocol !== 'file:';
      if (needsCORS) img.crossOrigin = 'anonymous';
      img.onload  = () => resolve(img);
      img.onerror = () => reject(new Error(`이미지 로드 실패: ${src.slice(0, 60)}`));
      img.src = src;
    });
  }

  _makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  /** 3×2 격자 기반 균등 분산 배치 */
  _spreadPositions(count, W, H) {
    const r  = this.cfg.modR;
    const margin = r + 16;
    const cols = 3, rows = 2;
    const cellW = (W - margin * 2) / cols;
    const cellH = (H - margin * 2) / rows;

    const cells = [];
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++)
        cells.push({ row, col });

    // Fisher-Yates shuffle
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }

    return cells.slice(0, count).map(({ row, col }) => ({
      cx: Math.floor(margin + col * cellW + r + Math.random() * Math.max(0, cellW - r * 2)),
      cy: Math.floor(margin + row * cellH + r + Math.random() * Math.max(0, cellH - r * 2)),
    }));
  }

  /**
   * 오브젝트 제거 효과 — 주변 픽셀로 채워 마치 사물이 삭제된 것처럼 보입니다.
   *
   * 알고리즘 (간이 인페인팅):
   *  1. 원 바깥 링(r+3 ~ r+14)을 48개 각도로 샘플링해 "배경 팔레트" 구성
   *  2. 원 내부 각 픽셀을 해당 방향의 배경색으로 대체
   *  3. 경계 25%에서 원본과 자연스럽게 블렌딩 (딱딱한 테두리 제거)
   *
   * 결과: 창문·바퀴·간판·나무 등이 주변 벽/배경으로 자연스럽게 메워진 느낌.
   */
  _applyDiff(ctx, cx, cy, W, H) {
    const r   = this.cfg.modR;
    const pad = 16;
    const x0  = Math.max(0, cx - r - pad - 1);
    const y0  = Math.max(0, cy - r - pad - 1);
    const w   = Math.min((r + pad) * 2 + 2, W - x0);
    const h   = Math.min((r + pad) * 2 + 2, H - y0);
    const lx  = cx - x0;
    const ly  = cy - y0;

    try {
      const imgData = ctx.getImageData(x0, y0, w, h);
      const src     = new Uint8ClampedArray(imgData.data); // 원본 스냅샷
      const d       = imgData.data;

      // ── 단계 1: 바깥 링을 48개 방향으로 샘플링 ────────────────────
      const SLICES = 48;
      const ring   = new Array(SLICES);

      for (let i = 0; i < SLICES; i++) {
        const ang = (i / SLICES) * Math.PI * 2;
        let rr = 0, gg = 0, bb = 0, cnt = 0;
        // 링 두께: r+3 ~ r+14 (너무 가까우면 오브젝트 픽셀 포함 가능)
        for (let sr = r + 3; sr <= r + 14; sr += 1) {
          const sx = Math.round(lx + Math.cos(ang) * sr);
          const sy = Math.round(ly + Math.sin(ang) * sr);
          if (sx < 0 || sx >= w || sy < 0 || sy >= h) continue;
          const base = (sy * w + sx) * 4;
          rr += src[base]; gg += src[base + 1]; bb += src[base + 2]; cnt++;
        }
        ring[i] = cnt > 0 ? [rr / cnt, gg / cnt, bb / cnt] : null;
      }

      // 링에 null 슬라이스가 있으면 인접 값으로 채움
      for (let i = 0; i < SLICES; i++) {
        if (!ring[i]) ring[i] = ring[(i + 1) % SLICES] || ring[(i - 1 + SLICES) % SLICES] || [128, 128, 128];
      }

      // ── 단계 2: 원 내부 픽셀을 링 색으로 대체 ────────────────────
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          const dist = Math.hypot(px - lx, py - ly);
          if (dist >= r) continue;

          // 이 픽셀의 방향에 해당하는 링 색 (각도 보간)
          const ang  = Math.atan2(py - ly, px - lx);
          const sf   = ((ang + Math.PI) / (Math.PI * 2)) * SLICES;
          const s0   = Math.floor(sf) % SLICES;
          const s1   = (s0 + 1) % SLICES;
          const frac = sf - Math.floor(sf);
          const c0   = ring[s0], c1 = ring[s1];
          const nr   = c0[0] * (1 - frac) + c1[0] * frac;
          const ng   = c0[1] * (1 - frac) + c1[1] * frac;
          const nb   = c0[2] * (1 - frac) + c1[2] * frac;

          // 경계 25% 구간에서 원본과 블렌딩 → 딱딱한 테두리 없애기
          const t     = dist / r;
          const blend = t < 0.75 ? 1.0 : Math.pow(1 - (t - 0.75) / 0.25, 2.0);

          const base  = (py * w + px) * 4;
          d[base]     = clamp(src[base]     + (nr - src[base])     * blend);
          d[base + 1] = clamp(src[base + 1] + (ng - src[base + 1]) * blend);
          d[base + 2] = clamp(src[base + 2] + (nb - src[base + 2]) * blend);
        }
      }

      ctx.putImageData(imgData, x0, y0);
    } catch {
      this._fallback(ctx, cx, cy);
    }
  }

  /** 폴백: file:// + SVG 환경에서 getImageData 실패 시 흐린 반투명 패치 */
  _fallback(ctx, cx, cy) {
    const r    = this.cfg.modR;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0,   'rgba(180,180,180,0.55)');
    grad.addColorStop(0.7, 'rgba(180,180,180,0.20)');
    grad.addColorStop(1,   'rgba(180,180,180,0)');
    ctx.save();
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}


// ═══════════════════════════════════════════════════════════════════
//  GameEngine — 클릭 판정 / 힌트
// ═══════════════════════════════════════════════════════════════════
class GameEngine {
  constructor(differences) {
    this.differences = differences;
    this.cfg       = { hitR: 65, hints: 2 };
    this.hintsLeft = this.cfg.hints;
    this._timer    = null;
  }

  startTimer() {}  // 타이머 없음
  stopTimer()  { clearInterval(this._timer); }
  getRemaining() { return Infinity; }

  checkClick(x, y) {
    let bestIdx = -1, bestDist = Infinity;
    this.differences.forEach((d, i) => {
      if (d.found) return;
      const dist = Math.hypot(x - d.cx, y - d.cy);
      if (dist < bestDist) { bestDist = dist; bestIdx = i; }
    });

    if (bestIdx >= 0 && bestDist <= this.cfg.hitR) {
      this.differences[bestIdx].found = true;
      return { hit: true, idx: bestIdx };
    }
    return { hit: false, idx: -1 };
  }

  useHint() {
    if (this.hintsLeft <= 0) return null;
    this.hintsLeft--;
    return this.differences.find(d => !d.found) || null;
  }

  isComplete() { return this.differences.every(d => d.found); }
}


// ═══════════════════════════════════════════════════════════════════
//  Renderer — 캔버스 렌더링 & 마커 애니메이션
// ═══════════════════════════════════════════════════════════════════
class Renderer {
  constructor(origCanvas, modCanvas, c1, c2) {
    this.src1 = origCanvas; this.src2 = modCanvas;
    this.c1 = c1; this.c2 = c2;
    this.x1 = c1.getContext('2d'); this.x2 = c2.getContext('2d');
    this._markers = []; this._hints = [];
    this._raf = null; this._running = false;
  }

  init() {
    this.c1.width = this.src1.width;  this.c1.height = this.src1.height;
    this.c2.width = this.src2.width;  this.c2.height = this.src2.height;
    this.x1.drawImage(this.src1, 0, 0);
    this.x2.drawImage(this.src2, 0, 0);
    this._running = true;
    this._loop();
  }

  addFound(cx, cy) { this._markers.push({ cx, cy, type: 'found', age: 0 }); }
  addWrong(cx, cy) { this._markers.push({ cx, cy, type: 'wrong', age: 0 }); }
  addHint(cx, cy)  { this._hints.push({ cx, cy, age: 0 }); }
  destroy()        { this._running = false; if (this._raf) cancelAnimationFrame(this._raf); }

  _loop() {
    if (!this._running) return;
    this.x1.drawImage(this.src1, 0, 0);
    this.x2.drawImage(this.src2, 0, 0);
    this._drawHints();
    this._drawMarkers();
    this._raf = requestAnimationFrame(() => this._loop());
  }

  _drawMarkers() {
    this._markers = this._markers.filter(m => {
      m.age++;
      if (m.type === 'wrong' && m.age > 48) return false;
      [this.x1, this.x2].forEach(ctx => {
        ctx.save();
        m.type === 'found' ? this._found(ctx, m.cx, m.cy, m.age) : this._wrong(ctx, m.cx, m.cy, m.age);
        ctx.restore();
      });
      return true;
    });
  }

  _found(ctx, cx, cy, age) {
    const t     = Math.min(age / 16, 1);
    const pulse = 1 + 0.1 * Math.sin(age * 0.2);
    const r     = 24 * t * pulse;

    ctx.strokeStyle = '#56D364'; ctx.lineWidth = 3; ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();

    ctx.globalAlpha = 0.15 * t; ctx.fillStyle = '#56D364';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();

    if (t > 0.8) {
      ctx.globalAlpha = t; ctx.strokeStyle = '#56D364';
      ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy); ctx.lineTo(cx - 2, cy + 7); ctx.lineTo(cx + 11, cy - 8);
      ctx.stroke();
    }
  }

  _wrong(ctx, cx, cy, age) {
    const alpha = Math.max(0, 1 - age / 48);
    ctx.globalAlpha = alpha; ctx.strokeStyle = '#F85149';
    ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 12); ctx.lineTo(cx + 12, cy + 12);
    ctx.moveTo(cx + 12, cy - 12); ctx.lineTo(cx - 12, cy + 12);
    ctx.stroke();
  }

  _drawHints() {
    this._hints = this._hints.filter(h => {
      h.age++;
      if (h.age > 90) return false;
      if (Math.sin(h.age * 0.28) > 0) {
        [this.x1, this.x2].forEach(ctx => {
          ctx.save();
          ctx.globalAlpha = 0.85; ctx.strokeStyle = '#E3B341';
          ctx.lineWidth = 4; ctx.setLineDash([9, 5]);
          ctx.beginPath(); ctx.arc(h.cx, h.cy, 36, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        });
      }
      return true;
    });
  }
}


// ═══════════════════════════════════════════════════════════════════
//  Bootstrap — sessionStorage에서 스테이지 정보 읽어 게임 시작
// ═══════════════════════════════════════════════════════════════════
(function bootstrap() {
  // 홈에서 저장한 데이터 읽기
  let allStages, stageIdx;
  try {
    allStages = JSON.parse(sessionStorage.getItem('sd_stages') || 'null');
    stageIdx  = parseInt(sessionStorage.getItem('sd_idx') || '0', 10);
  } catch {}

  // sessionStorage가 없으면 stages.js 폴백
  if (!allStages || !allStages[stageIdx]) {
    if (typeof STAGES !== 'undefined' && STAGES.length) {
      allStages = STAGES.map(s => ({
        id: s.id, title: s.title, imageUrl: s.image, emoji: s.emoji, isUser: false,
      }));
      stageIdx = 0;
    } else {
      document.getElementById('loading-overlay').innerHTML =
        '<p style="color:#F85149;padding:20px">스테이지 정보가 없습니다.<br><a href="index.html" style="color:#79C0FF">홈으로 돌아가기</a></p>';
      return;
    }
  }

  const stageData = allStages[stageIdx];

  // ── DOM refs ────────────────────────────────────────────────────
  const loadingOverlay  = document.getElementById('loading-overlay');
  const canvas1         = document.getElementById('canvas1');
  const canvas2         = document.getElementById('canvas2');
  const hudHint         = document.getElementById('hud-hint');
  const hintBtn         = document.getElementById('hint-btn');
  const foundDotsWrap   = document.getElementById('found-dots');
  const hudStageName    = document.getElementById('hud-stage-name');
  const clearOverlay    = document.getElementById('overlay-clear');
  const gameoverOverlay = document.getElementById('overlay-gameover');

  // HUD 초기화
  hudStageName.textContent = `${stageData.emoji} ${stageData.title}`;

  // found dots (3개)
  foundDotsWrap.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const d = document.createElement('div');
    d.className = 'found-dot'; d.id = `dot-${i}`;
    foundDotsWrap.appendChild(d);
  }

  let engine, renderer, gameOver = false, foundCount = 0;

  // ── Load image & start ──────────────────────────────────────────
  const differ = new ImageDiffer();
  const maxW   = Math.max(300, Math.min(Math.floor(window.innerWidth / 2 - 40), 640));

  differ.generate(stageData.imageUrl, maxW)
    .then(({ origCanvas, modCanvas }) => {
      loadingOverlay.style.display = 'none';

      engine   = new GameEngine(differ.differences);
      renderer = new Renderer(origCanvas, modCanvas, canvas1, canvas2);
      renderer.init();

      hudHint.textContent = engine.hintsLeft;
      hintBtn.disabled    = false;
    })
    .catch(err => {
      loadingOverlay.style.display = 'none';
      const msg = stageData.isUser
        ? `이미지 로드 실패: ${err.message}`
        : `이미지 로드 실패: ${err.message}\n\n기본 스테이지는 로컬 서버 실행이 필요합니다.\n터미널에서: python -m http.server 8080`;
      alert(msg);
    });

  // ── 캔버스 클릭 ─────────────────────────────────────────────────
  [canvas1, canvas2].forEach(cv => {
    cv.addEventListener('click', e => {
      if (gameOver || !engine) return;
      const { x, y } = cvCoords(cv, e);
      const result = engine.checkClick(x, y);

      if (result.hit) {
        const d = differ.differences[result.idx];
        renderer.addFound(d.cx, d.cy);
        document.getElementById(`dot-${foundCount}`)?.classList.add('found');
        foundCount++;
        updateFoundHud(foundCount);
        if (engine.isComplete()) {
          engine.stopTimer();
          setTimeout(() => triggerClear(stageData.id), 500);
        }
      } else {
        renderer.addWrong(x, y);
      }
    });
  });

  // ── 힌트 ────────────────────────────────────────────────────────
  hintBtn.addEventListener('click', () => {
    if (!engine) return;
    const d = engine.useHint();
    if (!d) return;
    renderer.addHint(d.cx, d.cy);
    hudHint.textContent = Math.max(0, engine.hintsLeft);
    if (engine.hintsLeft <= 0) hintBtn.disabled = true;
  });

  // ── 클리어 ──────────────────────────────────────────────────────
  function triggerClear(stageId) {
    gameOver = true; renderer.destroy();
    document.getElementById('clear-found').textContent = '3 / 3';
    clearOverlay.classList.add('show');
  }

  // ── 게임오버 (시간 제한 없으므로 실질적으로 호출 안 됨) ────────
  function triggerGameOver() {
    gameOver = true; engine.stopTimer(); renderer.destroy();
    document.getElementById('gameover-found').textContent = `${foundCount} / 3`;
    gameoverOverlay.classList.add('show');
  }

  // ── 오버레이 버튼들 ─────────────────────────────────────────────
  document.getElementById('btn-next').addEventListener('click', () => {
    const next = stageIdx + 1;
    if (next < allStages.length) {
      sessionStorage.setItem('sd_idx', next);
      window.location.href = 'game.html';
    } else {
      window.location.href = 'index.html';
    }
  });

  document.getElementById('btn-replay-clear').addEventListener('click', () => window.location.reload());
  document.getElementById('btn-home-clear').addEventListener('click',   () => { window.location.href = 'index.html'; });
  document.getElementById('btn-retry').addEventListener('click',        () => window.location.reload());
  document.getElementById('btn-home-gameover').addEventListener('click',() => { window.location.href = 'index.html'; });

  document.getElementById('btn-back').addEventListener('click', () => {
    if (engine) engine.stopTimer();
    if (renderer) renderer.destroy();
    window.location.href = 'index.html';
  });

  // ── 유틸 ────────────────────────────────────────────────────────
  function cvCoords(cv, e) {
    const rect = cv.getBoundingClientRect();
    return {
      x: Math.round((e.clientX - rect.left)  * (cv.width  / rect.width)),
      y: Math.round((e.clientY - rect.top)   * (cv.height / rect.height)),
    };
  }

  function updateFoundHud(count) {
    const el = document.getElementById('hud-found');
    if (el) el.textContent = `${count}/3`;
  }
})();
