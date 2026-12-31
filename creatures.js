/* ==========================================================================
   AbyssGlow · 深海生态生物与粒子系统 (creatures.js)
   包含：
   - Jellyfish（发光水母：透明伞盖 + 呼吸推进 + 7 条物理链触手 + 吃食成长）
   - NeonFish（荧光鱼群：经典的 Boids 群体避让/对齐/聚集算法）
   - MantaRay（深海蝠鲼：远景优雅滑翔，增加空间景深）
   - KelpStrand（发光海藻：会被鼠标水流吹弯）
   - 各种光球、涟漪、星尘、气泡、雨滴与流星粒子
   ========================================================================== */

(function (global) {
  "use strict";

  // 4 套精心搭配的生物发光配色（HSL 色相值）
  const JELLY_PALETTES = [
    { name: "赛博青", hue: 185, accentHue: 215 }, // 冰青蓝
    { name: "极光紫", hue: 272, accentHue: 312 }, // 梦幻紫粉
    { name: "珊瑚粉", hue: 332, accentHue: 18 },  // 霓虹桃红
    { name: "深海金", hue: 42,  accentHue: 175 }  // 琥珀青金
  ];

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  // 把任意两个角度之间的差值限制在 [-PI, PI] 之间，防止水母转身抽搐
  function angleDiff(a, b) {
    let d = (b - a + Math.PI) % (Math.PI * 2);
    if (d < 0) d += Math.PI * 2;
    return d - Math.PI;
  }

  /* ------------------------------------------------------------------------
     1. 发光水母 Jellyfish
     ------------------------------------------------------------------------ */
  class Jellyfish {
    constructor(x, y, size, paletteIdx) {
      this.x = x;
      this.y = y;
      this.baseSize = size || rand(26, 48);
      this.size = this.baseSize;
      this.maxSize = this.baseSize * 1.48;
      this.palette = JELLY_PALETTES[
        typeof paletteIdx === "number"
          ? paletteIdx % JELLY_PALETTES.length
          : Math.floor(Math.random() * JELLY_PALETTES.length)
      ];
      this.vx = rand(-10, 10);
      this.vy = rand(-14, -4);
      this.angle = -Math.PI / 2 + rand(-0.45, 0.45);
      this.phase = rand(0, Math.PI * 2);
      this.pulseSpeed = rand(1.9, 2.7);
      this.targetX = null;
      this.targetY = null;
      this.wanderTimer = rand(1.5, 4.0);
      this.happyGlow = 0; // 吃到食物后短暂变亮
      this.fade = 0;      // 新召唤水母淡入效果（0 → 1）
      this.leaving = false;

      // 7 条外圈长触手 + 2 条中央丝带口腕，每条由多节绳索节点组成
      this.tentacles = [];
      const count = 7;
      for (let i = 0; i < count; i++) {
        const offsetRatio = (i / (count - 1)) * 2 - 1; // -1 到 1
        const segments = i === 3 ? 13 : rand(10, 12) | 0;
        const nodes = [];
        for (let s = 0; s < segments; s++) {
          nodes.push({ x: this.x + offsetRatio * this.size * 0.6, y: this.y + s * 8 });
        }
        this.tentacles.push({
          offsetRatio,
          segLen: rand(6.2, 8.8) * (this.baseSize / 34),
          phaseOffset: rand(0, Math.PI * 2),
          isOral: Math.abs(offsetRatio) < 0.35,
          nodes
        });
      }
    }

    update(dt, world) {
      const { width, height, config, foods, swirls, time, onEat } = world;
      const surfaceY = height * 0.14;
      const floorY = height - 42;

      if (this.leaving) {
        this.fade = Math.max(0, this.fade - dt * 1.1);
      } else {
        this.fade = Math.min(1, this.fade + dt * 1.4);
      }

      if (this.happyGlow > 0) {
        this.happyGlow = Math.max(0, this.happyGlow - dt * 1.4);
      }

      // 1) 呼吸节奏：sin 值越大表示伞盖正在收缩喷水推进
      this.phase += dt * this.pulseSpeed * config.jellyPulse;
      const pulse = Math.sin(this.phase);
      const thrust = Math.max(0, pulse);

      // 2) 寻找最近的发光食球
      let nearestFood = null;
      let nearestDist = 280;
      for (let i = 0; i < foods.length; i++) {
        const f = foods[i];
        if (f.eaten) continue;
        const d = Math.hypot(f.x - this.x, f.y - this.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestFood = f;
        }
      }

      if (nearestFood) {
        const desiredAngle = Math.atan2(nearestFood.y - this.y, nearestFood.x - this.x);
        this.angle += angleDiff(this.angle, desiredAngle) * Math.min(1, dt * 2.4);

        // 吃到了！
        if (nearestDist < this.size * 0.95) {
          nearestFood.eaten = true;
          this.happyGlow = 1.0;
          this.size = Math.min(this.maxSize, this.size + 1.4);
          if (onEat) onEat(nearestFood.x, nearestFood.y, this.getHue(time, config));
        }
      } else {
        // 自由漫游，保持优雅的慢速斜向游动
        this.wanderTimer -= dt;
        if (this.wanderTimer <= 0 || this.targetX === null) {
          this.wanderTimer = rand(3.0, 6.5);
          this.targetX = rand(this.size + 40, Math.max(this.size + 60, width - this.size - 40));
          this.targetY = rand(surfaceY + this.size + 30, Math.max(surfaceY + 100, floorY - this.size - 70));
        }
        const desiredAngle = Math.atan2(this.targetY - this.y, this.targetX - this.x);
        this.angle += angleDiff(this.angle, desiredAngle) * Math.min(1, dt * 0.85);
      }

      // 柔和的边界回弹，避免水母卡出屏幕外
      const margin = this.size + 26;
      if (this.x < margin) this.vx += 24 * dt;
      if (this.x > width - margin) this.vx -= 24 * dt;
      if (this.y < surfaceY + margin) this.vy += 32 * dt;
      if (this.y > floorY - margin * 0.8) this.vy -= 30 * dt;

      // 鼠标“搅水”产生的涡流推力
      for (let i = 0; i < swirls.length; i++) {
        const s = swirls[i];
        const dx = this.x - s.x;
        const dy = this.y - s.y;
        const distSq = dx * dx + dy * dy;
        const r = s.radius;
        if (distSq < r * r) {
          const falloff = 1 - Math.sqrt(distSq) / r;
          this.vx += s.vx * falloff * 1.15 * dt;
          this.vy += s.vy * falloff * 1.15 * dt;
        }
      }

      // 叠加全局洋流 + 伞盖喷水推进力
      const currentX = Math.sin(time * 0.45 + this.y * 0.008) * 18 * config.currentSpeed;
      const prop = (14 + thrust * 52) * (0.65 + config.jellyPulse * 0.35);
      this.vx += (Math.cos(this.angle) * prop + currentX * 0.45) * dt;
      this.vy += (Math.sin(this.angle) * prop - 6) * dt;

      // 海水阻尼：让水母有丝滑的滑行惯性
      const damping = Math.pow(0.28, dt);
      this.vx *= damping;
      this.vy *= damping;

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // 3) 更新 7 条物理链触手
      const cosA = Math.cos(this.angle + Math.PI / 2);
      const sinA = Math.sin(this.angle + Math.PI / 2);
      const backX = -Math.cos(this.angle);
      const backY = -Math.sin(this.angle);
      const stretch = 1 + pulse * 0.14;

      for (let i = 0; i < this.tentacles.length; i++) {
        const t = this.tentacles[i];
        const spread = t.offsetRatio * this.size * 0.56 * stretch;
        const anchorX = this.x + cosA * spread + backX * this.size * 0.14;
        const anchorY = this.y + sinA * spread + backY * this.size * 0.14;

        const nodes = t.nodes;
        nodes[0].x = anchorX;
        nodes[0].y = anchorY;

        for (let s = 1; s < nodes.length; s++) {
          const prev = nodes[s - 1];
          const cur = nodes[s];

          // 触手自然受重力下垂 + 洋流左右摇摆 + 轻微水流推力
          const sway =
            Math.sin(time * 1.9 * config.jellyPulse + s * 0.48 + t.phaseOffset) *
            (16 + config.currentSpeed * 12);
          cur.x += (sway + currentX * 0.65) * dt;
          cur.y += 28 * dt;

          // 接收搅水推力，让手指划过触手时特别治愈！
          for (let k = 0; k < swirls.length; k++) {
            const sw = swirls[k];
            const dx = cur.x - sw.x;
            const dy = cur.y - sw.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < sw.radius * sw.radius) {
              const f = 1 - Math.sqrt(d2) / sw.radius;
              cur.x += sw.vx * f * 0.9 * dt;
              cur.y += sw.vy * f * 0.9 * dt;
            }
          }

          // 距离约束：保证每节触手不会拉断
          const dx = cur.x - prev.x;
          const dy = cur.y - prev.y;
          const d = Math.hypot(dx, dy) || 0.001;
          const targetLen = t.segLen * (this.size / this.baseSize);
          if (d > targetLen) {
            cur.x = prev.x + (dx / d) * targetLen;
            cur.y = prev.y + (dy / d) * targetLen;
          }
        }
      }
    }

    getHue(time, config) {
      if (config.rainbowMode) {
        return (this.palette.hue + time * 55 + this.phase * 18) % 360;
      }
      return this.palette.hue;
    }

    draw(ctx, time, config) {
      const hue = this.getHue(time, config);
      const accentHue = config.rainbowMode ? (hue + 48) % 360 : this.palette.accentHue;
      const glow = clamp(config.glowIntensity * (1 + this.happyGlow * 0.7), 0.25, 3.0);
      const pulse = Math.sin(this.phase);
      const bellW = this.size * (1.04 - pulse * 0.13);
      const bellH = this.size * (0.82 + pulse * 0.14);

      ctx.save();
      ctx.globalAlpha = this.fade;

      // 先画柔光触手（使用 lighter 叠加混合，重叠处会自然泛出赛博荧光）
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";

      for (let i = 0; i < this.tentacles.length; i++) {
        const t = this.tentacles[i];
        const nodes = t.nodes;
        ctx.beginPath();
        ctx.moveTo(nodes[0].x, nodes[0].y);
        for (let s = 1; s < nodes.length - 1; s++) {
          const midX = (nodes[s].x + nodes[s + 1].x) * 0.5;
          const midY = (nodes[s].y + nodes[s + 1].y) * 0.5;
          ctx.quadraticCurveTo(nodes[s].x, nodes[s].y, midX, midY);
        }
        const last = nodes[nodes.length - 1];
        ctx.lineTo(last.x, last.y);

        const grad = ctx.createLinearGradient(nodes[0].x, nodes[0].y, last.x, last.y);
        const baseAlpha = (t.isOral ? 0.56 : 0.42) * Math.min(1.25, glow * 0.85);
        grad.addColorStop(0, `hsla(${hue}, 96%, 72%, ${baseAlpha})`);
        grad.addColorStop(0.55, `hsla(${accentHue}, 92%, 64%, ${baseAlpha * 0.58})`);
        grad.addColorStop(1, `hsla(${accentHue}, 95%, 70%, 0)`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = t.isOral ? 3.2 : 1.7;
        ctx.stroke();

        // 触手上的微发光星点节点
        if (!t.isOral) {
          for (let s = 2; s < nodes.length; s += 3) {
            const p = nodes[s];
            const nodeAlpha = (1 - s / nodes.length) * 0.72 * Math.min(1.4, glow);
            ctx.fillStyle = `hsla(${hue}, 100%, 84%, ${nodeAlpha})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();

      // 再画透明发光伞盖
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle + Math.PI / 2);

      // 伞盖外圈大光晕
      ctx.globalCompositeOperation = "lighter";
      const haloGrad = ctx.createRadialGradient(0, -bellH * 0.15, bellW * 0.1, 0, 0, bellW * 2.15);
      haloGrad.addColorStop(0, `hsla(${hue}, 95%, 68%, ${0.26 * Math.min(1.4, glow * 0.8)})`);
      haloGrad.addColorStop(0.45, `hsla(${accentHue}, 90%, 58%, ${0.09 * Math.min(1.4, glow * 0.8)})`);
      haloGrad.addColorStop(1, `hsla(${accentHue}, 90%, 50%, 0)`);
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(0, 0, bellW * 2.15, 0, Math.PI * 2);
      ctx.fill();

      // 伞盖主体轮廓（圆润钟形 + 下沿轻微荷叶边）
      ctx.globalCompositeOperation = "source-over";
      ctx.beginPath();
      ctx.moveTo(-bellW, bellH * 0.22);
      ctx.bezierCurveTo(-bellW * 1.05, -bellH * 0.78, -bellW * 0.52, -bellH * 1.08, 0, -bellH * 1.08);
      ctx.bezierCurveTo(bellW * 0.52, -bellH * 1.08, bellW * 1.05, -bellH * 0.78, bellW, bellH * 0.22);
      ctx.quadraticCurveTo(bellW * 0.48, bellH * 0.04, 0, bellH * 0.22);
      ctx.quadraticCurveTo(-bellW * 0.48, bellH * 0.04, -bellW, bellH * 0.22);
      ctx.closePath();

      const bodyGrad = ctx.createRadialGradient(0, -bellH * 0.38, bellW * 0.08, 0, -bellH * 0.1, bellW * 1.15);
      bodyGrad.addColorStop(0, `hsla(${hue}, 100%, 92%, ${0.72 + this.happyGlow * 0.2})`);
      bodyGrad.addColorStop(0.38, `hsla(${hue}, 94%, 66%, 0.44)`);
      bodyGrad.addColorStop(0.82, `hsla(${accentHue}, 88%, 50%, 0.22)`);
      bodyGrad.addColorStop(1, `hsla(${accentHue}, 95%, 72%, 0.42)`);
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      // 伞盖高光描边
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = `hsla(${hue}, 100%, 84%, ${Math.min(0.95, 0.58 * glow)})`;
      ctx.stroke();

      // 伞盖内部的发光核心（仿真实灯塔水母的生物腺体）
      ctx.globalCompositeOperation = "lighter";
      const coreGrad = ctx.createRadialGradient(0, -bellH * 0.32, 1, 0, -bellH * 0.26, bellW * 0.44);
      coreGrad.addColorStop(0, `hsla(${hue}, 100%, 95%, ${0.78 + this.happyGlow * 0.2})`);
      coreGrad.addColorStop(0.55, `hsla(${accentHue}, 100%, 70%, 0.36)`);
      coreGrad.addColorStop(1, `hsla(${accentHue}, 100%, 60%, 0)`);
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.ellipse(0, -bellH * 0.28, bellW * 0.42, bellH * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      // 顶部几道极细弧形斑纹，增加玻璃质感
      ctx.strokeStyle = `hsla(0, 0%, 100%, 0.28)`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, -bellH * 0.14, bellW * 0.52, Math.PI * 1.18, Math.PI * 1.56);
      ctx.stroke();

      ctx.restore();
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------------
     2. 荧光鱼群 NeonFish（Boids 群体算法：避开拥挤 + 对齐方向 + 靠拢同伴）
     ------------------------------------------------------------------------ */
  class NeonFish {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      const ang = rand(0, Math.PI * 2);
      this.vx = Math.cos(ang) * rand(40, 80);
      this.vy = Math.sin(ang) * rand(40, 80);
      this.size = rand(6.2, 10.2);
      this.hue = Math.random() < 0.5 ? rand(172, 204) : rand(255, 315);
      this.tailPhase = rand(0, Math.PI * 2);
      this.trail = [];
    }

    update(dt, world) {
      const { width, height, fishList, foods, pointer, swirls, config, time } = world;
      const surfaceY = height * 0.16;
      const floorY = height - 48;

      let sepX = 0, sepY = 0;
      let aliX = 0, aliY = 0;
      let cohX = 0, cohY = 0;
      let neighbors = 0;

      for (let i = 0; i < fishList.length; i++) {
        const other = fishList[i];
        if (other === this) continue;
        const dx = this.x - other.x;
        const dy = this.y - other.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0 && dist < 82) {
          aliX += other.vx;
          aliY += other.vy;
          cohX += other.x;
          cohY += other.y;
          neighbors++;
          if (dist < 28) {
            sepX += dx / dist;
            sepY += dy / dist;
          }
        }
      }

      if (neighbors > 0) {
        aliX /= neighbors;
        aliY /= neighbors;
        cohX = cohX / neighbors - this.x;
        cohY = cohY / neighbors - this.y;
        this.vx += (sepX * 145 + (aliX - this.vx) * 1.8 + cohX * 0.72) * dt;
        this.vy += (sepY * 145 + (aliY - this.vy) * 1.8 + cohY * 0.72) * dt;
      }

      // 鱼群对鼠标指针的好奇心（上帝模式里可拉成正数追随或负数躲避）
      if (pointer.active && Math.abs(config.cursorAttract) > 0.02) {
        const dx = pointer.x - this.x;
        const dy = pointer.y - this.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 14 && dist < 240) {
          const pull = (1 - dist / 240) * config.cursorAttract * 185;
          this.vx += (dx / dist) * pull * dt;
          this.vy += (dy / dist) * pull * dt;
        }
      }

      // 也会抢着追食球！
      let nearestFood = null;
      let nearestDist = 170;
      for (let i = 0; i < foods.length; i++) {
        const f = foods[i];
        if (f.eaten) continue;
        const d = Math.hypot(f.x - this.x, f.y - this.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestFood = f;
        }
      }
      if (nearestFood) {
        const dx = nearestFood.x - this.x;
        const dy = nearestFood.y - this.y;
        this.vx += (dx / (nearestDist || 1)) * 180 * dt;
        this.vy += (dy / (nearestDist || 1)) * 180 * dt;
        if (nearestDist < 12) {
          nearestFood.eaten = true;
          if (world.onEat) world.onEat(nearestFood.x, nearestFood.y, this.hue);
        }
      }

      // 搅水推力
      for (let i = 0; i < swirls.length; i++) {
        const sw = swirls[i];
        const dx = this.x - sw.x;
        const dy = this.y - sw.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < sw.radius * sw.radius) {
          const f = 1 - Math.sqrt(d2) / sw.radius;
          this.vx += sw.vx * f * 2.2 * dt;
          this.vy += sw.vy * f * 2.2 * dt;
        }
      }

      // 软边界回转
      const pad = 68;
      if (this.x < pad) this.vx += 240 * dt;
      if (this.x > width - pad) this.vx -= 240 * dt;
      if (this.y < surfaceY + pad * 0.5) this.vy += 260 * dt;
      if (this.y > floorY - pad * 0.6) this.vy -= 260 * dt;

      // 叠加全局微弱洋流
      this.vx += Math.sin(time * 0.5 + this.y * 0.01) * 16 * config.currentSpeed * dt;

      // 限制游速范围，保持流畅优雅
      const speed = Math.hypot(this.vx, this.vy) || 1;
      const maxSpeed = 128 + config.currentSpeed * 28;
      const minSpeed = 42;
      if (speed > maxSpeed) {
        this.vx = (this.vx / speed) * maxSpeed;
        this.vy = (this.vy / speed) * maxSpeed;
      } else if (speed < minSpeed) {
        this.vx = (this.vx / speed) * minSpeed;
        this.vy = (this.vy / speed) * minSpeed;
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.tailPhase += dt * (8 + speed * 0.08);

      // 短短的荧光尾迹
      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > 7) this.trail.shift();
    }

    draw(ctx, time, config) {
      const hue = config.rainbowMode ? (this.hue + time * 90) % 360 : this.hue;
      const angle = Math.atan2(this.vy, this.vx);
      const glow = Math.min(1.6, config.glowIntensity * 0.85);
      const s = this.size;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // 拖尾细线
      if (this.trail.length > 2) {
        ctx.beginPath();
        ctx.moveTo(this.trail[0].x, this.trail[0].y);
        for (let i = 1; i < this.trail.length; i++) {
          ctx.lineTo(this.trail[i].x, this.trail[i].y);
        }
        ctx.strokeStyle = `hsla(${hue}, 95%, 70%, ${0.22 * glow})`;
        ctx.lineWidth = s * 0.34;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      ctx.translate(this.x, this.y);
      ctx.rotate(angle);

      // 发光小鱼身体
      const wag = Math.sin(this.tailPhase) * s * 0.42;
      const bodyGrad = ctx.createLinearGradient(-s * 1.4, 0, s * 1.2, 0);
      bodyGrad.addColorStop(0, `hsla(${hue}, 95%, 62%, 0.1)`);
      bodyGrad.addColorStop(0.55, `hsla(${hue}, 100%, 72%, ${0.78 * glow})`);
      bodyGrad.addColorStop(1, `hsla(${hue}, 100%, 92%, ${0.95 * Math.min(1.1, glow)})`);

      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(s * 1.25, 0);
      ctx.quadraticCurveTo(s * 0.25, -s * 0.56, -s * 0.9, wag * 0.22);
      ctx.lineTo(-s * 1.65, wag - s * 0.48);
      ctx.lineTo(-s * 1.32, wag * 0.35);
      ctx.lineTo(-s * 1.65, wag + s * 0.48);
      ctx.lineTo(-s * 0.9, wag * 0.22);
      ctx.quadraticCurveTo(s * 0.25, s * 0.56, s * 1.25, 0);
      ctx.closePath();
      ctx.fill();

      // 亮晶晶的小眼睛
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(s * 0.65, -s * 0.14, 1.0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------------
     3. 深海远景蝠鲼 MantaRay（营造浩瀚深海的景深层次）
     ------------------------------------------------------------------------ */
  class MantaRay {
    constructor(width, height, dir) {
      this.dir = dir || (Math.random() < 0.5 ? 1 : -1);
      this.scale = rand(0.75, 1.15);
      this.x = rand(0, width);
      this.y = rand(height * 0.26, height * 0.68);
      this.speed = rand(18, 28) * this.dir;
      this.wingPhase = rand(0, Math.PI * 2);
      this.baseY = this.y;
    }

    update(dt, world) {
      const { width, height, config } = world;
      this.x += this.speed * (0.6 + config.currentSpeed * 0.4) * dt;
      this.wingPhase += dt * 1.45;
      this.y = this.baseY + Math.sin(this.wingPhase * 0.7) * 16;

      if (this.dir > 0 && this.x > width + 180) {
        this.x = -180;
        this.baseY = rand(height * 0.26, height * 0.68);
      } else if (this.dir < 0 && this.x < -180) {
        this.x = width + 180;
        this.baseY = rand(height * 0.26, height * 0.68);
      }
    }

    draw(ctx) {
      const flap = Math.sin(this.wingPhase) * 14;
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.scale(this.dir * this.scale, this.scale);
      ctx.globalAlpha = 0.22;

      const grad = ctx.createLinearGradient(-70, 0, 56, 0);
      grad.addColorStop(0, "rgba(70, 145, 220, 0.0)");
      grad.addColorStop(0.45, "rgba(65, 165, 235, 0.62)");
      grad.addColorStop(1, "rgba(130, 230, 255, 0.85)");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(52, 0);
      ctx.quadraticCurveTo(18, -14, -8, -56 + flap);
      ctx.quadraticCurveTo(-24, -18, -56, -4);
      ctx.lineTo(-98, flap * 0.22);
      ctx.lineTo(-56, 4);
      ctx.quadraticCurveTo(-24, 18, -8, 56 - flap * 0.45);
      ctx.quadraticCurveTo(18, 14, 52, 0);
      ctx.closePath();
      ctx.fill();

      // 翅膀边缘微弱荧光斑点
      ctx.fillStyle = "rgba(130, 245, 255, 0.5)";
      ctx.beginPath();
      ctx.arc(8, -18 + flap * 0.25, 2, 0, Math.PI * 2);
      ctx.arc(8, 18 - flap * 0.12, 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------------
     4. 发光海藻 KelpStrand
     ------------------------------------------------------------------------ */
  class KelpStrand {
    constructor(xRatio, heightPx, hue) {
      this.xRatio = xRatio;
      this.heightPx = heightPx;
      this.hue = hue;
      this.phase = rand(0, Math.PI * 2);
      this.segments = 7;
      this.bend = 0;
    }

    update(dt, world) {
      const { width, height, swirls, config, time } = world;
      const baseX = this.xRatio * width;
      const tipY = height - this.heightPx * 0.7;

      let targetBend = Math.sin(time * 0.9 + this.phase) * (18 + config.currentSpeed * 18);
      for (let i = 0; i < swirls.length; i++) {
        const sw = swirls[i];
        const d = Math.hypot(baseX - sw.x, tipY - sw.y);
        if (d < sw.radius * 1.4) {
          targetBend += sw.vx * 0.18;
        }
      }
      targetBend = clamp(targetBend, -75, 75);
      this.bend += (targetBend - this.bend) * Math.min(1, dt * 4);
    }

    draw(ctx, width, height, glow) {
      const baseX = this.xRatio * width;
      const baseY = height + 6;
      const stepY = this.heightPx / this.segments;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      let prevX = baseX;
      let prevY = baseY;
      for (let i = 1; i <= this.segments; i++) {
        const ratio = i / this.segments;
        const nx = baseX + this.bend * ratio * ratio;
        const ny = baseY - i * stepY;
        const midX = (prevX + nx) * 0.5;
        const midY = (prevY + ny) * 0.5;
        ctx.quadraticCurveTo(prevX, prevY, midX, midY);
        prevX = nx;
        prevY = ny;
      }
      ctx.lineTo(prevX, prevY);

      const grad = ctx.createLinearGradient(baseX, baseY, prevX, prevY);
      grad.addColorStop(0, `hsla(${this.hue}, 70%, 24%, 0.45)`);
      grad.addColorStop(0.65, `hsla(${this.hue}, 92%, 52%, ${0.32 * Math.min(1.4, glow)})`);
      grad.addColorStop(1, `hsla(${this.hue}, 100%, 72%, ${0.52 * Math.min(1.4, glow)})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      ctx.stroke();

      // 藻尖小光点
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `hsla(${this.hue}, 100%, 82%, ${0.65 * Math.min(1.4, glow)})`;
      ctx.beginPath();
      ctx.arc(prevX, prevY, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------------
     5. 轻量化粒子们：发光食球 / 涟漪 / 星尘 / 气泡 / 雨滴 / 流星
     ------------------------------------------------------------------------ */
  class FoodOrb {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.vx = rand(-22, 22);
      this.vy = rand(-18, 8);
      this.radius = rand(4.5, 6.8);
      this.hue = rand(40, 195);
      this.life = 14;
      this.eaten = false;
      this.pulse = rand(0, Math.PI * 2);
    }

    update(dt, height, swirls, config) {
      this.life -= dt;
      this.pulse += dt * 5;
      this.vy += 18 * dt;
      this.vx *= Math.pow(0.45, dt);
      this.vy = Math.min(this.vy, 38);

      for (let i = 0; i < swirls.length; i++) {
        const sw = swirls[i];
        const dx = this.x - sw.x;
        const dy = this.y - sw.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < sw.radius * sw.radius) {
          const f = 1 - Math.sqrt(d2) / sw.radius;
          this.vx += sw.vx * f * 2.1 * dt;
          this.vy += sw.vy * f * 2.1 * dt;
        }
      }

      this.x += (this.vx + Math.sin(this.pulse * 0.5) * 10 * config.currentSpeed) * dt;
      this.y += this.vy * dt;
      if (this.y > height - 24) {
        this.y = height - 24;
        this.vy *= -0.2;
      }
    }

    draw(ctx, glow) {
      const r = this.radius + Math.sin(this.pulse) * 1.1;
      const g = ctx.createRadialGradient(this.x, this.y, 0.5, this.x, this.y, r * 3.4);
      g.addColorStop(0, `hsla(${this.hue}, 100%, 95%, 1)`);
      g.addColorStop(0.28, `hsla(${this.hue}, 100%, 72%, ${0.8 * Math.min(1.3, glow)})`);
      g.addColorStop(1, `hsla(${this.hue}, 100%, 60%, 0)`);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(this.x, this.y, r * 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  class Ripple {
    constructor(x, y, hue, maxRadius) {
      this.x = x;
      this.y = y;
      this.hue = hue;
      this.radius = 6;
      this.maxRadius = maxRadius || 86;
      this.life = 1.0;
    }

    update(dt) {
      this.radius += (this.maxRadius - this.radius) * Math.min(1, dt * 3.4);
      this.life -= dt * 1.15;
    }

    draw(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = `hsla(${this.hue}, 95%, 76%, ${Math.max(0, this.life * 0.55)})`;
      ctx.lineWidth = 2.0 * Math.max(0.2, this.life);
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  class SparkleParticle {
    constructor(x, y, hue) {
      this.x = x;
      this.y = y;
      const a = rand(0, Math.PI * 2);
      const sp = rand(28, 120);
      this.vx = Math.cos(a) * sp;
      this.vy = Math.sin(a) * sp;
      this.hue = hue;
      this.size = rand(1.6, 3.6);
      this.life = rand(0.55, 1.05);
      this.maxLife = this.life;
    }

    update(dt) {
      this.life -= dt;
      this.vx *= Math.pow(0.22, dt);
      this.vy *= Math.pow(0.22, dt);
      this.vy -= 14 * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    }

    draw(ctx) {
      const ratio = Math.max(0, this.life / this.maxLife);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `hsla(${this.hue}, 100%, 84%, ${ratio})`;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size * ratio, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  class Bubble {
    constructor(x, y) {
      this.reset(x, y);
    }

    reset(x, y) {
      this.x = x;
      this.y = y;
      this.r = rand(1.6, 5.2);
      this.vy = rand(18, 46);
      this.phase = rand(0, Math.PI * 2);
      this.alpha = rand(0.16, 0.44);
    }

    update(dt, width, height, config) {
      this.phase += dt * 2.2;
      this.y -= this.vy * dt;
      this.x += Math.sin(this.phase) * (10 + config.currentSpeed * 8) * dt;
      if (this.y < height * 0.14) {
        this.reset(rand(0, width), height + rand(4, 30));
      }
    }

    draw(ctx) {
      ctx.save();
      ctx.strokeStyle = `rgba(195, 240, 255, ${this.alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 255, 255, ${this.alpha * 0.8})`;
      ctx.beginPath();
      ctx.arc(this.x - this.r * 0.32, this.y - this.r * 0.32, this.r * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  class RainDrop {
    constructor(width, surfaceY) {
      this.reset(width, surfaceY, true);
    }

    reset(width, surfaceY, randomY) {
      this.x = rand(-40, width + 120);
      this.y = randomY ? rand(-surfaceY, surfaceY) : rand(-60, -10);
      this.len = rand(12, 26);
      this.speed = rand(460, 720);
      this.alpha = rand(0.28, 0.62);
    }

    update(dt, width, surfaceY, onSplash) {
      this.x -= this.speed * 0.24 * dt;
      this.y += this.speed * dt;
      if (this.y >= surfaceY) {
        if (onSplash && Math.random() < 0.32) onSplash(this.x, surfaceY);
        this.reset(width, surfaceY, false);
      }
    }

    draw(ctx) {
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(this.x + this.len * 0.24, this.y - this.len);
      ctx.strokeStyle = `rgba(145, 215, 255, ${this.alpha})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  class ShootingStar {
    constructor(width, surfaceY) {
      this.x = rand(width * 0.15, width * 0.95);
      this.y = rand(8, surfaceY * 0.55);
      this.vx = -rand(260, 440);
      this.vy = rand(70, 140);
      this.life = rand(0.55, 0.95);
      this.maxLife = this.life;
    }

    update(dt) {
      this.life -= dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    }

    draw(ctx) {
      const a = Math.max(0, this.life / this.maxLife);
      const tx = this.x - this.vx * 0.22;
      const ty = this.y - this.vy * 0.22;
      const g = ctx.createLinearGradient(this.x, this.y, tx, ty);
      g.addColorStop(0, `rgba(255, 255, 255, ${a})`);
      g.addColorStop(0.45, `rgba(206, 165, 255, ${a * 0.7})`);
      g.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = g;
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.restore();
    }
  }

  global.AbyssCreatures = {
    JELLY_PALETTES,
    Jellyfish,
    NeonFish,
    MantaRay,
    KelpStrand,
    FoodOrb,
    Ripple,
    SparkleParticle,
    Bubble,
    RainDrop,
    ShootingStar
  };
})(window);
