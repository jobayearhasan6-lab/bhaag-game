/* =========================================================
   BHAAG! — ফেজ ২: ছাদে পার্কোর ধাওয়া ও পাল্টা প্র্যাঙ্ক ইঞ্জিন (ধাপ ৮)
   টিনের চাল পার্কোর • ডাবল জাম্প + কয়োটি টাইম • স্লাইড • টার্বো ড্যাশ • কলার খোসা ও মরিচ ধোঁয়া কম্বো
   ========================================================= */

(function (global) {
  'use strict';

  const TIN_PALETTES = [
    { top: '#4f8580', ridge: '#325b58', wall: '#d89b6a', trim: '#7c3f1c' },
    { top: '#b86246', ridge: '#863c27', wall: '#e2b67f', trim: '#6b3214' },
    { top: '#5a7d96', ridge: '#3b576b', wall: '#d6a47c', trim: '#5c3119' },
    { top: '#6c8754', ridge: '#486034', wall: '#dfb17a', trim: '#6e3b1b' }
  ];

  const BhaagChase = {
    cfg: null,
    assets: null,
    audio: null,
    heist: null,
    carry: null,
    up: null,
    callbacks: {},

    // ফেজ স্টেট: 'running' | 'won' | 'caught'
    mode: 'running',
    endTimer: 0,
    endReason: '',
    time: 0,

    // হিট-স্টপ (কার্টুন স্লো-মো) ও স্ক্রিন শেক
    hitStopTimer: 0,
    shakeTime: 0,
    shakePower: 0,

    // স্ক্রোল ও দূরত্ব ট্র্যাকিং
    worldX: 0,
    targetDist: 2300,
    runSpeed: 400,
    bgScroll: 0,
    finishSpawned: false,
    finishWorldX: 2400,

    // নায়কের ফিজিক্স স্টেট (স্ক্রিনে স্থির X = 640-এর আশেপাশে, ওয়ার্ল্ড বাঁয়ে সরে)
    hero: {
      screenX: 640,
      y: 540,
      vy: 0,
      grounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      jumpsLeft: 2,
      sliding: false,
      slideTimer: 0,
      dashing: false,
      dashTimer: 0,
      dashCooldown: 0,
      stumbleTimer: 0,
      invulnTimer: 0,
      runCycle: 0,
      stepTimer: 0,
      squashX: 1,
      squashY: 1,
      prevJump: false,
      prevSlide: false,
      prevDash: false,
      prevPrank: false,
      afterimages: []
    },

    // ধাওয়াকারী ১: ঝাঁটা হাতে দোকানদার (হিরোর পেছনে দূরত্ব: chaserDist > 0 মানে পেছনে)
    keeper: {
      distBehind: 265,
      y: 540,
      vy: 0,
      stunTimer: 0,
      slipSpin: 0,
      runCycle: 0
    },

    // ধাওয়াকারী ২: পাড়ার কুকুর
    dog: {
      active: false,
      distBehind: 420,
      y: 540,
      vy: 0,
      stunTimer: 0,
      slipSpin: 0,
      runCycle: 0,
      barkTimer: 2.5
    },

    // ওয়ার্ল্ড অবজেক্টসমূহ
    roofs: [],
    obstacles: [],
    coins: [],
    pickups: [],
    traps: [],
    particles: [],
    smokeClouds: [],
    floatTexts: [],
    birds: [],
    lastGeneratedX: 0,

    // স্কোর, প্র্যাঙ্ক ও কম্বো
    potsStolen: 1,
    coinsEarned: 0,
    prankCharges: 3,
    pranksHit: 0,
    combo: 1,
    maxCombo: 1,
    comboTimer: 0,
    stumbleCount: 0,

    /* =========================================================
       ১. ইনিশিয়ালাইজেশন ও লেভেল জেনারেটর
       ========================================================= */
    init: function (heistConfig, carryData, upgradeStats, callbacks) {
      this.cfg = global.BhaagConfig;
      this.assets = global.BhaagAssets;
      this.audio = global.BhaagAudio;
      this.heist = heistConfig || this.cfg.getHeistConfig(1);
      this.carry = carryData || {};
      this.up = upgradeStats || this.cfg.getUpgradeStats({});
      this.callbacks = callbacks || {};

      const cCfg = this.heist.chase;
      const baseRoofY = this.cfg.WORLD.CHASE_BASE_ROOF_Y;

      this.mode = 'running';
      this.endTimer = 0;
      this.endReason = '';
      this.time = 0;
      this.hitStopTimer = 0;
      this.shakeTime = 0;
      this.shakePower = 0;

      this.worldX = 0;
      this.targetDist = cCfg.distance;
      this.finishWorldX = this.targetDist + 560;
      this.finishSpawned = false;
      this.runSpeed = cCfg.baseSpeed * (this.carry.chaseSpeedMult || 1.0);
      this.bgScroll = 0;

      this.potsStolen = Math.max(1, this.carry.potsStolen || 1);
      this.coinsEarned = Math.max(0, this.carry.coinsEarned || 0);
      this.prankCharges = this.up.prankCharges || 3;
      this.pranksHit = 0;
      this.combo = 1;
      this.maxCombo = 1;
      this.comboTimer = 0;
      this.stumbleCount = 0;

      this.hero = {
        screenX: 615,
        y: baseRoofY,
        vy: 0,
        grounded: true,
        coyoteTimer: this.cfg.PHYSICS.coyoteTime,
        jumpBufferTimer: 0,
        jumpsLeft: 2,
        sliding: false,
        slideTimer: 0,
        dashing: false,
        dashTimer: 0,
        dashCooldown: 0,
        stumbleTimer: 0,
        invulnTimer: 0,
        runCycle: 0,
        stepTimer: 0,
        squashX: 1,
        squashY: 1,
        prevJump: false,
        prevSlide: false,
        prevDash: false,
        prevPrank: false,
        afterimages: []
      };

      // স্নিক বোনাস নিয়ে পালালে দোকানদার একটু বেশি দূরে থাকবে, আর ধরা পড়ে শুরু করলে কাছে!
      const startGap = this.carry.spottedStart ? 215 : 305;
      this.keeper = {
        distBehind: startGap,
        y: baseRoofY,
        vy: 0,
        stunTimer: 0,
        slipSpin: 0,
        runCycle: 0
      };

      this.dog = {
        active: false,
        distBehind: startGap + 150,
        y: baseRoofY,
        vy: 0,
        stunTimer: 0,
        slipSpin: 0,
        runCycle: 0,
        barkTimer: 1.8
      };

      this.roofs = [];
      this.obstacles = [];
      this.coins = [];
      this.pickups = [];
      this.traps = [];
      this.particles = [];
      this.smokeClouds = [];
      this.floatTexts = [];

      // সূর্যাস্তের আকাশে উড়ন্ত পায়রা
      this.birds = [];
      for (let i = 0; i < 6; i++) {
        this.birds.push({
          x: Math.random() * 1280,
          y: 75 + Math.random() * 145,
          speed: 35 + Math.random() * 40,
          scale: 0.65 + Math.random() * 0.55,
          phase: Math.random() * Math.PI * 2
        });
      }

      // শুরুর নিরাপদ লম্বা টিনের চাল (যাতে প্লেয়ার ১.৫ সেকেন্ড সেট হতে পারে)
      this.roofs.push({
        x: -260,
        w: 1380,
        y: baseRoofY,
        palette: TIN_PALETTES[0],
        isSafeHouse: false,
        hasPlankBefore: false
      });
      this.lastGeneratedX = 1120;

      // শুরুর কয়েন আর্ক (খেলোয়াড়কে ছন্দে আনার জন্য)
      this._spawnCoinArc(860, baseRoofY - 120, 5, 42, 42);

      this._ensureWorldAhead();
      this._emitHud();
    },

    /* =========================================================
       ২. প্রোসিডিউরাল টিনের চাল, কাঠের তক্তা, বাধা ও কয়েন জেনারেটর
       ========================================================= */
    _ensureWorldAhead: function () {
      const needUntil = this.worldX + 2050;
      const cCfg = this.heist.chase;
      const baseY = this.cfg.WORLD.CHASE_BASE_ROOF_Y;

      while (this.lastGeneratedX < needUntil && !this.finishSpawned) {
        // ফিনিশ লাইনে পৌঁছালে সেফ হাউস ছাদ বসাও!
        if (this.lastGeneratedX >= this.finishWorldX - 200) {
          const bridgeGap = 120;
          const safeX = this.lastGeneratedX + bridgeGap;
          this.roofs.push({
            x: safeX,
            w: 1150,
            y: baseY - 14,
            palette: TIN_PALETTES[3],
            isSafeHouse: true,
            plankX: this.lastGeneratedX - 18,
            plankW: bridgeGap + 36,
            plankY: baseY - 6
          });
          this.finishWorldX = safeX + 240;
          this.finishSpawned = true;
          this.lastGeneratedX = safeX + 1150;
          break;
        }

        const prevRoof = this.roofs[this.roofs.length - 1];
        const prevY = prevRoof ? prevRoof.y : baseY;

        // গ্যাপ ও কাঠের তক্তা ব্রিজ (৩০% গ্যাপে তক্তা ব্রিজ থাকবে, বাকি ৭০% জাম্প গ্যাপ)
        const hasPlank = Math.random() < 0.34;
        const gapW = hasPlank ? (145 + Math.random() * 55) : (125 + Math.random() * 75);
        const roofW = 460 + Math.random() * 380;
        const deltaY = (Math.random() - 0.5) * 76;
        const roofY = Math.max(465, Math.min(572, prevY + deltaY));
        const roofX = this.lastGeneratedX + gapW;
        const pal = TIN_PALETTES[this.roofs.length % TIN_PALETTES.length];

        const roof = {
          x: roofX,
          w: roofW,
          y: roofY,
          palette: pal,
          isSafeHouse: false,
          plankX: hasPlank ? this.lastGeneratedX - 16 : 0,
          plankW: hasPlank ? gapW + 32 : 0,
          plankY: hasPlank ? (prevY + roofY) * 0.5 : 0
        };
        this.roofs.push(roof);

        // গ্যাপের ওপর সোনালি কয়েন আর্ক
        if (!hasPlank) {
          this._spawnCoinArc(this.lastGeneratedX + gapW * 0.5, Math.min(prevY, roofY) - 115, 5, 38, 46);
        } else {
          this._spawnCoinRow(this.lastGeneratedX + 25, roof.plankY - 48, 4, 42);
        }

        // এই ছাদের ওপর বাধা (মাটির কলস / কাপড়ের দড়ি / বাক্স) ও মাঝে মাঝে প্র্যাঙ্ক রিফিল
        let cursor = roofX + 165;
        const safeEnd = roofX + roofW - 145;
        while (cursor < safeEnd) {
          const roll = Math.random();
          if (roll < 0.44) {
            // কাপড়ের দড়ি (SLIDE করে নিচ দিয়ে যাওয়া যাবে বা ওপরে লাফ দেওয়া যাবে)
            this.obstacles.push({
              type: 'clothesline',
              x: cursor,
              y: roofY,
              w: 96,
              h: 132,
              clearY: roofY - 78, // স্লাইড করলে মাথার ওপর দিয়ে নিরাপদে পার হবে
              hit: false
            });
            // নিচে স্লাইড কয়েন
            this._spawnCoinRow(cursor - 45, roofY - 34, 3, 45);
          } else if (roll < 0.86) {
            // মাটির কলস বা কাঠের বাক্স (JUMP করে পার হতে হবে)
            const isClay = Math.random() < 0.65;
            this.obstacles.push({
              type: isClay ? 'claypots' : 'crate',
              x: cursor,
              y: roofY,
              w: isClay ? 74 : 76,
              h: isClay ? 68 : 66,
              hit: false
            });
            this._spawnCoinArc(cursor, roofY - 128, 3, 42, 30);
          } else {
            // মাঝে মাঝে এক্সট্রা কলার খোসা প্যাক (+1 PRANK রিফিল!)
            this.pickups.push({
              type: 'prank',
              x: cursor,
              y: roofY - 56,
              taken: false,
              phase: Math.random() * Math.PI * 2
            });
          }

          cursor += cCfg.obstacleGapMin + Math.random() * (cCfg.obstacleGapMax - cCfg.obstacleGapMin);
        }

        this.lastGeneratedX = roofX + roofW;
      }
    },

    _spawnCoinArc: function (centerX, peakY, count, spacing, arcHeight) {
      const half = (count - 1) * 0.5;
      for (let i = 0; i < count; i++) {
        const norm = half > 0 ? (i - half) / half : 0;
        this.coins.push({
          x: centerX + (i - half) * spacing,
          y: peakY + norm * norm * arcHeight,
          taken: false,
          phase: i * 0.55
        });
      }
    },

    _spawnCoinRow: function (startX, y, count, spacing) {
      for (let i = 0; i < count; i++) {
        this.coins.push({
          x: startX + i * spacing,
          y: y,
          taken: false,
          phase: i * 0.45
        });
      }
    },

    /* =========================================================
       ৩. প্রতি ফ্রেম আপডেট (৬০ FPS ফিজিক্স, প্র্যাঙ্ক ও AI)
       ========================================================= */
    update: function (dtSeconds, input) {
      const rawDt = Math.min(Math.max(dtSeconds || 0, 0), 0.055);
      if (rawDt <= 0) return;

      // হিট-স্টপ (প্র্যাঙ্ক হিট হলে ০.০৭৫ সে. নাটকীয় স্লো-মো!)
      let dt = rawDt;
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
        dt = rawDt * 0.16;
      }

      this.time += dt;
      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - rawDt);
      }

      this._updateBirds(dt);
      this._updateParticles(dt);

      // শেষ হওয়ার নাটকীয় অ্যানিমেশন (জয় বা ধরা পড়া)
      if (this.mode !== 'running') {
        this.endTimer -= rawDt;
        if (this.mode === 'won') {
          this.hero.runCycle += dt * 10;
          this.hero.y = this._getGroundYAt(this.worldX + this.hero.screenX) || this.hero.y;
        }
        if (this.endTimer <= 0) {
          this._finishChase();
        }
        this._emitHud();
        return;
      }

      const inp = input || {};
      const P = this.cfg.PHYSICS;
      const cCfg = this.heist.chase;
      const h = this.hero;

      // ১. বাটন এজ-ডিটেকশন
      const jumpDown = Boolean(inp.jump);
      const slideDown = Boolean(inp.slide);
      const dashDown = Boolean(inp.dash);
      const prankDown = Boolean(inp.prank);

      const jumpPressed = jumpDown && !h.prevJump;
      const slidePressed = slideDown && !h.prevSlide;
      const dashPressed = dashDown && !h.prevDash;
      const prankPressed = prankDown && !h.prevPrank;

      h.prevJump = jumpDown;
      h.prevSlide = slideDown;
      h.prevDash = dashDown;
      h.prevPrank = prankDown;

      // জাম্প বাফার (মাটিতে নামার ০.১৪ সে. আগে চাপলেও নিখুঁত লাফ!)
      if (jumpPressed) {
        h.jumpBufferTimer = P.jumpBufferTime;
      } else if (h.jumpBufferTimer > 0) {
        h.jumpBufferTimer = Math.max(0, h.jumpBufferTimer - dt);
      }

      // ২. কম্বো টাইমার ও কুলডাউন আপডেট
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          this.combo = 1;
        }
      }
      if (h.dashCooldown > 0) h.dashCooldown = Math.max(0, h.dashCooldown - dt);
      if (h.stumbleTimer > 0) h.stumbleTimer = Math.max(0, h.stumbleTimer - dt);
      if (h.invulnTimer > 0) h.invulnTimer = Math.max(0, h.invulnTimer - dt);

      // স্কোয়াশ-স্ট্রেচ রিকভারি
      const relax = 1 - Math.exp(-13 * dt);
      h.squashX += (1 - h.squashX) * relax;
      h.squashY += (1 - h.squashY) * relax;

      // ৩. স্পিড ক্যালকুলেশন (দূরত্ব বাড়ার সাথে গতি বাড়বে + টার্বো ড্যাশ / স্টাম্বল)
      const progress = Math.min(1, this.worldX / Math.max(1, this.targetDist));
      const baseTarget =
        (cCfg.baseSpeed + (cCfg.maxSpeed - cCfg.baseSpeed) * progress) *
        (this.carry.chaseSpeedMult || 1.0);

      // টার্বো ড্যাশ ট্রিগার
      if (dashPressed && h.dashCooldown <= 0 && !h.dashing) {
        h.dashing = true;
        h.dashTimer = this.up.dashDuration;
        h.dashCooldown = this.up.dashCooldown;
        h.sliding = false;
        h.stumbleTimer = 0;
        h.squashX = 1.3;
        h.squashY = 0.78;
        if (this.audio) this.audio.playDash();
        this._spawnSpeedBurst(h.screenX - 30, h.y - 65, 14);
        this._addFloatText(h.screenX + 20, h.y - 160, 'TURBO DASH!', '#7ee336');
      }

      if (h.dashing) {
        h.dashTimer -= dt;
        if (h.dashTimer <= 0) h.dashing = false;
      }

      let desiredSpeed = baseTarget;
      if (h.dashing) desiredSpeed += this.up.dashSpeedBoost;
      else if (h.stumbleTimer > 0) desiredSpeed *= 0.56;

      this.runSpeed += (desiredSpeed - this.runSpeed) * (1 - Math.exp(-8 * dt));
      this.worldX += this.runSpeed * dt;
      this.bgScroll += this.runSpeed * 0.18 * dt;

      // ৪. স্লাইড (SLIDE)
      if (slidePressed && !h.sliding) {
        h.sliding = true;
        h.slideTimer = P.slideDuration;
        if (!h.grounded && h.vy < 460) {
          // আকাশে স্লাইড চাপলে ফাস্ট-ফল!
          h.vy = 620;
        }
        h.squashX = 1.28;
        h.squashY = 0.65;
        if (this.audio) this.audio.playSlide();
        this._spawnDust(h.screenX - 24, h.y - 6, 8);
      }

      if (h.sliding) {
        h.slideTimer -= dt;
        if (!slideDown && h.slideTimer < P.slideDuration * 0.45) {
          h.sliding = false;
        } else if (h.slideTimer <= 0) {
          h.sliding = false;
        }
      }

      // ৫. জাম্প ও ডাবল জাম্প (Coyote Time + Jump Buffer)
      if (h.grounded) {
        h.coyoteTimer = P.coyoteTime;
        h.jumpsLeft = 2;
      } else if (h.coyoteTimer > 0) {
        h.coyoteTimer = Math.max(0, h.coyoteTimer - dt);
      }

      if (h.jumpBufferTimer > 0) {
        if (h.coyoteTimer > 0) {
          // প্রথম লাফ
          h.vy = P.jumpVelocity;
          h.grounded = false;
          h.coyoteTimer = 0;
          h.jumpBufferTimer = 0;
          h.jumpsLeft = 1;
          h.sliding = false;
          h.squashX = 0.78;
          h.squashY = 1.28;
          if (this.audio) this.audio.playJump(false);
          this._spawnDust(h.screenX, h.y - 4, 9);
        } else if (h.jumpsLeft > 0) {
          // ডাবল জাম্প!
          h.vy = P.doubleJumpVelocity;
          h.jumpBufferTimer = 0;
          h.jumpsLeft = 0;
          h.sliding = false;
          h.squashX = 0.8;
          h.squashY = 1.24;
          if (this.audio) this.audio.playJump(true);
          this._spawnSparkles(h.screenX, h.y - 12, 10, '#ffe45e');
        }
      }

      // ৬. গ্র্যাভিটি ও ছাদের ওপর ল্যান্ডিং চেক
      const prevY = h.y;
      const heroWorldX = this.worldX + h.screenX;
      h.vy += P.gravity * dt;
      h.y += h.vy * dt;

      const groundY = this._getGroundYAt(heroWorldX);
      if (groundY !== null && prevY <= groundY + 26 && h.y >= groundY && h.vy >= 0) {
        if (!h.grounded) {
          h.squashX = 1.24;
          h.squashY = 0.78;
          this._spawnDust(h.screenX, groundY - 4, 7);
        }
        h.y = groundY;
        h.vy = 0;
        h.grounded = true;
      } else if (groundY === null || h.y < groundY - 4) {
        h.grounded = false;
      }

      // দৌড়ের অ্যানিমেশন, পায়ের ধুলো ও ড্যাশ আফটার-ইমেজ
      if (h.grounded) {
        h.runCycle += dt * (11 + (this.runSpeed / 420) * 5.5);
        h.stepTimer -= dt;
        if (h.stepTimer <= 0) {
          h.stepTimer = h.sliding ? 0.14 : 0.22;
          if (this.audio && !h.sliding) this.audio.playFootstep(false);
          this._spawnDust(h.screenX - 24, h.y - 4, h.sliding ? 4 : 2);
        }
      }

      if (h.dashing && Math.random() < 0.7) {
        h.afterimages.push({ x: h.screenX, y: h.y, alpha: 0.55 });
      }
      for (let ai = h.afterimages.length - 1; ai >= 0; ai--) {
        h.afterimages[ai].x -= this.runSpeed * dt * 0.55;
        h.afterimages[ai].alpha -= dt * 2.4;
        if (h.afterimages[ai].alpha <= 0) h.afterimages.splice(ai, 1);
      }

      // ছাদের ফাঁকে নিচে পড়ে গেলে গেম ওভার
      if (h.y > this.cfg.WORLD.H + 140) {
        this._triggerCaught('fell_gap');
        return;
      }

      // ৭. পাল্টা প্র্যাঙ্ক (PRANK: কলার খোসা + মরিচ ধোঁয়া)
      if (prankPressed) {
        this._dropPrankTrap(heroWorldX);
      }

      // ৮. সেফ হাউস ফিনিশ লাইন চেক!
      if (this.finishSpawned && heroWorldX >= this.finishWorldX) {
        this._triggerWin();
        return;
      }

      // ৯. কয়েন, প্র্যাঙ্ক পিকআপ, বাধা ও ট্র্যাপ আপডেট
      this._updateCoinsAndPickups(heroWorldX);
      this._updateObstacles(heroWorldX);
      this._updateChasersAndTraps(dt, heroWorldX, progress);

      // ১০. সামনে নতুন ছাদ তৈরি ও পেছনের পুরোনো অবজেক্ট ক্লিনআপ
      this._ensureWorldAhead();
      this._cleanupBehind();
      this._emitHud();
    },

    _dropPrankTrap: function (heroWorldX) {
      if (this.prankCharges <= 0) {
        if (this.audio) this.audio.playError();
        this._addFloatText(this.hero.screenX, this.hero.y - 165, 'প্র্যাঙ্ক শেষ!', '#fca5a5');
        return;
      }

      this.prankCharges -= 1;
      const dropX = heroWorldX - 38;
      const gY = this._getGroundYAt(dropX) || this.hero.y;
      const hasChili = Boolean(this.up.chiliEnabled);

      this.traps.push({
        x: dropX,
        y: gY,
        hasChili: hasChili,
        triggeredKeeper: false,
        triggeredDog: false,
        life: 6.0,
        bounce: 1.0
      });

      if (this.audio) this.audio.playPrankDrop();
      this._spawnSparkles(this.hero.screenX - 28, this.hero.y - 30, 8, hasChili ? '#ff5733' : '#ffe45e');

      // মরিচ ধোঁয়া আনলক থাকলে সাথে সাথেই কার্টুন POOF! ধোঁয়ার মেঘ ছাড়বে
      if (hasChili) {
        this.smokeClouds.push({
          worldX: dropX - 15,
          y: gY - 46,
          r: 34,
          maxR: 98,
          life: 1.15,
          maxLife: 1.15,
          label: 'POOF!'
        });
      }
    },

    _updateChasersAndTraps: function (dt, heroWorldX, progress) {
      const cCfg = this.heist.chase;
      const k = this.keeper;
      const d = this.dog;
      const h = this.hero;

      // পাড়ার কুকুর নির্ধারিত দূরত্বে ঘেউ ঘেউ করে ধাওয়ায় যোগ দেবে!
      if (!d.active && progress >= cCfg.dogStartsAtRatio) {
        d.active = true;
        d.distBehind = k.distBehind + 150;
        d.y = this._getGroundYAt(heroWorldX - d.distBehind) || this.cfg.WORLD.CHASE_BASE_ROOF_Y;
        if (this.audio) this.audio.playDogBark();
        if (typeof this.callbacks.onCallout === 'function') {
          this.callbacks.onCallout('পাড়ার কুকুরও পিছু নিয়েছে! 🐕', 1200);
        }
      }

      // ১. দোকানদারের মুভমেন্ট ও স্টান ফিজিক্স
      if (k.stunTimer > 0) {
        k.stunTimer = Math.max(0, k.stunTimer - dt);
        k.distBehind = Math.min(540, k.distBehind + 175 * dt);
        k.slipSpin += dt * 9;
      } else {
        k.slipSpin = 0;
        k.runCycle += dt * 15;
        let closeRate = 24 * cCfg.chaserPressure;
        if (h.stumbleTimer > 0) closeRate += 175;
        if (h.dashing) closeRate -= 210;
        k.distBehind -= closeRate * dt;
        // প্রাকৃতিক ব্যালেন্স: খুব দূরে গেলে রাবার-ব্যান্ড করে ফিরে আসবে, তবে স্টান থাকলে নয়
        if (k.distBehind > 440) k.distBehind -= 55 * dt;
        k.distBehind = Math.min(540, k.distBehind);
      }

      const keeperWorldX = heroWorldX - k.distBehind;
      const keeperGround = this._getGroundYAt(keeperWorldX);
      if (keeperGround !== null) {
        k.y += (keeperGround - k.y) * (1 - Math.exp(-14 * dt));
      } else {
        // গ্যাপের ওপর দিয়ে দোকানদার লাফ দিয়ে পার হবে
        k.y += (this.cfg.WORLD.CHASE_BASE_ROOF_Y - 58 - k.y) * (1 - Math.exp(-9 * dt));
      }

      // ২. কুকুরের মুভমেন্ট ও স্টান ফিজিক্স
      if (d.active) {
        if (d.stunTimer > 0) {
          d.stunTimer = Math.max(0, d.stunTimer - dt);
          d.distBehind = Math.min(580, d.distBehind + 195 * dt);
          d.slipSpin += dt * 12;
        } else {
          d.slipSpin = 0;
          d.runCycle += dt * 19;
          d.barkTimer -= dt;
          if (d.barkTimer <= 0 && d.distBehind < 320) {
            d.barkTimer = 3.2 + Math.random() * 2.4;
            if (this.audio) this.audio.playDogBark();
          }
          let dogClose = 32 * cCfg.chaserPressure;
          if (h.stumbleTimer > 0) dogClose += 185;
          if (h.dashing) dogClose -= 225;
          d.distBehind -= dogClose * dt;
          if (d.distBehind > 480) d.distBehind -= 65 * dt;
          d.distBehind = Math.min(580, d.distBehind);
        }

        const dogWorldX = heroWorldX - d.distBehind;
        const dogGround = this._getGroundYAt(dogWorldX);
        if (dogGround !== null) {
          d.y += (dogGround - d.y) * (1 - Math.exp(-16 * dt));
        } else {
          d.y += (this.cfg.WORLD.CHASE_BASE_ROOF_Y - 68 - d.y) * (1 - Math.exp(-10 * dt));
        }
      }

      // ৩. প্র্যাঙ্ক ট্র্যাপ কলিশন চেক (দোকানদার ও কুকুরের সাথে!)
      for (let i = this.traps.length - 1; i >= 0; i--) {
        const tr = this.traps[i];
        tr.life -= dt;
        if (tr.bounce > 0) tr.bounce = Math.max(0, tr.bounce - dt * 5);

        const hitRadius = tr.hasChili ? 78 : 54;

        // দোকানদার আছাড় খেল!
        if (!tr.triggeredKeeper && k.stunTimer <= 0.15 && Math.abs(keeperWorldX - tr.x) < hitRadius) {
          tr.triggeredKeeper = true;
          this._onPrankHit('keeper', tr);
        }

        // কুকুর আছাড় খেল!
        if (d.active && !tr.triggeredDog && d.stunTimer <= 0.15 && Math.abs((heroWorldX - d.distBehind) - tr.x) < hitRadius + 10) {
          tr.triggeredDog = true;
          this._onPrankHit('dog', tr);
        }

        const expired = tr.life <= 0 || (tr.triggeredKeeper && (!d.active || tr.triggeredDog)) || tr.x < this.worldX - 240;
        if (expired) {
          this.traps.splice(i, 1);
        }
      }

      // ৪. ধরা পড়া চেক (দোকানদার বা কুকুর একদম গায়ে লেগে গেলে!)
      if (h.invulnTimer <= 0 && !h.dashing) {
        if (k.stunTimer <= 0 && k.distBehind <= 56) {
          this._triggerCaught('keeper_caught');
          return;
        }
        if (d.active && d.stunTimer <= 0 && d.distBehind <= 52) {
          this._triggerCaught('dog_caught');
          return;
        }
      }
    },

    _onPrankHit: function (target, trap) {
      this.pranksHit += 1;
      this.combo = Math.min(8, this.combo + 1);
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.comboTimer = 4.6;

      const bonus = Math.round(this.up.prankCoinBonus * (1 + (this.combo - 1) * 0.35));
      this.coinsEarned += bonus;

      // হিট-স্টপ ও স্ক্রিন শেক (প্রিমিয়াম কমেডি জুস!)
      this.hitStopTimer = 0.075;
      this.shakeTime = 0.32;
      this.shakePower = 11;

      const screenHitX = trap.x - this.worldX;
      const screenHitY = trap.y - 45;

      if (target === 'keeper') {
        this.keeper.stunTimer = this.up.stunDuration;
        this.keeper.distBehind = Math.min(520, this.keeper.distBehind + this.up.prankPushback);
      } else {
        this.dog.stunTimer = this.up.stunDuration + 0.25;
        this.dog.distBehind = Math.min(560, this.dog.distBehind + this.up.prankPushback * 1.1);
      }

      if (trap.hasChili) {
        if (this.audio) this.audio.playChiliPoof();
        this.smokeClouds.push({
          worldX: trap.x,
          y: trap.y - 55,
          r: 42,
          maxR: 125,
          life: 1.0,
          maxLife: 1.0,
          label: 'POOF!'
        });
        this._spawnSparkles(screenHitX, screenHitY, 18, '#ff4d2e');
      } else {
        if (this.audio) this.audio.playPrankSlip(this.combo);
        this.smokeClouds.push({
          worldX: trap.x,
          y: trap.y - 45,
          r: 28,
          maxR: 88,
          life: 0.78,
          maxLife: 0.78,
          label: 'SLIP!'
        });
        this._spawnSparkles(screenHitX, screenHitY, 14, '#ffe45e');
      }

      this._addFloatText(screenHitX, screenHitY - 52, 'x' + this.combo + ' +' + bonus + '!', '#ffe45e');

      if (typeof this.callbacks.onCallout === 'function') {
        const pool = trap.hasChili ? this.cfg.COMEDY_LINES.prankChili : this.cfg.COMEDY_LINES.prankSlip;
        const txt = this.combo >= 3
          ? 'x' + this.combo + ' COMBO! ' + this.cfg.COMEDY_LINES.pick(pool)
          : this.cfg.COMEDY_LINES.pick(pool);
        this.callbacks.onCallout(txt, 1150);
      }
    },

    _updateCoinsAndPickups: function (heroWorldX) {
      const h = this.hero;
      const heroMidY = h.y - (h.sliding ? 46 : 86);

      for (let i = this.coins.length - 1; i >= 0; i--) {
        const c = this.coins[i];
        if (c.taken) continue;
        const dx = heroWorldX - c.x;
        const dy = heroMidY - c.y;
        if (dx * dx + dy * dy < 66 * 66) {
          c.taken = true;
          const val = 10 * this.combo;
          this.coinsEarned += val;
          if (this.audio) this.audio.playCoin(this.combo);
          this._spawnSparkles(c.x - this.worldX, c.y, 6, '#ffe45e');
          this._addFloatText(c.x - this.worldX, c.y - 24, '+' + val, '#ffe45e');
        }
      }

      for (let j = this.pickups.length - 1; j >= 0; j--) {
        const pk = this.pickups[j];
        if (pk.taken) continue;
        const dx = heroWorldX - pk.x;
        const dy = heroMidY - pk.y;
        if (dx * dx + dy * dy < 72 * 72) {
          pk.taken = true;
          this.prankCharges += 1;
          if (this.audio) this.audio.playBuy();
          this._spawnSparkles(pk.x - this.worldX, pk.y, 12, '#ffe45e');
          this._addFloatText(pk.x - this.worldX, pk.y - 30, '+1 PRANK!', '#7ee336');
        }
      }
    },

    _updateObstacles: function (heroWorldX) {
      const h = this.hero;
      const forgive = this.cfg.PHYSICS.hitboxForgiveness || 0.76;

      // নায়কের ন্যায্য হিটবক্স
      const heroHalfW = 28 * forgive;
      const heroH = h.sliding ? 62 : 126;
      const heroTop = h.y - heroH;
      const heroBottom = h.y - 6;

      for (let i = 0; i < this.obstacles.length; i++) {
        const ob = this.obstacles[i];
        if (ob.hit) continue;

        const obHalfW = (ob.w * 0.5) * forgive;
        if (Math.abs(heroWorldX - ob.x) > heroHalfW + obHalfW) continue;

        let collided = false;
        if (ob.type === 'clothesline') {
          // কাপড়ের দড়ি: ওপরের কাপড় ঝোলে (clearY এর ওপরে) -> স্লাইড করলে নিরাপদ!
          const clothBottom = ob.clearY;
          const clothTop = ob.y - ob.h;
          if (heroTop < clothBottom && heroBottom > clothTop) {
            collided = true;
          }
        } else {
          // নিচের মাটির কলস / বাক্স: লাফ দিয়ে ওপরে থাকলে নিরাপদ!
          const obTop = ob.y - ob.h * forgive;
          if (heroBottom > obTop && heroTop < ob.y) {
            collided = true;
          }
        }

        if (collided) {
          ob.hit = true;
          if (h.dashing) {
            // টার্বো ড্যাশ চলাকালীন বাধা গুঁড়িয়ে দিয়ে বোনাস কয়েন!
            this.coinsEarned += 25;
            this.shakeTime = 0.16;
            this.shakePower = 6;
            if (this.audio) this.audio.playPrankDrop();
            this._spawnSparkles(ob.x - this.worldX, ob.y - 40, 12, '#ff9f43');
            this._addFloatText(ob.x - this.worldX, ob.y - 80, 'SMASH +25!', '#7ee336');
          } else if (h.invulnTimer <= 0) {
            // হোঁচট খেয়ে গতি কমবে -> দোকানদার কাছে চলে আসবে!
            this.stumbleCount += 1;
            h.stumbleTimer = 0.65;
            h.invulnTimer = 1.05;
            h.squashX = 1.25;
            h.squashY = 0.72;
            this.combo = 1;
            this.comboTimer = 0;
            this.shakeTime = 0.28;
            this.shakePower = 9;
            if (this.audio) this.audio.playStumble();
            this._spawnDust(h.screenX, h.y - 20, 12);
            this._addFloatText(h.screenX, h.y - 145, 'উফ! সাবধান!', '#fca5a5');
          }
        }
      }
    },

    _getGroundYAt: function (worldX) {
      for (let i = 0; i < this.roofs.length; i++) {
        const r = this.roofs[i];
        if (worldX >= r.x - 10 && worldX <= r.x + r.w + 10) {
          return r.y;
        }
        if (r.plankW > 0 && worldX >= r.plankX && worldX <= r.plankX + r.plankW) {
          return r.plankY;
        }
      }
      return null;
    },

    _cleanupBehind: function () {
      const cutX = this.worldX - 650;
      while (this.roofs.length > 2 && this.roofs[0].x + this.roofs[0].w < cutX) {
        this.roofs.shift();
      }
      this.obstacles = this.obstacles.filter(function (o) { return o.x > cutX; });
      this.coins = this.coins.filter(function (c) { return !c.taken && c.x > cutX; });
      this.pickups = this.pickups.filter(function (p) { return !p.taken && p.x > cutX; });
    },

    _triggerWin: function () {
      if (this.mode !== 'running') return;
      this.mode = 'won';
      this.endTimer = 1.2;
      this.endReason = 'escaped';
      this.coinsEarned += this.heist.chase.winBonusCoins || 160;
      if (this.audio) this.audio.playWin();
      this._spawnSparkles(this.hero.screenX, this.hero.y - 90, 28, '#ffe45e');
      if (typeof this.callbacks.onCallout === 'function') {
        this.callbacks.onCallout('সেফ হাউসে পৌঁছে গেছ! 🎉', 1300);
      }
    },

    _triggerCaught: function (reason) {
      if (this.mode !== 'running') return;
      this.mode = 'caught';
      this.endTimer = 1.0;
      this.endReason = reason || 'keeper_caught';
      this.shakeTime = 0.4;
      this.shakePower = 12;
      if (this.audio) this.audio.playCaught();
      if (typeof this.callbacks.onCallout === 'function') {
        const msg =
          reason === 'fell_gap'
            ? 'আহা! ছাদ থেকে পড়ে গেছ!'
            : reason === 'dog_caught'
              ? 'কুকুর লুঙ্গি-হুডি ধরে ফেলেছে!'
              : 'ধরা পড়েছ! ঝাঁটার বাড়ি!';
        this.callbacks.onCallout(msg, 1200);
      }
    },

    _finishChase: function () {
      const won = this.mode === 'won';
      let stars = 0;
      if (won) {
        stars = 1;
        if (this.potsStolen >= 2 || this.pranksHit >= 2) stars = 2;
        if ((this.potsStolen >= 3 || this.maxCombo >= 3) && this.stumbleCount <= 1) stars = 3;
      }

      if (typeof this.callbacks.onFinish === 'function') {
        this.callbacks.onFinish({
          won: won,
          reason: this.endReason,
          potsStolen: this.potsStolen,
          coinsEarned: won ? this.coinsEarned : Math.floor(this.coinsEarned * 0.35),
          pranksHit: this.pranksHit,
          maxCombo: this.maxCombo,
          stars: stars
        });
      }
    },

    _emitHud: function () {
      if (typeof this.callbacks.onHudUpdate !== 'function') return;
      const heroWorldX = this.worldX + this.hero.screenX;
      const totalSpan = Math.max(1, this.finishWorldX);
      const heroPct = Math.max(4, Math.min(98, (heroWorldX / totalSpan) * 100));
      const chaserPct = Math.max(1, Math.min(heroPct - 2, ((heroWorldX - this.keeper.distBehind) / totalSpan) * 100));
      const cdMax = Math.max(0.1, this.up.dashCooldown || 3);
      const dashCooldownPct = Math.round((this.hero.dashCooldown / cdMax) * 100);

      this.callbacks.onHudUpdate({
        heroPct: heroPct,
        chaserPct: chaserPct,
        coinsEarned: this.coinsEarned,
        potsStolen: this.potsStolen,
        combo: this.combo,
        prankCharges: this.prankCharges,
        dashCooldownPct: dashCooldownPct,
        dashReady: this.hero.dashCooldown <= 0
      });
    },

    /* =========================================================
       ৪. ৬০ FPS রেন্ডারিং (৩-স্তরের প্যারালাক্স + টিনের চাল + কার্টুন জুস)
       ========================================================= */
    render: function (ctx, viewW, viewH) {
      if (!ctx || !this.cfg || !this.assets) return;

      const W = this.cfg.WORLD.W;
      const H = this.cfg.WORLD.H;
      const sx = viewW / W;
      const sy = viewH / H;
      const uScale = Math.min(sx, sy);

      let shakeX = 0;
      let shakeY = 0;
      if (this.shakeTime > 0) {
        const mag = this.shakePower * (this.shakeTime / 0.35);
        shakeX = (Math.random() - 0.5) * 2 * mag;
        shakeY = (Math.random() - 0.5) * 2 * mag;
      }

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // ১. সীমলেস প্যারালাক্স স্ক্রলিং সূর্যাস্ত শহরের ব্যাকগ্রাউন্ড (মিররড টাইল যাতে জোড়া না বোঝা যায়!)
      this._drawParallaxBg(ctx, viewW, viewH);

      // ২. আকাশে উড়ন্ত পায়রা
      this._drawBirds(ctx, sx, sy, uScale);

      // ৩. সামনের টিনের চাল, কাঠের তক্তা ব্রিজ ও সেফ হাউস ফিনিশ গেট
      this._drawRooftops(ctx, sx, sy, uScale, viewH);

      // ৪. কয়েন, প্র্যাঙ্ক রিফিল ও বাধা (মাটির কলস, বাক্স, কাপড়ের দড়ি)
      this._drawCoinsAndPickups(ctx, sx, sy, uScale);
      this._drawObstacles(ctx, sx, sy, uScale);

      // ৫. রাস্তায় ফেলা কলার খোসা ট্র্যাপ
      this._drawTraps(ctx, sx, sy, uScale);

      // ৬. ধাওয়াকারী: পাড়ার কুকুর ও ঝাঁটা হাতে দোকানদার (আছাড় স্প্রাইটসহ!)
      this._drawChasers(ctx, sx, sy, uScale);

      // ৭. নায়ক (হাঁড়ি হাতে দৌড়, জাম্প, স্লাইড, টার্বো ড্যাশ আফটার-ইমেজ)
      this._drawHero(ctx, sx, sy, uScale);

      // ৮. কার্টুন POOF! / SLIP! মরিচ ধোঁয়ার মেঘ, পার্টিকল ও ফ্লোটিং টেক্সট
      this._drawSmokeClouds(ctx, sx, sy, uScale);
      this._drawParticles(ctx, sx, sy, uScale);
      this._drawFloatTexts(ctx, sx, sy, uScale);

      // ৯. বিকেল / সন্ধ্যা / রাতের মুড লাইটিং ও টার্বো স্পিড লাইন
      this._drawMoodAndSpeedLines(ctx, viewW, viewH, sx, sy);

      ctx.restore();
    },

    _drawParallaxBg: function (ctx, viewW, viewH) {
      const bg = this.assets.get('bgChase');
      if (!bg || !bg.complete || bg.naturalWidth <= 0) {
        const g = ctx.createLinearGradient(0, 0, 0, viewH);
        g.addColorStop(0, '#f59e6c');
        g.addColorStop(1, '#3b1c0e');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, viewW, viewH);
        return;
      }

      const tileW = Math.max(viewW, viewH * (bg.naturalWidth / bg.naturalHeight));
      const period = tileW * 2;
      const shift = (this.bgScroll * (viewW / this.cfg.WORLD.W)) % period;

      // ৩টি টাইল এঁকে সীমলেস লুপ (প্রতি জোড় টাইল উল্টে দেওয়া যাতে দিগন্ত মসৃণ মেলে)
      for (let idx = -1; idx <= 2; idx++) {
        const drawX = idx * tileW - shift;
        if (drawX + tileW < -10 || drawX > viewW + 10) continue;
        const mirrored = Math.abs(idx) % 2 === 1;
        ctx.save();
        if (mirrored) {
          ctx.translate(drawX + tileW, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(bg, 0, 0, tileW + 2, viewH);
        } else {
          ctx.drawImage(bg, drawX, 0, tileW + 2, viewH);
        }
        ctx.restore();
      }
    },

    _drawRooftops: function (ctx, sx, sy, uScale, viewH) {
      const wx = this.worldX;

      for (let i = 0; i < this.roofs.length; i++) {
        const r = this.roofs[i];

        // কাঠের তক্তা ব্রিজ (গ্যাপের ওপর)
        if (r.plankW > 0) {
          const px = (r.plankX - wx) * sx;
          const py = r.plankY * sy;
          const pw = r.plankW * sx;
          const ph = 18 * sy;
          if (px + pw > -30 && px < this.cfg.WORLD.W * sx + 30) {
            ctx.save();
            ctx.fillStyle = '#9e5d2c';
            ctx.strokeStyle = '#3d1c08';
            ctx.lineWidth = 3 * uScale;
            this._roundRect(ctx, px, py - 4 * sy, pw, ph, 4 * uScale);
            ctx.fill();
            ctx.stroke();

            // কাঠের দাগ ও পেরেক
            ctx.strokeStyle = 'rgba(61, 28, 8, 0.45)';
            ctx.lineWidth = 1.6 * uScale;
            ctx.beginPath();
            ctx.moveTo(px + 8 * sx, py + 4 * sy);
            ctx.lineTo(px + pw - 8 * sx, py + 4 * sy);
            ctx.stroke();
            ctx.restore();
          }
        }

        const rx = (r.x - wx) * sx;
        const ry = r.y * sy;
        const rw = r.w * sx;
        if (rx + rw < -40 || rx > this.cfg.WORLD.W * sx + 40) continue;

        const pal = r.palette || TIN_PALETTES[0];
        const roofThick = 34 * sy;

        ctx.save();

        // ১. নিচের ইটের/প্লাস্টারের দেয়াল
        ctx.fillStyle = pal.wall;
        ctx.fillRect(rx + 6 * sx, ry + roofThick - 4 * sy, rw - 12 * sx, viewH - ry + 40);

        // দেয়ালের শেডিং ও জানালার ডিটেইল
        ctx.fillStyle = 'rgba(48, 22, 10, 0.22)';
        ctx.fillRect(rx + 6 * sx, ry + roofThick - 4 * sy, rw - 12 * sx, 18 * sy);

        const winSpacing = 120 * sx;
        for (let wxOff = 48 * sx; wxOff < rw - 72 * sx; wxOff += winSpacing) {
          ctx.fillStyle = this.heist.flashlightMode ? '#fbbf24' : '#4a291a';
          ctx.strokeStyle = '#38190b';
          ctx.lineWidth = 2.5 * uScale;
          this._roundRect(ctx, rx + wxOff, ry + roofThick + 34 * sy, 38 * sx, 50 * sy, 4 * uScale);
          ctx.fill();
          ctx.stroke();
        }

        // ২. ঢেউখেলানো টিনের চাল (Corrugated Tin Roof — কনসেপ্ট আর্ট স্টাইল)
        ctx.fillStyle = pal.top;
        ctx.strokeStyle = '#38190b';
        ctx.lineWidth = 3.2 * uScale;
        this._roundRect(ctx, rx - 4 * sx, ry - 4 * sy, rw + 8 * sx, roofThick, 7 * uScale);
        ctx.fill();
        ctx.stroke();

        // টিনের ঢেউ (তির্যক রিজ লাইন)
        ctx.strokeStyle = pal.ridge;
        ctx.lineWidth = 2.4 * uScale;
        const ridgeStep = 22 * sx;
        ctx.beginPath();
        for (let tx = rx + 10 * sx; tx < rx + rw - 6 * sx; tx += ridgeStep) {
          ctx.moveTo(tx, ry - 2 * sy);
          ctx.lineTo(tx - 10 * sx, ry + roofThick - 6 * sy);
        }
        ctx.stroke();

        // উপরের সোনালি সূর্যাস্তের হাইলাইট
        ctx.fillStyle = 'rgba(255, 236, 179, 0.34)';
        ctx.fillRect(rx + 2 * sx, ry - 2 * sy, rw - 4 * sx, 5 * sy);

        // ৩. সেফ হাউস ছাদ হলে ফিনিশ ফ্ল্যাগ ও বাঁশের ছাউনি + আলোকসজ্জা আঁকো!
        if (r.isSafeHouse) {
          const fx = (this.finishWorldX - wx) * sx;
          // বাঁশের খুঁটি ও ছাউনি
          ctx.fillStyle = '#8b5a2b';
          ctx.strokeStyle = '#3d1d08';
          ctx.lineWidth = 3 * uScale;
          ctx.fillRect(fx + 10 * sx, ry - 185 * sy, 14 * sx, 185 * sy);
          ctx.strokeRect(fx + 10 * sx, ry - 185 * sy, 14 * sx, 185 * sy);
          ctx.fillRect(fx + 270 * sx, ry - 170 * sy, 14 * sx, 170 * sy);
          ctx.strokeRect(fx + 270 * sx, ry - 170 * sy, 14 * sx, 170 * sy);

          // ছাউনি চাল
          ctx.fillStyle = '#4f7a68';
          ctx.beginPath();
          ctx.moveTo(fx - 18 * sx, ry - 195 * sy);
          ctx.lineTo(fx + 305 * sx, ry - 172 * sy);
          ctx.lineTo(fx + 298 * sx, ry - 154 * sy);
          ctx.lineTo(fx - 22 * sx, ry - 176 * sy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // জ্বলজ্বলে মরিচবাতি (String Lights)
          for (let li = 0; li < 7; li++) {
            const lx = fx + (li * 42 + 12) * sx;
            const ly = ry - (168 - li * 2.5) * sy + Math.sin(li * 1.2) * 5 * sy;
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.arc(lx, ly, 5.5 * uScale, 0, Math.PI * 2);
            ctx.fill();
          }

          // SAFE HOUSE সাইন বোর্ড
          const bw = 186 * uScale;
          const bh = 40 * uScale;
          this._roundRect(ctx, fx + 55 * sx, ry - 225 * sy, bw, bh, 12 * uScale);
          ctx.fillStyle = '#22c55e';
          ctx.fill();
          ctx.lineWidth = 3 * uScale;
          ctx.strokeStyle = '#14532d';
          ctx.stroke();
          ctx.font = '700 ' + Math.round(18 * uScale) + 'px "Fredoka", sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🏁 SAFE HOUSE', fx + 55 * sx + bw * 0.5, ry - 225 * sy + bh * 0.52);
        }

        ctx.restore();
      }
    },

    _drawCoinsAndPickups: function (ctx, sx, sy, uScale) {
      const wx = this.worldX;

      // সোনালি কয়েন
      for (let i = 0; i < this.coins.length; i++) {
        const c = this.coins[i];
        if (c.taken) continue;
        const cx = (c.x - wx) * sx;
        if (cx < -30 || cx > this.cfg.WORLD.W * sx + 30) continue;
        const cy = (c.y + Math.sin(this.time * 5 + c.phase) * 5) * sy;
        const r = 17 * uScale;
        const spin = 0.65 + 0.35 * Math.abs(Math.cos(this.time * 4.5 + c.phase));

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(spin, 1);

        // গ্লো
        ctx.fillStyle = 'rgba(255, 228, 94, 0.32)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
        ctx.fill();

        // কয়েন বডি
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2.6 * uScale;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(-r * 0.22, -r * 0.22, r * 0.35, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#78350f';
        ctx.font = '700 ' + Math.round(16 * uScale) + 'px "Fredoka", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', 0, 1 * uScale);
        ctx.restore();
      }

      // এক্সট্রা প্র্যাঙ্ক রিফিল পিকআপ
      for (let j = 0; j < this.pickups.length; j++) {
        const pk = this.pickups[j];
        if (pk.taken) continue;
        const px = (pk.x - wx) * sx;
        if (px < -40 || px > this.cfg.WORLD.W * sx + 40) continue;
        const py = (pk.y + Math.sin(this.time * 5.2 + pk.phase) * 6) * sy;
        const r = 24 * uScale;

        ctx.save();
        ctx.translate(px, py);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.36)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff59d';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 3 * uScale;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = Math.round(24 * uScale) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🍌', 0, 2 * uScale);
        ctx.restore();
      }
    },

    _drawObstacles: function (ctx, sx, sy, uScale) {
      const wx = this.worldX;
      const clayImg = this.assets.get('propClaypots');

      for (let i = 0; i < this.obstacles.length; i++) {
        const ob = this.obstacles[i];
        const ox = (ob.x - wx) * sx;
        if (ox < -120 || ox > this.cfg.WORLD.W * sx + 120) continue;
        const oy = ob.y * sy;

        ctx.save();
        if (ob.hit) ctx.globalAlpha = 0.35;

        if (ob.type === 'claypots') {
          const sz = 92 * uScale;
          ctx.fillStyle = 'rgba(32, 12, 4, 0.34)';
          ctx.beginPath();
          ctx.ellipse(ox, oy - 3 * uScale, sz * 0.45, 9 * uScale, 0, 0, Math.PI * 2);
          ctx.fill();

          if (clayImg && clayImg.complete && clayImg.naturalWidth > 0) {
            const asp = clayImg.naturalWidth / clayImg.naturalHeight;
            ctx.drawImage(clayImg, ox - sz * asp * 0.5, oy - sz + 6 * uScale, sz * asp, sz);
          }
        } else if (ob.type === 'crate') {
          const cw = ob.w * sx;
          const ch = ob.h * sy;
          ctx.fillStyle = '#b97437';
          ctx.strokeStyle = '#47210c';
          ctx.lineWidth = 3 * uScale;
          this._roundRect(ctx, ox - cw * 0.5, oy - ch, cw, ch, 6 * uScale);
          ctx.fill();
          ctx.stroke();
          // ক্রস কাঠের ফ্রেম
          ctx.beginPath();
          ctx.moveTo(ox - cw * 0.42, oy - ch + 6 * sy);
          ctx.lineTo(ox + cw * 0.42, oy - 6 * sy);
          ctx.moveTo(ox + cw * 0.42, oy - ch + 6 * sy);
          ctx.lineTo(ox - cw * 0.42, oy - 6 * sy);
          ctx.stroke();
        } else if (ob.type === 'clothesline') {
          // বাঁশের খুঁটি ও বাতাসে ওড়া রঙিন কাপড় (SLIDE বাধা)
          const halfW = ob.w * 0.55 * sx;
          const topY = oy - ob.h * sy;
          const sway = Math.sin(this.time * 6 + i) * 7 * uScale;

          ctx.strokeStyle = '#6b3e1b';
          ctx.lineWidth = 6 * uScale;
          ctx.beginPath();
          ctx.moveTo(ox - halfW, oy);
          ctx.lineTo(ox - halfW, topY);
          ctx.moveTo(ox + halfW, oy);
          ctx.lineTo(ox + halfW, topY);
          ctx.stroke();

          // দড়ি
          ctx.strokeStyle = '#38190b';
          ctx.lineWidth = 2.4 * uScale;
          ctx.beginPath();
          ctx.moveTo(ox - halfW, topY + 6 * sy);
          ctx.quadraticCurveTo(ox, topY + 18 * sy, ox + halfW, topY + 6 * sy);
          ctx.stroke();

          // রঙিন জামা ও গামছা
          const colors = ['#ef4444', '#facc15', '#38bdf8'];
          for (let c = 0; c < 3; c++) {
            const cx = ox + (c - 1) * 32 * sx;
            const cy = topY + 11 * sy;
            ctx.fillStyle = colors[c];
            ctx.strokeStyle = '#421a08';
            ctx.lineWidth = 2 * uScale;
            ctx.beginPath();
            ctx.moveTo(cx - 12 * sx, cy);
            ctx.lineTo(cx + 12 * sx, cy);
            ctx.lineTo(cx + 14 * sx + sway, cy + 44 * sy);
            ctx.lineTo(cx - 10 * sx + sway, cy + 44 * sy);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    },

    _drawTraps: function (ctx, sx, sy, uScale) {
      const wx = this.worldX;
      for (let i = 0; i < this.traps.length; i++) {
        const tr = this.traps[i];
        const tx = (tr.x - wx) * sx;
        const ty = tr.y * sy - tr.bounce * 18 * uScale;
        if (tx < -60 || tx > this.cfg.WORLD.W * sx + 60) continue;

        ctx.save();
        ctx.translate(tx, ty);

        // গ্লো
        ctx.fillStyle = tr.hasChili ? 'rgba(255, 80, 46, 0.35)' : 'rgba(250, 204, 21, 0.35)';
        ctx.beginPath();
        ctx.ellipse(0, -4 * uScale, 32 * uScale, 12 * uScale, 0, 0, Math.PI * 2);
        ctx.fill();

        // কার্টুন কলার খোসা
        ctx.font = Math.round(36 * uScale) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🍌', 0, -14 * uScale);
        if (tr.hasChili) {
          ctx.font = Math.round(22 * uScale) + 'px sans-serif';
          ctx.fillText('🌶️', 16 * uScale, -22 * uScale);
        }
        ctx.restore();
      }
    },

    _drawChasers: function (ctx, sx, sy, uScale) {
      const h = this.hero;

      // ১. পাড়ার কুকুর
      if (this.dog.active) {
        const d = this.dog;
        const dx = (h.screenX - d.distBehind) * sx;
        const dy = d.y * sy;
        const dogImg = this.assets.get('dogChase');
        const stunned = d.stunTimer > 0;
        const drawH = 122 * uScale;
        const bob = stunned ? 18 * uScale : Math.abs(Math.sin(d.runCycle)) * 12 * uScale;

        ctx.save();
        ctx.translate(dx, dy);

        ctx.fillStyle = 'rgba(32, 12, 4, 0.34)';
        ctx.beginPath();
        ctx.ellipse(0, -3 * uScale, 46 * uScale, 10 * uScale, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.translate(0, -bob);
        ctx.rotate(stunned ? -0.55 + Math.sin(d.slipSpin) * 0.35 : Math.sin(d.runCycle) * 0.08);
        if (dogImg && dogImg.complete && dogImg.naturalWidth > 0) {
          const asp = dogImg.naturalWidth / dogImg.naturalHeight;
          const dw = drawH * asp;
          ctx.drawImage(dogImg, -dw * 0.5, -drawH + 6 * uScale, dw, drawH);
        }

        if (stunned) {
          this._drawDizzyStars(ctx, 0, -drawH - 6 * uScale, uScale);
        }
        ctx.restore();
      }

      // ২. ঝাঁটা হাতে দোকানদার (আছাড় খেলে shopkeeperSlip স্প্রাইট!)
      const k = this.keeper;
      const kx = (h.screenX - k.distBehind) * sx;
      const ky = k.y * sy;
      const kStunned = k.stunTimer > 0;
      const kImg = this.assets.get(kStunned ? 'shopkeeperSlip' : 'shopkeeperChase');
      const drawH = (kStunned ? 205 : 216) * uScale;
      const bob = kStunned ? 24 * uScale : Math.abs(Math.sin(k.runCycle)) * 11 * uScale;

      ctx.save();
      ctx.translate(kx, ky);

      ctx.fillStyle = 'rgba(32, 12, 4, 0.38)';
      ctx.beginPath();
      ctx.ellipse(0, -4 * uScale, 52 * uScale, 12 * uScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(0, -bob);
      ctx.rotate(kStunned ? Math.sin(k.slipSpin) * 0.22 : Math.sin(k.runCycle) * 0.06);

      if (kImg && kImg.complete && kImg.naturalWidth > 0) {
        const asp = kImg.naturalWidth / kImg.naturalHeight;
        const dw = drawH * asp;
        ctx.drawImage(kImg, -dw * 0.5, -drawH + 8 * uScale, dw, drawH);
      }

      if (kStunned) {
        this._drawDizzyStars(ctx, 0, -drawH - 6 * uScale, uScale);
      }
      ctx.restore();
    },

    _drawHero: function (ctx, sx, sy, uScale) {
      const h = this.hero;
      const img = this.assets.get('heroRun');
      const hx = h.screenX * sx;
      const hy = h.y * sy;
      const drawH = 198 * uScale;

      // ১. টার্বো ড্যাশ গোল্ডেন আফটার-ইমেজ
      if (h.afterimages.length && img && img.complete && img.naturalWidth > 0) {
        const asp = img.naturalWidth / img.naturalHeight;
        const dw = drawH * asp;
        for (let i = 0; i < h.afterimages.length; i++) {
          const af = h.afterimages[i];
          ctx.save();
          ctx.globalAlpha = Math.max(0, af.alpha * 0.55);
          ctx.translate(af.x * sx, af.y * sy);
          ctx.drawImage(img, -dw * 0.5, -drawH + 8 * uScale, dw, drawH);
          ctx.restore();
        }
      }

      // ২. ছাদের ওপর ছায়া (যত উঁচুতে লাফাবে ছায়া তত ছোট)
      const groundY = this._getGroundYAt(this.worldX + h.screenX);
      if (groundY !== null) {
        const alt = Math.max(0, groundY - h.y);
        const sFactor = Math.max(0.35, 1 - alt / 320);
        ctx.fillStyle = 'rgba(32, 12, 4, ' + (0.38 * sFactor).toFixed(2) + ')';
        ctx.beginPath();
        ctx.ellipse(hx, groundY * sy - 3 * uScale, 46 * sFactor * uScale, 10 * sFactor * uScale, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // ৩. মূল নায়কের স্প্রাইট
      ctx.save();
      ctx.translate(hx, hy);

      // হোঁচট খাওয়ার পর হালকা ফ্লিকার
      if (h.invulnTimer > 0 && Math.floor(this.time * 20) % 2 === 0) {
        ctx.globalAlpha = 0.55;
      }

      const runBob = h.grounded && !h.sliding ? Math.abs(Math.sin(h.runCycle)) * 10 * uScale : 0;
      let tilt = 0;
      let scX = h.squashX;
      let scY = h.squashY;

      if (h.sliding) {
        tilt = -0.52;
        scX *= 1.16;
        scY *= 0.62;
        ctx.translate(0, 12 * uScale);
      } else if (!h.grounded) {
        tilt = Math.max(-0.24, Math.min(0.24, h.vy * 0.00028));
      } else if (h.dashing) {
        tilt = 0.16;
      } else {
        tilt = Math.sin(h.runCycle) * 0.055;
      }

      ctx.translate(0, -runBob);
      ctx.rotate(tilt);
      ctx.scale(scX, scY);

      if (img && img.complete && img.naturalWidth > 0) {
        const asp = img.naturalWidth / img.naturalHeight;
        const dw = drawH * asp;
        ctx.drawImage(img, -dw * 0.5, -drawH + 8 * uScale, dw, drawH);
      }

      ctx.restore();
    },

    _drawDizzyStars: function (ctx, x, y, uScale) {
      ctx.save();
      ctx.translate(x, y);
      for (let i = 0; i < 3; i++) {
        const ang = this.time * 6 + (i * Math.PI * 2) / 3;
        const sx = Math.cos(ang) * 28 * uScale;
        const sy = Math.sin(ang) * 9 * uScale;
        ctx.font = '700 ' + Math.round(20 * uScale) + 'px sans-serif';
        ctx.fillStyle = '#ffe45e';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★', sx, sy);
      }
      ctx.restore();
    },

    _drawSmokeClouds: function (ctx, sx, sy, uScale) {
      const wx = this.worldX;
      for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
        const sc = this.smokeClouds[i];
        const a = Math.max(0, sc.life / sc.maxLife);
        const cx = (sc.worldX - wx) * sx;
        const cy = sc.y * sy;
        const r = sc.r * uScale;

        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(cx, cy);

        // কার্টুন ক্লাউড পাফ
        ctx.fillStyle = sc.label === 'POOF!' ? '#fca5a5' : '#fff6d6';
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 3 * uScale;
        ctx.beginPath();
        ctx.arc(-r * 0.35, 0, r * 0.52, 0, Math.PI * 2);
        ctx.arc(r * 0.35, -r * 0.1, r * 0.5, 0, Math.PI * 2);
        ctx.arc(0, -r * 0.25, r * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // POOF! / SLIP! লেখা
        ctx.font = '700 ' + Math.round(22 * uScale) + 'px "Fredoka", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4 * uScale;
        ctx.strokeStyle = '#4c1106';
        ctx.strokeText(sc.label, 0, -r * 0.14);
        ctx.fillStyle = sc.label === 'POOF!' ? '#ef4444' : '#f59e0b';
        ctx.fillText(sc.label, 0, -r * 0.14);
        ctx.restore();
      }
    },

    _drawMoodAndSpeedLines: function (ctx, viewW, viewH, sx, sy) {
      if (this.heist && this.heist.tintColor) {
        ctx.fillStyle = this.heist.tintColor;
        ctx.fillRect(0, 0, viewW, viewH);
      }

      // টার্বো ড্যাশ বা হাই-স্পিডে কার্টুন অ্যাকশন স্পিড-লাইন!
      if (this.hero.dashing || this.runSpeed > 520) {
        ctx.save();
        ctx.strokeStyle = this.hero.dashing ? 'rgba(255, 240, 150, 0.55)' : 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = this.hero.dashing ? 3 : 1.8;
        for (let i = 0; i < 8; i++) {
          const ly = ((i * 97 + this.time * 240) % viewH);
          const lx = ((i * 211 - this.time * 1650) % viewW + viewW) % viewW;
          const len = this.hero.dashing ? 115 : 65;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx - len, ly);
          ctx.stroke();
        }
        ctx.restore();
      }
    },

    /* =========================================================
       ৫. পাখি, পার্টিকল ও ড্রয়িং হেল্পার
       ========================================================= */
    _updateBirds: function (dt) {
      const W = this.cfg.WORLD.W;
      for (let i = 0; i < this.birds.length; i++) {
        const b = this.birds[i];
        b.x -= (b.speed + this.runSpeed * 0.08) * dt;
        if (b.x < -50) {
          b.x = W + 60;
          b.y = 65 + Math.random() * 155;
        }
      }
    },

    _drawBirds: function (ctx, sx, sy, uScale) {
      ctx.save();
      ctx.strokeStyle = 'rgba(72, 34, 22, 0.55)';
      ctx.lineWidth = 2.4 * uScale;
      ctx.lineCap = 'round';
      for (let i = 0; i < this.birds.length; i++) {
        const b = this.birds[i];
        const bx = b.x * sx;
        const by = b.y * sy;
        const flap = Math.sin(this.time * 9 + b.phase) * 7 * b.scale * uScale;
        const w = 13 * b.scale * uScale;
        ctx.beginPath();
        ctx.moveTo(bx - w, by + flap);
        ctx.quadraticCurveTo(bx - w * 0.4, by - 5 * uScale, bx, by);
        ctx.quadraticCurveTo(bx + w * 0.4, by - 5 * uScale, bx + w, by + flap);
        ctx.stroke();
      }
      ctx.restore();
    },

    _spawnDust: function (screenX, y, count) {
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: screenX + (Math.random() - 0.5) * 18,
          y: y + (Math.random() - 0.5) * 8,
          vx: -110 - Math.random() * 90,
          vy: -20 - Math.random() * 55,
          r: 5 + Math.random() * 7,
          life: 0.35 + Math.random() * 0.22,
          maxLife: 0.57,
          color: '#f5e1c0',
          kind: 'dust'
        });
      }
    },

    _spawnSparkles: function (screenX, y, count, color) {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.35;
        const spd = 95 + Math.random() * 185;
        this.particles.push({
          x: screenX,
          y: y,
          vx: Math.cos(ang) * spd - 40,
          vy: Math.sin(ang) * spd - 45,
          r: 4.5 + Math.random() * 5,
          life: 0.42 + Math.random() * 0.3,
          maxLife: 0.72,
          color: color || '#ffe45e',
          kind: 'spark'
        });
      }
    },

    _spawnSpeedBurst: function (screenX, y, count) {
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: screenX + (Math.random() - 0.5) * 30,
          y: y + (Math.random() - 0.5) * 70,
          vx: -280 - Math.random() * 240,
          vy: (Math.random() - 0.5) * 60,
          r: 4 + Math.random() * 5,
          life: 0.32 + Math.random() * 0.2,
          maxLife: 0.52,
          color: i % 2 === 0 ? '#7ee336' : '#ffe45e',
          kind: 'spark'
        });
      }
    },

    _addFloatText: function (screenX, y, text, color) {
      this.floatTexts.push({
        x: screenX,
        y: y,
        text: text,
        color: color || '#ffe45e',
        life: 0.95,
        maxLife: 0.95
      });
    },

    _updateParticles: function (dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'spark') p.vy += 380 * dt;
        else p.r += 12 * dt;
      }

      for (let j = this.smokeClouds.length - 1; j >= 0; j--) {
        const sc = this.smokeClouds[j];
        sc.life -= dt;
        if (sc.life <= 0) {
          this.smokeClouds.splice(j, 1);
          continue;
        }
        sc.r += (sc.maxR - sc.r) * (1 - Math.exp(-7 * dt));
        sc.y -= 28 * dt;
      }

      for (let k = this.floatTexts.length - 1; k >= 0; k--) {
        const ft = this.floatTexts[k];
        ft.life -= dt;
        if (ft.life <= 0) {
          this.floatTexts.splice(k, 1);
          continue;
        }
        ft.y -= 55 * dt;
      }
    },

    _drawParticles: function (ctx, sx, sy, uScale) {
      ctx.save();
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x * sx, p.y * sy, p.r * uScale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    _drawFloatTexts: function (ctx, sx, sy, uScale) {
      if (!this.floatTexts.length) return;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 ' + Math.round(23 * uScale) + 'px "Fredoka", "Hind Siliguri", sans-serif';
      for (let i = 0; i < this.floatTexts.length; i++) {
        const ft = this.floatTexts[i];
        ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.5);
        ctx.lineWidth = 4.5 * uScale;
        ctx.strokeStyle = '#4c1e08';
        ctx.strokeText(ft.text, ft.x * sx, ft.y * sy);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x * sx, ft.y * sy);
      }
      ctx.restore();
    },

    _roundRect: function (ctx, x, y, w, h, r) {
      const rr = Math.min(r, w * 0.5, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr);
      ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
    }
  };

  global.BhaagChase = BhaagChase;
})(window);
