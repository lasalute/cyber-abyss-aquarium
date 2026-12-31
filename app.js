/* ==========================================================================
   AbyssGlow · 主控制与渲染引擎 (app.js)
   小科普：
   这个文件就像整座水族箱的“总导演”：
   1. 用一个叫 config 的对象保存所有可调节的魔法参数（上帝模式改的就是它！）
   2. 每一秒循环大约 60 次（requestAnimationFrame），先画深海背景，再画鱼和水母
   3. 监听你的点击、拖动和键盘快捷键，让整个世界实时回应你
   ========================================================================== */

(function () {
  "use strict";

  const C = window.AbyssCreatures;
  const audio = new window.AbyssAudio();

  // 检查用户是否在系统里开启了「减少动态效果」
  const prefersReducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // =========================================================================
  // 核心可调参数（上帝模式里的滑块，改的就是下面这 6 行真实变量！）
  // =========================================================================
  const DEFAULT_CONFIG = {
    currentSpeed: 1.0,
    jellyPulse: 1.0,
    glowIntensity: 1.2,
    timeScale: 1.0,
    cursorAttract: 0.6,
    rainbowMode: false
  };

  const config = Object.assign({}, DEFAULT_CONFIG);

  // 随机奇遇配方预设
  const PRESETS = [
    {
      name: "电影慢动作极光",
      weather: "aurora",
      values: { currentSpeed: 0.4, jellyPulse: 0.7, glowIntensity: 1.6, timeScale: 0.3, cursorAttract: 1.1, rainbowMode: false }
    },
    {
      name: "赛博深海迪厅",
      weather: "starfall",
      values: { currentSpeed: 1.7, jellyPulse: 1.9, glowIntensity: 2.0, timeScale: 1.35, cursorAttract: 1.4, rainbowMode: true }
    },
    {
      name: "狂风暴雨逃亡",
      weather: "storm",
      values: { currentSpeed: 2.4, jellyPulse: 1.8, glowIntensity: 1.5, timeScale: 1.4, cursorAttract: -0.9, rainbowMode: false }
    },
    {
      name: "午夜禅意琥珀",
      weather: "midnight",
      values: { currentSpeed: 0.1, jellyPulse: 0.5, glowIntensity: 0.9, timeScale: 0.45, cursorAttract: 0.2, rainbowMode: false }
    }
  ];

  // 4 种天气的深海配色
  const WEATHER_THEMES = {
    aurora: {
      label: "极光",
      skyTop: [4, 15, 36],
      skyBottom: [8, 42, 66],
      waterTop: [7, 46, 74],
      waterMid: [4, 22, 46],
      waterBottom: [2, 8, 22],
      rayColor: [77, 243, 216]
    },
    storm: {
      label: "暴雨",
      skyTop: [5, 11, 26],
      skyBottom: [14, 28, 52],
      waterTop: [12, 34, 62],
      waterMid: [4, 18, 38],
      waterBottom: [2, 7, 18],
      rayColor: [110, 198, 255]
    },
    starfall: {
      label: "星河",
      skyTop: [10, 8, 30],
      skyBottom: [24, 20, 62],
      waterTop: [22, 22, 68],
      waterMid: [10, 14, 42],
      waterBottom: [3, 6, 20],
      rayColor: [197, 155, 255]
    },
    midnight: {
      label: "午夜",
      skyTop: [2, 6, 16],
      skyBottom: [5, 15, 32],
      waterTop: [5, 19, 38],
      waterMid: [3, 10, 24],
      waterBottom: [1, 4, 12],
      rayColor: [70, 200, 255]
    }
  };

  // DOM 引用
  const canvas = document.getElementById("aquarium");
  const ctx = canvas.getContext("2d");
  const rootEl = document.documentElement;
  const statJelly = document.getElementById("stat-jelly");
  const statFish = document.getElementById("stat-fish");
  const statFed = document.getElementById("stat-fed");
  const hintToast = document.getElementById("hint-toast");
  const questToastContainer = document.getElementById("quest-toast-container");
  const questBadge = document.getElementById("quest-badge");

  const btnSound = document.getElementById("btn-sound");
  const btnSnapshot = document.getElementById("btn-snapshot");
  const btnZen = document.getElementById("btn-zen");
  const btnZenExit = document.getElementById("btn-zen-exit");
  const btnGod = document.getElementById("btn-god");
  const btnCloseGod = document.getElementById("btn-close-god");
  const godDrawer = document.getElementById("god-drawer");
  const btnQuickSpawn = document.getElementById("btn-quick-spawn");

  const sliderCurrent = document.getElementById("slider-current");
  const sliderPulse = document.getElementById("slider-pulse");
  const sliderGlow = document.getElementById("slider-glow");
  const sliderTime = document.getElementById("slider-time");
  const sliderAttract = document.getElementById("slider-attract");
  const toggleRainbow = document.getElementById("toggle-rainbow");

  const valCurrent = document.getElementById("val-current");
  const valPulse = document.getElementById("val-pulse");
  const valGlow = document.getElementById("val-glow");
  const valTime = document.getElementById("val-time");
  const valAttract = document.getElementById("val-attract");

  const codeCurrent = document.getElementById("code-current");
  const codePulse = document.getElementById("code-pulse");
  const codeGlow = document.getElementById("code-glow");
  const codeTime = document.getElementById("code-time");
  const codeAttract = document.getElementById("code-attract");
  const codeRainbow = document.getElementById("code-rainbow");

  const btnPreset = document.getElementById("btn-preset");
  const btnReset = document.getElementById("btn-reset");
  const btnMiracle = document.getElementById("btn-miracle");
  const presetNameEl = document.getElementById("preset-name");

  const snapshotDialog = document.getElementById("snapshot-dialog");
  const snapshotImg = document.getElementById("snapshot-img");
  const btnDownloadSnapshot = document.getElementById("btn-download-snapshot");
  const btnCloseSnapshot = document.getElementById("btn-close-snapshot");
  const btnSnapshotDone = document.getElementById("btn-snapshot-done");

  // 读取本地存档（累计投喂数、上次天气与小任务状态）
  function loadState() {
    try {
      const raw = localStorage.getItem("abyssglow_state_v1");
      if (raw) return JSON.parse(raw);
    } catch (_) {
      // 忽略隐私模式下 localStorage 不可用
    }
    return {};
  }

  const saved = loadState();
  let currentWeather = WEATHER_THEMES[saved.weather] ? saved.weather : "aurora";
  let pointerMode = "feed";
  let totalFed = typeof saved.totalFed === "number" ? saved.totalFed : 0;
  let sessionFeedCount = 0;
  let hasInteracted = false;
  let presetIndex = 0;

  const quests = {
    feed: Boolean(saved.quests && saved.quests.feed),
    storm: Boolean(saved.quests && saved.quests.storm),
    slowmo: Boolean(saved.quests && saved.quests.slowmo)
  };

  function saveState() {
    try {
      localStorage.setItem(
        "abyssglow_state_v1",
        JSON.stringify({ weather: currentWeather, totalFed, quests })
      );
    } catch (_) {}
  }

  // 渲染用的动态配色（切换天气时会平滑过渡，不会一闪突变）
  const activePalette = JSON.parse(JSON.stringify(WEATHER_THEMES[currentWeather]));
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function lerpRGB(cur, target, t) {
    cur[0] = lerp(cur[0], target[0], t);
    cur[1] = lerp(cur[1], target[1], t);
    cur[2] = lerp(cur[2], target[2], t);
  }
  function rgbStr(arr, alpha) {
    return alpha === undefined
      ? `rgb(${arr[0] | 0}, ${arr[1] | 0}, ${arr[2] | 0})`
      : `rgba(${arr[0] | 0}, ${arr[1] | 0}, ${arr[2] | 0}, ${alpha})`;
  }

  // 舞台尺寸与生态系统数组
  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  let jellies = [];
  let fishList = [];
  let rays = [];
  let kelps = [];
  let foods = [];
  let ripples = [];
  let sparkles = [];
  let bubbles = [];
  let rainDrops = [];
  let splashes = [];
  let shootingStars = [];
  let stars = [];
  let plankton = [];
  let swirls = [];
  let wakeTrail = [];

  // 闪电与流星计时器
  let lightningAlpha = 0;
  let nextLightning = 5 + Math.random() * 6;
  let nextStar = 2 + Math.random() * 4;

  // 指针状态
  const pointer = {
    active: false,
    down: false,
    x: width * 0.5,
    y: height * 0.5,
    lastX: width * 0.5,
    lastY: height * 0.5,
    lastEmit: 0
  };

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 重新分布星空与雨滴，确保大屏小屏都铺满
    initStarsAndRain();

    // 防止窗口变小后生物跑到屏幕外面
    jellies.forEach((j) => {
      j.x = Math.min(Math.max(40, j.x), Math.max(80, width - 40));
      j.y = Math.min(Math.max(height * 0.2, j.y), Math.max(height * 0.3, height - 60));
    });
  }

  function initStarsAndRain() {
    stars = [];
    for (let i = 0; i < 64; i++) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height * 0.145,
        r: 0.6 + Math.random() * 1.5,
        phase: Math.random() * Math.PI * 2
      });
    }
    rainDrops = [];
    const surfaceY = height * 0.14;
    for (let i = 0; i < 110; i++) {
      rainDrops.push(new C.RainDrop(width, surfaceY));
    }
  }

  function initEcosystem() {
    jellies = [];
    const initialCount = 7;
    for (let i = 0; i < initialCount; i++) {
      const x = width * (0.14 + (i / Math.max(1, initialCount - 1)) * 0.72) + (Math.random() - 0.5) * 40;
      const y = height * (0.28 + Math.random() * 0.42);
      jellies.push(new C.Jellyfish(x, y, 27 + Math.random() * 21, i));
    }

    fishList = [];
    for (let i = 0; i < 16; i++) {
      fishList.push(new C.NeonFish(Math.random() * width, height * (0.28 + Math.random() * 0.48)));
    }

    rays = [
      new C.MantaRay(width, height, 1),
      new C.MantaRay(width, height, -1)
    ];

    kelps = [];
    for (let i = 0; i < 14; i++) {
      kelps.push(
        new C.KelpStrand(
          0.03 + (i / 13) * 0.94 + (Math.random() - 0.5) * 0.025,
          68 + Math.random() * 115,
          165 + Math.random() * 90
        )
      );
    }

    bubbles = [];
    for (let i = 0; i < 28; i++) {
      bubbles.push(new C.Bubble(Math.random() * width, height * (0.2 + Math.random() * 0.8)));
    }

    plankton = [];
    for (let i = 0; i < 54; i++) {
      plankton.push({
        x: Math.random() * width,
        y: height * (0.14 + Math.random() * 0.84),
        r: 1.0 + Math.random() * 2.6,
        hue: Math.random() < 0.65 ? 185 : 275,
        phase: Math.random() * Math.PI * 2,
        vx: (Math.random() - 0.5) * 10,
        vy: -2 - Math.random() * 8
      });
    }

    updateStats();
  }

  function updateStats() {
    const aliveJellies = jellies.filter((j) => !j.leaving).length;
    statJelly.textContent = aliveJellies;
    statFish.textContent = fishList.length;
    statFed.textContent = totalFed;
  }

  // 小任务进度更新与提示
  function showQuestToast(text) {
    const el = document.createElement("div");
    el.className = "quest-toast";
    el.textContent = text;
    questToastContainer.appendChild(el);
    setTimeout(() => el.remove(), 3700);
  }

  function renderQuests() {
    const items = [
      { id: "quest-feed", done: quests.feed },
      { id: "quest-storm", done: quests.storm },
      { id: "quest-slowmo", done: quests.slowmo }
    ];
    let remaining = 0;
    items.forEach((item) => {
      const li = document.getElementById(item.id);
      if (!li) return;
      li.classList.toggle("done", item.done);
      const check = li.querySelector(".quest-check");
      if (check) check.textContent = item.done ? "✓" : "○";
      if (!item.done) remaining++;
    });

    const countEl = document.getElementById("quest-feed-count");
    if (countEl) {
      countEl.textContent = quests.feed ? "5" : Math.min(5, sessionFeedCount);
    }

    questBadge.textContent = remaining === 0 ? "✓" : String(remaining);
    questBadge.classList.toggle("all-done", remaining === 0);
  }

  function completeQuest(key, message) {
    if (quests[key]) return;
    quests[key] = true;
    saveState();
    renderQuests();
    showQuestToast(message);
    audio.playQuestDone();
  }

  // 互动行为：投喂 / 搅水 / 召唤
  function hideHint() {
    if (!hasInteracted) {
      hasInteracted = true;
      hintToast.classList.add("fade-out");
    }
  }

  function feedAt(x, y, burstCount) {
    const count = burstCount || 3;
    for (let i = 0; i < count; i++) {
      if (foods.length > 90) foods.shift();
      foods.push(
        new C.FoodOrb(x + (Math.random() - 0.5) * 26, y + (Math.random() - 0.5) * 18)
      );
    }
    ripples.push(new C.Ripple(x, y, 185, 78));
    if (ripples.length > 26) ripples.shift();

    totalFed += count;
    sessionFeedCount += 1;
    updateStats();
    saveState();
    audio.playFeed(Math.max(0, Math.min(1, y / height)));

    if (!quests.feed && (sessionFeedCount >= 5 || totalFed >= 5)) {
      completeQuest("feed", "🎉 小任务达成：水母吃饱后开始更亮啦！");
    } else {
      renderQuests();
    }
  }

  function spawnJellyAt(x, y) {
    const alive = jellies.filter((j) => !j.leaving);
    if (alive.length >= 22) {
      // 超过 22 只时让最早那只优雅淡出，保证画面永远 60fps 丝滑
      alive[0].leaving = true;
    }
    const clampedY = Math.max(height * 0.2, Math.min(height - 90, y));
    const j = new C.Jellyfish(x, clampedY, 22 + Math.random() * 24);
    jellies.push(j);
    ripples.push(new C.Ripple(x, clampedY, j.palette.hue, 110));
    for (let i = 0; i < 16; i++) {
      sparkles.push(new C.SparkleParticle(x, clampedY, j.palette.hue));
    }
    updateStats();
    audio.playSpawn();
  }

  function addSwirl(x, y, vx, vy) {
    swirls.push({ x, y, vx, vy, radius: 130, life: 0.45 });
    if (swirls.length > 18) swirls.shift();
    wakeTrail.push({ x, y, life: 0.75 });
    if (wakeTrail.length > 36) wakeTrail.shift();
    audio.playSwirl();
  }

  // 天气切换
  function setWeather(weather, silent) {
    if (!WEATHER_THEMES[weather]) return;
    currentWeather = weather;
    rootEl.setAttribute("data-weather", weather);
    document.querySelectorAll("[data-weather]").forEach((btn) => {
      if (btn.tagName === "BUTTON") {
        btn.setAttribute("aria-pressed", btn.dataset.weather === weather ? "true" : "false");
      }
    });
    audio.setWeather(weather);
    saveState();

    if (!silent && weather === "storm" && !quests.storm) {
      completeQuest("storm", "⛈️ 小任务达成：欢迎来到赛博暴雨夜！");
    }
  }

  function setPointerMode(mode) {
    pointerMode = mode;
    canvas.setAttribute("data-mode", mode);
    document.querySelectorAll("[data-mode]").forEach((btn) => {
      if (btn.tagName === "BUTTON") {
        btn.setAttribute("aria-pressed", btn.dataset.mode === mode ? "true" : "false");
      }
    });
  }

  // 同步上帝模式 UI 与实时 1 行代码展示
  function syncGodUI() {
    sliderCurrent.value = config.currentSpeed;
    sliderPulse.value = config.jellyPulse;
    sliderGlow.value = config.glowIntensity;
    sliderTime.value = config.timeScale;
    sliderAttract.value = config.cursorAttract;
    toggleRainbow.checked = config.rainbowMode;

    const fmt1 = (n) => Number(n).toFixed(1);
    const fmt2 = (n) => Number(n).toFixed(2);

    valCurrent.textContent = fmt1(config.currentSpeed);
    valPulse.textContent = fmt1(config.jellyPulse);
    valGlow.textContent = fmt1(config.glowIntensity);
    valTime.textContent = fmt2(config.timeScale);
    valAttract.textContent = fmt1(config.cursorAttract);

    codeCurrent.textContent = fmt1(config.currentSpeed);
    codePulse.textContent = fmt1(config.jellyPulse);
    codeGlow.textContent = fmt1(config.glowIntensity);
    codeTime.textContent = fmt2(config.timeScale);
    codeAttract.textContent = fmt1(config.cursorAttract);
    codeRainbow.textContent = config.rainbowMode ? "true" : "false";

    if (config.timeScale <= 0.4 && !quests.slowmo) {
      completeQuest("slowmo", "⏳ 小任务达成：你解锁了电影慢镜头深海！");
    }
  }

  function toggleGodDrawer(forceOpen) {
    const isHidden = godDrawer.hasAttribute("hidden");
    const shouldOpen = typeof forceOpen === "boolean" ? forceOpen : isHidden;
    if (shouldOpen) {
      godDrawer.removeAttribute("hidden");
      btnGod.setAttribute("aria-expanded", "true");
    } else {
      godDrawer.setAttribute("hidden", "");
      btnGod.setAttribute("aria-expanded", "false");
    }
  }

  function toggleZenMode(forceZen) {
    const next = typeof forceZen === "boolean" ? forceZen : !document.body.classList.contains("zen-mode");
    document.body.classList.toggle("zen-mode", next);
    btnZen.setAttribute("aria-pressed", next ? "true" : "false");
    btnZenExit.hidden = !next;
    if (next) toggleGodDrawer(false);
  }

  // 生成并打开「深海明信片」留念弹窗
  function openSnapshot() {
    hideHint();
    const out = document.createElement("canvas");
    const targetW = 1280;
    const targetH = Math.round(targetW * (height / Math.max(1, width)));
    out.width = targetW;
    out.height = Math.min(900, Math.max(540, targetH));
    const octx = out.getContext("2d");

    // 按 cover 模式把当前深海画面裁切绘制到明信片里
    const scale = Math.max(out.width / canvas.width, out.height / canvas.height);
    const dw = canvas.width * scale;
    const dh = canvas.height * scale;
    octx.drawImage(canvas, (out.width - dw) * 0.5, (out.height - dh) * 0.5, dw, dh);

    // 底部柔和暗角，让文字清晰优雅
    const shade = octx.createLinearGradient(0, out.height - 140, 0, out.height);
    shade.addColorStop(0, "rgba(2, 8, 22, 0)");
    shade.addColorStop(1, "rgba(2, 8, 22, 0.72)");
    octx.fillStyle = shade;
    octx.fillRect(0, out.height - 140, out.width, 140);

    // 左下角精致玻璃签名卡
    const now = new Date();
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const weatherLabel = WEATHER_THEMES[currentWeather].label;

    octx.fillStyle = "rgba(255, 255, 255, 0.94)";
    octx.font = '700 28px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    octx.fillText("AbyssGlow · 赛博深海水族箱", 36, out.height - 58);

    octx.fillStyle = "rgba(180, 232, 255, 0.85)";
    octx.font = '500 18px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    octx.fillText(
      `天气：${weatherLabel}  ·  水母 ${jellies.filter((j) => !j.leaving).length} 只  ·  已投喂 ${totalFed} 颗  ·  ${dateStr}`,
      36,
      out.height - 28
    );

    octx.textAlign = "right";
    octx.fillStyle = "rgba(195, 238, 255, 0.68)";
    octx.font = '500 16px ui-monospace, Consolas, monospace';
    octx.fillText("lasalute.github.io/cyber-abyss-aquarium", out.width - 36, out.height - 28);

    const dataUrl = out.toDataURL("image/png");
    snapshotImg.src = dataUrl;
    btnDownloadSnapshot.href = dataUrl;
    btnDownloadSnapshot.download = `AbyssGlow-${currentWeather}-${dateStr}.png`;

    if (typeof snapshotDialog.showModal === "function") {
      snapshotDialog.showModal();
    } else {
      snapshotDialog.setAttribute("open", "");
    }
  }

  function closeSnapshot() {
    if (typeof snapshotDialog.close === "function" && snapshotDialog.open) {
      snapshotDialog.close();
    } else {
      snapshotDialog.removeAttribute("open");
    }
  }

  // =========================================================================
  // 画面渲染管线：从远到近一层层画出沉浸深海
  // =========================================================================
  function drawSkyAndWaterBackground(time) {
    const surfaceY = height * 0.14;

    // 1. 顶部天空（极光 / 暴风雨夜 / 星河 / 午夜）
    const skyGrad = ctx.createLinearGradient(0, 0, 0, surfaceY + 26);
    skyGrad.addColorStop(0, rgbStr(activePalette.skyTop));
    skyGrad.addColorStop(1, rgbStr(activePalette.skyBottom));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, surfaceY + 26);

    // 极光丝带（使用平滑曲线且严格画满整个屏幕宽度，避免右侧出现折角）
    if (currentWeather === "aurora") {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        const baseY = surfaceY * (0.3 + i * 0.2);
        const step = 20;
        ctx.moveTo(0, surfaceY + 8);
        for (let x = 0; x <= width + step; x += step) {
          const px = Math.min(width, x);
          const wave =
            Math.sin(px * 0.0055 + time * (0.45 + i * 0.15) + i * 1.9) * 16 +
            Math.cos(px * 0.011 - time * 0.3 + i) * 8;
          ctx.lineTo(px, baseY + wave);
          if (px === width) break;
        }
        ctx.lineTo(width, surfaceY + 8);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, baseY - 26, 0, surfaceY + 12);
        const hue = i === 1 ? 282 : i === 2 ? 195 : 162;
        g.addColorStop(0, `hsla(${hue}, 96%, 64%, 0)`);
        g.addColorStop(0.5, `hsla(${hue}, 96%, 64%, ${0.22 - i * 0.04})`);
        g.addColorStop(1, `hsla(${hue}, 96%, 64%, 0)`);
        ctx.fillStyle = g;
        ctx.fill();
      }
      ctx.restore();
    }

    // 星空（星河与午夜模式下显示）
    if (currentWeather === "starfall" || currentWeather === "midnight") {
      ctx.save();
      const mult = currentWeather === "starfall" ? 1.0 : 0.45;
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const twinkle = (0.45 + 0.55 * Math.sin(time * 2.1 + s.phase)) * mult;
        ctx.fillStyle = `rgba(235, 228, 255, ${twinkle})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. 深海渐变水体
    const waterGrad = ctx.createLinearGradient(0, surfaceY, 0, height);
    waterGrad.addColorStop(0, rgbStr(activePalette.waterTop));
    waterGrad.addColorStop(0.42, rgbStr(activePalette.waterMid));
    waterGrad.addColorStop(1, rgbStr(activePalette.waterBottom));
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, surfaceY, width, height - surfaceY);

    // 3. 海面波光与倒影
    ctx.save();
    ctx.beginPath();
    const waveStep = 20;
    for (let x = 0; x <= width + waveStep; x += waveStep) {
      const px = Math.min(width, x);
      const amp = currentWeather === "storm" ? 6.5 : 3.2;
      const y = surfaceY + Math.sin(px * 0.014 + time * 1.9) * amp + Math.cos(px * 0.029 - time * 1.4) * (amp * 0.45);
      if (x === 0) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
      if (px === width) break;
    }
    ctx.strokeStyle = rgbStr(activePalette.rayColor, currentWeather === "storm" ? 0.46 : 0.34);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // 4. 斜射进海底的体积光束（God Rays）
    if (currentWeather !== "midnight") {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const rayCount = 5;
      for (let i = 0; i < rayCount; i++) {
        const rx = width * (0.12 + (i / (rayCount - 1)) * 0.76) + Math.sin(time * 0.35 + i * 1.4) * 32;
        const spread = 56 + i * 12;
        const g = ctx.createLinearGradient(rx, surfaceY, rx + 70, height * 0.82);
        const a = currentWeather === "storm" ? 0.04 : 0.065;
        g.addColorStop(0, rgbStr(activePalette.rayColor, a));
        g.addColorStop(1, rgbStr(activePalette.rayColor, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(rx - spread * 0.45, surfaceY);
        ctx.lineTo(rx + spread * 0.45, surfaceY);
        ctx.lineTo(rx + spread * 1.7 + 90, height * 0.88);
        ctx.lineTo(rx - spread * 0.8 + 30, height * 0.88);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. 暴雨天的霓虹雨滴、海面水花和闪电
    if (currentWeather === "storm") {
      ctx.save();
      for (let i = 0; i < rainDrops.length; i++) {
        rainDrops[i].draw(ctx);
      }
      for (let i = 0; i < splashes.length; i++) {
        const sp = splashes[i];
        ctx.strokeStyle = `rgba(170, 225, 255, ${sp.life * 0.55})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, sp.r * 2.2, sp.r * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      if (lightningAlpha > 0.01) {
        ctx.save();
        ctx.fillStyle = `rgba(205, 234, 255, ${lightningAlpha})`;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }

    // 6. 星河模式的流星
    if (currentWeather === "starfall") {
      for (let i = 0; i < shootingStars.length; i++) {
        shootingStars[i].draw(ctx);
      }
    }
  }

  function drawSeabed() {
    ctx.save();
    // 远山剪影
    ctx.fillStyle = "rgba(4, 14, 30, 0.72)";
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width + 40; x += 40) {
      const y = height - 42 - Math.sin(x * 0.005) * 18 - Math.cos(x * 0.013) * 8;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // 近处海床暗带
    ctx.fillStyle = "rgba(2, 8, 20, 0.9)";
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width + 40; x += 40) {
      const y = height - 20 - Math.sin(x * 0.008 + 1.4) * 10;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPlankton(time) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const glow = Math.min(1.4, config.glowIntensity * 0.8);
    for (let i = 0; i < plankton.length; i++) {
      const p = plankton[i];
      const twinkle = (0.3 + 0.7 * (0.5 + 0.5 * Math.sin(time * 1.4 + p.phase))) * 0.45 * glow;
      const hue = config.rainbowMode ? (p.hue + time * 50) % 360 : p.hue;
      ctx.fillStyle = `hsla(${hue}, 95%, 78%, ${twinkle})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWakeTrail() {
    if (wakeTrail.length < 2) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    for (let i = 1; i < wakeTrail.length; i++) {
      const prev = wakeTrail[i - 1];
      const cur = wakeTrail[i];
      ctx.strokeStyle = `rgba(125, 244, 255, ${cur.life * 0.38})`;
      ctx.lineWidth = cur.life * 7;
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(cur.x, cur.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 主动画循环
  let simTime = 0;
  let lastFrame = performance.now();

  function tick(now) {
    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;
    const motionFactor = prefersReducedMotion ? 0.55 : 1.0;
    const dt = rawDt * config.timeScale * motionFactor;
    simTime += dt;

    // 天气背景色丝滑过渡
    const targetTheme = WEATHER_THEMES[currentWeather];
    const blend = Math.min(1, rawDt * 2.2);
    lerpRGB(activePalette.skyTop, targetTheme.skyTop, blend);
    lerpRGB(activePalette.skyBottom, targetTheme.skyBottom, blend);
    lerpRGB(activePalette.waterTop, targetTheme.waterTop, blend);
    lerpRGB(activePalette.waterMid, targetTheme.waterMid, blend);
    lerpRGB(activePalette.waterBottom, targetTheme.waterBottom, blend);
    lerpRGB(activePalette.rayColor, targetTheme.rayColor, blend);

    const surfaceY = height * 0.14;

    // 更新暴雨雨滴与偶发闪电
    if (currentWeather === "storm") {
      for (let i = 0; i < rainDrops.length; i++) {
        rainDrops[i].update(rawDt, width, surfaceY, (sx, sy) => {
          if (splashes.length < 28) splashes.push({ x: sx, y: sy, r: 2, life: 1.0 });
        });
      }
      for (let i = splashes.length - 1; i >= 0; i--) {
        splashes[i].r += rawDt * 18;
        splashes[i].life -= rawDt * 2.4;
        if (splashes[i].life <= 0) splashes.splice(i, 1);
      }

      if (!prefersReducedMotion) {
        nextLightning -= rawDt;
        if (nextLightning <= 0) {
          lightningAlpha = 0.24;
          nextLightning = 6 + Math.random() * 9;
          audio.playThunder();
        }
        lightningAlpha = Math.max(0, lightningAlpha - rawDt * 0.65);
      }
    } else {
      lightningAlpha = 0;
    }

    // 更新星河流星
    if (currentWeather === "starfall") {
      nextStar -= rawDt;
      if (nextStar <= 0) {
        shootingStars.push(new C.ShootingStar(width, surfaceY));
        nextStar = 2.6 + Math.random() * 4.5;
      }
      for (let i = shootingStars.length - 1; i >= 0; i--) {
        shootingStars[i].update(rawDt);
        if (shootingStars[i].life <= 0) shootingStars.splice(i, 1);
      }
    } else {
      shootingStars.length = 0;
    }

    // 更新背景浮游荧光尘埃
    for (let i = 0; i < plankton.length; i++) {
      const p = plankton[i];
      p.x += (p.vx * config.currentSpeed + Math.sin(simTime * 0.7 + p.phase) * 9) * dt;
      p.y += p.vy * dt;
      if (p.y < surfaceY + 6) p.y = height - 24;
      if (p.x < -10) p.x = width + 10;
      if (p.x > width + 10) p.x = -10;
    }

    // 更新气泡
    for (let i = 0; i < bubbles.length; i++) {
      bubbles[i].update(dt, width, height, config);
    }

    // 更新搅水场与指针光带
    for (let i = swirls.length - 1; i >= 0; i--) {
      swirls[i].life -= rawDt;
      if (swirls[i].life <= 0) swirls.splice(i, 1);
    }
    for (let i = wakeTrail.length - 1; i >= 0; i--) {
      wakeTrail[i].life -= rawDt * 1.45;
      if (wakeTrail[i].life <= 0) wakeTrail.splice(i, 1);
    }

    const onEat = (ex, ey, hue) => {
      audio.playEat();
      ripples.push(new C.Ripple(ex, ey, hue, 46));
      for (let k = 0; k < 10; k++) {
        if (sparkles.length < 180) sparkles.push(new C.SparkleParticle(ex, ey, hue));
      }
    };

    const world = {
      width,
      height,
      config,
      foods,
      fishList,
      swirls,
      pointer,
      time: simTime,
      onEat
    };

    // 更新所有食物光球
    for (let i = foods.length - 1; i >= 0; i--) {
      foods[i].update(dt, height, swirls, config);
      if (foods[i].eaten || foods[i].life <= 0) {
        foods.splice(i, 1);
      }
    }

    // 更新蝠鲼、海藻、荧光鱼、水母
    for (let i = 0; i < rays.length; i++) rays[i].update(dt, world);
    for (let i = 0; i < kelps.length; i++) kelps[i].update(dt, world);
    for (let i = 0; i < fishList.length; i++) fishList[i].update(dt, world);
    for (let i = jellies.length - 1; i >= 0; i--) {
      jellies[i].update(dt, world);
      if (jellies[i].leaving && jellies[i].fade <= 0.01) {
        jellies.splice(i, 1);
        updateStats();
      }
    }

    // 更新涟漪与星尘
    for (let i = ripples.length - 1; i >= 0; i--) {
      ripples[i].update(rawDt);
      if (ripples[i].life <= 0) ripples.splice(i, 1);
    }
    for (let i = sparkles.length - 1; i >= 0; i--) {
      sparkles[i].update(rawDt);
      if (sparkles[i].life <= 0) sparkles.splice(i, 1);
    }

    // ===================== 开始绘制每一层 =====================
    drawSkyAndWaterBackground(simTime);
    drawPlankton(simTime);
    for (let i = 0; i < rays.length; i++) rays[i].draw(ctx);
    drawSeabed();
    for (let i = 0; i < kelps.length; i++) kelps[i].draw(ctx, width, height, config.glowIntensity);
    for (let i = 0; i < bubbles.length; i++) bubbles[i].draw(ctx);
    for (let i = 0; i < ripples.length; i++) ripples[i].draw(ctx);
    for (let i = 0; i < foods.length; i++) foods[i].draw(ctx, config.glowIntensity);
    for (let i = 0; i < fishList.length; i++) fishList[i].draw(ctx, simTime, config);
    for (let i = 0; i < jellies.length; i++) jellies[i].draw(ctx, simTime, config);
    for (let i = 0; i < sparkles.length; i++) sparkles[i].draw(ctx);
    drawWakeTrail();

    requestAnimationFrame(tick);
  }

  // =========================================================================
  // 绑定所有用户交互事件（鼠标 / 触控 / 按钮 / 键盘）
  // =========================================================================
  canvas.addEventListener("pointerdown", (e) => {
    hideHint();
    pointer.active = true;
    pointer.down = true;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.lastX = e.clientX;
    pointer.lastY = e.clientY;

    if (pointerMode === "feed") {
      feedAt(e.clientX, e.clientY, 3);
    } else if (pointerMode === "spawn") {
      spawnJellyAt(e.clientX, e.clientY);
    } else if (pointerMode === "swirl") {
      ripples.push(new C.Ripple(e.clientX, e.clientY, 195, 64));
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const dx = e.clientX - pointer.lastX;
    const dy = e.clientY - pointer.lastY;
    pointer.active = true;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.lastX = e.clientX;
    pointer.lastY = e.clientY;

    const now = performance.now();
    if (pointer.down) {
      if (pointerMode === "swirl") {
        addSwirl(e.clientX, e.clientY, dx * 28, dy * 28);
      } else if (pointerMode === "feed" && now - pointer.lastEmit > 160) {
        pointer.lastEmit = now;
        feedAt(e.clientX, e.clientY, 1);
      }
    } else if (Math.hypot(dx, dy) > 4 && now - pointer.lastEmit > 60) {
      // 就算不按住鼠标，轻轻划过水面也会搅起一点温柔水花
      pointer.lastEmit = now;
      swirls.push({ x: e.clientX, y: e.clientY, vx: dx * 16, vy: dy * 16, radius: 95, life: 0.3 });
      wakeTrail.push({ x: e.clientX, y: e.clientY, life: 0.42 });
    }
  });

  window.addEventListener("pointerup", () => {
    pointer.down = false;
  });

  canvas.addEventListener("pointerleave", () => {
    pointer.active = false;
    pointer.down = false;
  });

  // 底部天气与模式按钮
  document.querySelectorAll("button[data-weather]").forEach((btn) => {
    btn.addEventListener("click", () => {
      hideHint();
      setWeather(btn.dataset.weather, false);
    });
  });

  document.querySelectorAll("button[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      hideHint();
      setPointerMode(btn.dataset.mode);
    });
  });

  btnQuickSpawn.addEventListener("click", () => {
    hideHint();
    spawnJellyAt(width * (0.2 + Math.random() * 0.6), height * (0.28 + Math.random() * 0.4));
  });

  // 顶部工具按钮
  btnSound.addEventListener("click", () => {
    const on = audio.setEnabled(!audio.enabled);
    btnSound.setAttribute("aria-pressed", on ? "true" : "false");
    btnSound.querySelector(".btn-icon").textContent = on ? "🔊" : "🔇";
  });

  btnSnapshot.addEventListener("click", openSnapshot);
  btnCloseSnapshot.addEventListener("click", closeSnapshot);
  btnSnapshotDone.addEventListener("click", closeSnapshot);

  // 点击明信片弹窗外部黑色背景也能关闭（Light Dismiss）
  snapshotDialog.addEventListener("click", (e) => {
    if (e.target === snapshotDialog) closeSnapshot();
  });

  btnZen.addEventListener("click", () => toggleZenMode());
  btnZenExit.addEventListener("click", () => toggleZenMode(false));

  btnGod.addEventListener("click", () => {
    hideHint();
    toggleGodDrawer();
  });
  btnCloseGod.addEventListener("click", () => toggleGodDrawer(false));

  // 上帝模式滑块绑定
  sliderCurrent.addEventListener("input", () => {
    config.currentSpeed = parseFloat(sliderCurrent.value);
    syncGodUI();
  });
  sliderPulse.addEventListener("input", () => {
    config.jellyPulse = parseFloat(sliderPulse.value);
    syncGodUI();
  });
  sliderGlow.addEventListener("input", () => {
    config.glowIntensity = parseFloat(sliderGlow.value);
    syncGodUI();
  });
  sliderTime.addEventListener("input", () => {
    config.timeScale = parseFloat(sliderTime.value);
    syncGodUI();
  });
  sliderAttract.addEventListener("input", () => {
    config.cursorAttract = parseFloat(sliderAttract.value);
    syncGodUI();
  });
  toggleRainbow.addEventListener("change", () => {
    config.rainbowMode = toggleRainbow.checked;
    syncGodUI();
  });

  // 抽屉里的三个魔法按钮
  btnPreset.addEventListener("click", () => {
    const preset = PRESETS[presetIndex % PRESETS.length];
    presetIndex++;
    Object.assign(config, preset.values);
    setWeather(preset.weather, false);
    presetNameEl.textContent = `当前配方：${preset.name}`;
    syncGodUI();
  });

  btnReset.addEventListener("click", () => {
    Object.assign(config, DEFAULT_CONFIG);
    presetNameEl.textContent = "当前配方：默认 · 极光呼吸";
    syncGodUI();
  });

  btnMiracle.addEventListener("click", () => {
    for (let i = 0; i < 4; i++) {
      spawnJellyAt(width * (0.2 + Math.random() * 0.6), height * (0.26 + Math.random() * 0.42));
    }
    for (let i = 0; i < 12; i++) {
      if (foods.length > 90) foods.shift();
      foods.push(new C.FoodOrb(width * (0.15 + Math.random() * 0.7), height * 0.2 + Math.random() * 80));
    }
    for (let i = 0; i < 42; i++) {
      if (sparkles.length < 180) {
        sparkles.push(new C.SparkleParticle(width * Math.random(), height * (0.2 + Math.random() * 0.6), Math.random() * 360));
      }
    }
  });

  // 键盘快捷键（1-4 切天气，空格撒光球雨，G 上帝模式，H 沉浸，M 音效）
  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) {
      if (e.key === "Escape") toggleGodDrawer(false);
      return;
    }
    const key = e.key.toLowerCase();
    if (key === "1") setWeather("aurora", false);
    else if (key === "2") setWeather("storm", false);
    else if (key === "3") setWeather("starfall", false);
    else if (key === "4") setWeather("midnight", false);
    else if (key === "g") toggleGodDrawer();
    else if (key === "h") toggleZenMode();
    else if (key === "m") btnSound.click();
    else if (key === "escape") {
      if (snapshotDialog.open) closeSnapshot();
      else toggleGodDrawer(false);
    } else if (e.code === "Space") {
      e.preventDefault();
      hideHint();
      for (let i = 0; i < 5; i++) {
        feedAt(width * (0.18 + Math.random() * 0.64), height * (0.2 + Math.random() * 0.22), 1);
      }
    }
  });

  window.addEventListener("resize", resize);

  // 启动！
  resize();
  initEcosystem();
  setWeather(currentWeather, true);
  setPointerMode("feed");
  syncGodUI();
  renderQuests();
  requestAnimationFrame(tick);
})();
