'use strict';

let userStages = []; // [{id, title, imageUrl, emoji, isUser}]

// ─── Init ────────────────────────────────────────────────────────────────────
bindUpload();
bindStartButton();

// ─── 파일 업로드 ──────────────────────────────────────────────────────────────
function bindUpload() {
  const zone  = document.getElementById('upload-zone');
  const input = document.getElementById('img-input');

  zone.addEventListener('click',    () => input.click());
  zone.addEventListener('dragover', e  => { e.preventDefault(); zone.classList.add('drag-over'); });
  zone.addEventListener('dragleave',()  => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', e => {
    e.preventDefault(); zone.classList.remove('drag-over');
    handleFiles(Array.from(e.dataTransfer.files));
  });
  input.addEventListener('change', () => { handleFiles(Array.from(input.files)); input.value = ''; });

  document.getElementById('btn-clear-user').addEventListener('click', () => {
    userStages = [];
    renderUploaded();
  });
}

async function handleFiles(files) {
  const imgs = files.filter(f => f.type.startsWith('image/'));
  for (const file of imgs) {
    const dataUrl = await fileToResizedDataUrl(file, 1400);
    userStages.push({
      id:       'user_' + encodeURIComponent(file.name),
      title:    file.name.replace(/\.[^/.]+$/, ''),
      imageUrl: dataUrl,   // data: URL — file:// 환경에서도 동작
      emoji:    '🖼️',
      isUser:   true,
    });
    renderUploaded(); // 한 장씩 추가될 때마다 즉시 반영
  }
}

/**
 * FileReader로 파일을 읽고 Canvas에서 리사이즈 후 JPEG data URL 반환.
 * blob:null 문제 없이 file:// 환경에서도 동작.
 */
function fileToResizedDataUrl(file, maxWidth) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = e => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.round(img.width  * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        // PNG는 품질 옵션 없음, JPEG로 통일 (용량 절약)
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function renderUploaded() {
  const wrap   = document.getElementById('user-stages-wrap');
  const thumbs = document.getElementById('uploaded-thumbs');
  const label  = document.getElementById('user-count-label');

  if (!userStages.length) {
    wrap.style.display = 'none';
    return;
  }

  wrap.style.display = 'block';
  label.textContent  = `${userStages.length}장 선택됨`;

  thumbs.innerHTML = '';
  userStages.forEach((s, i) => {
    const el = document.createElement('div');
    el.className = 'uploaded-thumb';
    el.innerHTML = `
      <img src="${s.imageUrl}" alt="${escHtml(s.title)}" class="thumb-img"/>
      <span class="thumb-name">${escHtml(s.title)}</span>
      <button class="thumb-del" data-idx="${i}" title="삭제">✕</button>
    `;
    el.querySelector('.thumb-del').addEventListener('click', e => {
      e.stopPropagation();
      const idx = parseInt(e.currentTarget.dataset.idx, 10);
      URL.revokeObjectURL(userStages[idx].imageUrl);
      userStages.splice(idx, 1);
      renderUploaded();
    });
    thumbs.appendChild(el);
  });
}

// ─── 시작 버튼 ────────────────────────────────────────────────────────────────
function bindStartButton() {
  document.getElementById('btn-start').addEventListener('click', startGame);
}

function startGame() {
  // 스테이지 목록 결정: 사용자 사진 우선, 없으면 기본 스테이지
  let allStages;
  if (userStages.length > 0) {
    allStages = [...userStages];
  } else if (typeof STAGES !== 'undefined' && STAGES.length) {
    allStages = STAGES.map(s => ({
      id: s.id, title: s.title, imageUrl: s.image, emoji: s.emoji, isUser: false,
    }));
  } else {
    alert('사진을 업로드하거나 기본 이미지 파일을 jpg/ 폴더에 넣어주세요.');
    return;
  }

  sessionStorage.setItem('sd_stages', JSON.stringify(allStages));
  sessionStorage.setItem('sd_idx',    '0');

  window.location.href = 'game.html';
}

// ─── 유틸 ────────────────────────────────────────────────────────────────────
function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
