# 틀린그림찾기 게임

가족·학생을 위한 순수 HTML/CSS/JS 틀린그림찾기 웹 게임입니다.
외부 API, 서버, 빌드 도구 없이 브라우저에서 바로 실행됩니다.

## 실행 방법

이미지를 Canvas에 그리는 특성상 **로컬 HTTP 서버**로 실행해야 합니다.

```powershell
# faceOX 폴더에서 실행
cd c:\Users\user\Desktop\faceOX
python -m http.server 8080
```

브라우저에서 열기: `http://localhost:8080/game/`

## 이미지 추가 방법

1. `jpg/` 폴더에 이미지 파일 추가 (.jpg, .png, .svg 모두 가능)
2. `game/stages.js` 파일에 항목 추가:

```javascript
{ id: 4, title: '새 스테이지', description: '설명', image: '../jpg/내이미지.jpg', emoji: '🖼️' }
```

## 파일 구조

```
faceOX/
├── jpg/                # 이미지 원본 폴더
│   ├── stage01.svg
│   ├── stage02.svg
│   └── stage03.svg
└── game/               # 게임 파일
    ├── index.html      # 홈 화면
    ├── game.html       # 게임 화면
    ├── style.css       # 스타일
    ├── app.js          # 홈 로직
    ├── game.js         # 게임 엔진 (ImageDiffer, GameEngine, Renderer)
    └── stages.js       # 스테이지 목록 (사용자 편집)
```

## 난이도별 설정

| 난이도 | 차이점 크기 | 제한시간 | 힌트 | 오답 감점 |
|--------|------------|---------|------|----------|
| 쉬움   | 크게(68px) | 없음    | 3회  | 5점      |
| 보통   | 보통(50px) | 3분     | 1회  | 10점     |
| 어려움 | 작게(34px) | 2분     | 없음 | 15점     |
