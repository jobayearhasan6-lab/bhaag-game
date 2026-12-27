/* =========================================================
   BHAAG! — ফেজ ১: মিষ্টির দোকানে স্টিলথ ও চুরি ইঞ্জিন (ধাপ ৭)
   লাল ভিশন কোন • মাটির কলসে লুকানো • ৩-হাঁড়ি লোভ-ঝুঁকি • রাতের ফ্ল্যাশলাইট
   ========================================================= */

(function (global) {
  'use strict';

  const BhaagStealth = {
    cfg: null,
    assets: null,
    audio: null,
    heist: null,
    callbacks: {},

    // ফেজ স্টেট: 'playing' | 'spotted_to_chase' | 'exit_to_chase' | 'caught_empty'
    mode: 'playing',
    transitionTimer: 0,
    time: 0,
    shakeTime: 0,
    shakePower: 0,

    // নায়কের স্টেট
    hero: {
      x: 175,
      y: 652,
      dir: 1,
      speedX: 0,
      walkCycle: 0,
      stepTimer: 0,
      hidden: false,
      hideSpotId: null,
      hideHoldTime: 0,
      prevHideInput: false,
      prevGrabInput: false,
      squashX: 1,
      squashY: 1,
      grabAnim: 0
    },

    // দোকানদারের AI স্টেট
    keeper: {
      x: 935,
      y: 652,
      dir: 1,
      state: 'pause', // 'patrol' | 'pause' | 'turning' | 'spotted'
      stateTimer: 1.2,
      nextDir: -1,
      walkCycle: 0,
      alertIcon: '', // '' | '?' | '!'
      alertBounce: 0
    },

    // সন্দেহ, লুট ও পার্টিকল
    suspicion: 0,
    alertStage: 0, // 0=safe, 1=warned, 2=danger
    pots: [],
    hideSpots: [],
    potsStolen: 0,
    coinsEarned: 0,
    maxRiskLevel: 1,
    chaseSpeedMult: 1.0,
    nearestPot: null,
    nearestHide: null,

    particles: [],
    floatTexts: [],
    dustMotes: [],

    /* =========================================================
       ১. শুরু ও রিসেট
       ========================================================= */
    init: function (heistConfig, callbacks) {
      this.cfg = global.BhaagConfig;
      this.assets = global.BhaagAssets;
      this.audio = global.BhaagAudio;
      this.heist = heistConfig || this.cfg.getHeistConfig(1);
      this.callbacks = callbacks || {};

      const W = this.cfg.WORLD;
      const sk = this.heist.shopkeeper;

      this.mode = 'playing';
      this.transitionTimer = 0;
      this.time = 0;
      this.shakeTime = 0;
      this.shakePower = 0;

      this.hero = {
        x: 175,
        y: W.SHOP_GROUND_Y,
        dir: 1,
        speedX: 0,
        walkCycle: 0,
        stepTimer: 0,
        hidden: false,
        hideSpotId: null,
        hideHoldTime: 0,
        prevHideInput: false,
        prevGrabInput: false,
        squashX: 1,
        squashY: 1,
        grabAnim: 0
      };

      // শুরুতে দোকানদার ডান দিকে তাকিয়ে থাকবে যাতে প্লেয়ার দোকানের পরিবেশ চেনার সুযোগ পায়
      this.keeper = {
        x: sk.startX,
        y: W.SHOP_GROUND_Y,
        dir: 1,
        state: 'pause',
        stateTimer: Math.max(1.2, sk.lookPauseSec),
        nextDir: -1,
        walkCycle: 0,
        alertIcon: '',
        alertBounce: 0
      };

      this.suspicion = 0;
      this.alertStage = 0;
      this.potsStolen = 0;
      this.coinsEarned = 0;
      this.maxRiskLevel = 1;
      this.chaseSpeedMult = 1.0;
      this.nearestPot = null;
      this.nearestHide = null;

      this.pots = this.cfg.LOOT_POTS.map(function (p) {
        return Object.assign({}, p, { stolen: false, pulsePhase: Math.random() * Math.PI * 2 });
      });
      this.hideSpots = this.cfg.HIDE_SPOTS.map(function (h) {
        return Object.assign({}, h);
      });

      this.particles = [];
      this.floatTexts = [];
      this.dustMotes = [];
      for (let i = 0; i < 24; i++) {
        this.dustMotes.push({
          x: Math.random() * W.W,
          y: 120 + Math.random() * 520,
          r: 1.5 + Math.random() * 2.8,
          vx: 6 + Math.random() * 14,
          vy: -4 + Math.random() * 8,
          alpha: 0.16 + Math.random() * 0.28,
          phase: Math.random() * Math.PI * 2
        });
      }

      this._emitHud();
    },

    /* =========================================================
       ২. প্রতি ফ্রেম আপডেট (৬০ FPS লজিক)
       ========================================================= */
    update: function (dtSeconds, input) {
      const dt = Math.min(Math.max(dtSeconds || 0, 0), 0.055);
      if (dt <= 0) return;

      this.time += dt;
      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
      }

      this._updateParticles(dt);
      this._updateAmbientDust(dt);

      // স্কোয়াশ-স্ট্রেচ রিকভারি
      const relax = 1 - Math.exp(-12 * dt);
      this.hero.squashX += (1 - this.hero.squashX) * relax;
      this.hero.squashY += (1 - this.hero.squashY) * relax;
      if (this.hero.grabAnim > 0) this.hero.grabAnim = Math.max(0, this.hero.grabAnim - dt);

      // ট্রানজিশন মোড (ধরা পড়া বা ফেজ ২-এ ঢোকার নাটকীয় বিরতি)
      if (this.mode !== 'playing') {
        this.transitionTimer -= dt;
        if (this.mode === 'exit_to_chase') {
          this.hero.x -= 440 * dt;
          this.hero.dir = -1;
          this.hero.walkCycle += dt * 16;
        }
        if (this.transitionTimer <= 0) {
          this._finishTransition();
        }
        this._emitHud();
        return;
      }

      const inp = input || {};
      const P = this.cfg.PHYSICS;
      const W = this.cfg.WORLD;

      // ১. কাছের হাঁড়ি ও কলস খোঁজা
      this.nearestPot = this._findNearestPot();
      this.nearestHide = this._findNearestHideSpot();

      // ২. স্মার্ট HIDE কন্ট্রোল (ট্যাপ করলে টগল, ধরে রেখে ছাড়লে উঠে দাঁড়াবে)
      const hideDown = Boolean(inp.hide);
      const hideJustPressed = hideDown && !this.hero.prevHideInput;
      const hideJustReleased = !hideDown && this.hero.prevHideInput;
      this.hero.prevHideInput = hideDown;

      if (hideJustPressed) {
        if (this.hero.hidden) {
          this._exitHide();
        } else if (this.nearestHide) {
          this._enterHide(this.nearestHide);
        } else {
          this._addFloatText(this.hero.x, this.hero.y - 195, 'কলসের কাছে গিয়ে লুকাও!', '#fde047');
        }
      }

      if (this.hero.hidden && hideDown) {
        this.hero.hideHoldTime += dt;
      }
      if (this.hero.hidden && hideJustReleased && this.hero.hideHoldTime > 0.34) {
        this._exitHide();
      }

      // ৩. বামে/ডানে হাঁটা
      const moveDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      if (moveDir !== 0) {
        if (this.hero.hidden) {
          this._exitHide();
        }
        const moveSpd = this.potsStolen > 0 ? P.stealthWalkSpeed * 0.94 : P.stealthWalkSpeed;
        this.hero.x += moveDir * moveSpd * dt;
        this.hero.x = Math.max(W.SHOP_MIN_X, Math.min(W.SHOP_MAX_X, this.hero.x));
        this.hero.dir = moveDir;
        this.hero.speedX = moveDir * moveSpd;
        this.hero.walkCycle += dt * 10.5;
        this.hero.stepTimer -= dt;
        if (this.hero.stepTimer <= 0) {
          this.hero.stepTimer = 0.29;
          if (this.audio) this.audio.playFootstep(true);
          this._spawnDust(this.hero.x - moveDir * 18, this.hero.y - 4, 3);
        }
      } else {
        this.hero.speedX = 0;
        this.hero.stepTimer = Math.min(this.hero.stepTimer, 0.08);
      }

      // ৪. GRAB (মিষ্টির হাঁড়ি চুরি)
      const grabDown = Boolean(inp.grab);
      const grabJustPressed = grabDown && !this.hero.prevGrabInput;
      this.hero.prevGrabInput = grabDown;

      if (grabJustPressed) {
        if (this.nearestPot) {
          this._grabPot(this.nearestPot);
        } else if (this.potsStolen > 0 && this.hero.x <= W.SHOP_EXIT_X + 75) {
          this._triggerCleanEscape();
        } else if (this.potsStolen > 0) {
          this._addFloatText(this.hero.x, this.hero.y - 195, 'বাম দরজা দিয়ে পালাও! ←', '#86efac');
        }
      }

      // ৫. অন্তত ১ হাঁড়ি চুরি করে বাম দরজায় পৌঁছালে নিরাপদে এস্কেপ -> ফেজ ২ চেজ শুরু!
      if (this.mode === 'playing' && this.potsStolen > 0 && this.hero.x <= W.SHOP_EXIT_X - 18) {
        this._triggerCleanEscape();
        this._emitHud();
        return;
      }

      // ৬. দোকানদারের পেট্রোল ও দৃষ্টিসীমা আপডেট
      this._updateShopkeeper(dt);

      // ৭. সন্দেহ (Suspicion) হিসাব
      this._updateDetection(dt, moveDir !== 0);

      this._emitHud();
    },

    _enterHide: function (spot) {
      this.hero.hidden = true;
      this.hero.hideSpotId = spot.id;
      this.hero.hideHoldTime = 0;
      this.hero.x = spot.x;
      this.hero.squashX = 1.24;
      this.hero.squashY = 0.72;
      if (this.audio) this.audio.playHide(true);
      this._spawnDust(spot.x, spot.y - 6, 7);
    },

    _exitHide: function () {
      if (!this.hero.hidden) return;
      this.hero.hidden = false;
      this.hero.hideSpotId = null;
      this.hero.hideHoldTime = 0;
      this.hero.squashX = 0.86;
      this.hero.squashY = 1.18;
      if (this.audio) this.audio.playHide(false);
    },

    _grabPot: function (pot) {
      if (this.hero.hidden) this._exitHide();
      pot.stolen = true;
      this.potsStolen += pot.pots;
      this.coinsEarned += pot.coins;
      this.maxRiskLevel = Math.max(this.maxRiskLevel, pot.riskLevel);
      this.chaseSpeedMult = Math.max(this.chaseSpeedMult, pot.chaseSpeedMult);

      this.hero.squashX = 1.2;
      this.hero.squashY = 0.84;
      this.hero.grabAnim = 0.35;

      if (this.audio) this.audio.playGrab(pot.riskLevel);
      this._spawnSparkles(pot.x, pot.y, 16, pot.riskLevel >= 3 ? '#ff7b3b' : '#ffe45e');
      this._addFloatText(pot.x, pot.y - 45, '+' + pot.coins + ' কয়েন!', '#ffe45e');

      if (typeof this.callbacks.onLootCollected === 'function') {
        this.callbacks.onLootCollected(pot, {
          potsStolen: this.potsStolen,
          coinsEarned: this.coinsEarned
        });
      }

      if (typeof this.callbacks.onCallout === 'function') {
        this.callbacks.onCallout(pot.callout, 1350);
      }

      // গোল্ডেন রসমালাই (৩x) বা সব হাঁড়ি নিলেই দোকানদার শব্দ শুনে ফেলে -> টার্বো চেজ!
      const allStolen = this.pots.every(function (p) { return p.stolen; });
      if (pot.riskLevel >= 3 || allStolen) {
        this.suspicion = 100;
        this._triggerSpotted();
      }
    },

    _updateShopkeeper: function (dt) {
      const skCfg = this.heist.shopkeeper;
      const k = this.keeper;
      if (k.alertBounce > 0) k.alertBounce = Math.max(0, k.alertBounce - dt * 3);

      if (k.state === 'pause') {
        k.stateTimer -= dt;
        if (k.stateTimer <= 0) {
          // ঘোরার আগে হলুদ '?' দিয়ে ফেয়ার ওয়ার্নিং দেবে
          k.state = 'turning';
          k.stateTimer = skCfg.turnWarnSec;
          k.alertIcon = '?';
          k.alertBounce = 1;
          if (this.audio && Math.abs(this.hero.x - k.x) < 420) {
            this.audio.playAlert();
          }
        }
      } else if (k.state === 'turning') {
        k.stateTimer -= dt;
        if (k.stateTimer <= 0) {
          k.dir = k.nextDir;
          k.nextDir = -k.dir;
          k.state = 'patrol';
          k.stateTimer = 1.6 + Math.random() * 1.4;
          k.alertIcon = '';
        }
      } else if (k.state === 'patrol') {
        k.x += k.dir * skCfg.patrolSpeed * dt;
        k.walkCycle += dt * 7.5;
        k.stateTimer -= dt;

        const hitLeft = k.x <= skCfg.minX && k.dir < 0;
        const hitRight = k.x >= skCfg.maxX && k.dir > 0;
        if (hitLeft || hitRight || k.stateTimer <= 0) {
          k.x = Math.max(skCfg.minX, Math.min(skCfg.maxX, k.x));
          k.state = 'pause';
          k.stateTimer = skCfg.lookPauseSec;
          if (hitLeft) k.nextDir = 1;
          else if (hitRight) k.nextDir = -1;
          else k.nextDir = -k.dir;
        }
      }
    },

    _updateDetection: function (dt, isMoving) {
      const P = this.cfg.PHYSICS;
      const skCfg = this.heist.shopkeeper;
      const k = this.keeper;
      const h = this.hero;

      const dx = h.x - k.x;
      const absDx = Math.abs(dx);
      const inFront = (k.dir > 0 && dx > -16 && dx <= skCfg.visionLength) ||
                      (k.dir < 0 && dx < 16 && -dx <= skCfg.visionLength);

      // একদম গায়ে লেগে গেলে পেছন থেকেও টের পাবে
      const bumpedKeeper = !h.hidden && absDx < 68;
      const seenInCone = !h.hidden && inFront && k.state !== 'turning';

      if (seenInCone || bumpedKeeper) {
        if (bumpedKeeper && !seenInCone) {
          k.dir = dx >= 0 ? 1 : -1;
        }
        const closeness = 1 - Math.min(1, absDx / Math.max(120, skCfg.visionLength));
        const rise = bumpedKeeper
          ? P.suspicionRiseClose * 1.55
          : P.suspicionRiseVision * (0.72 + closeness * 0.95) * (isMoving ? 1.15 : 0.9);

        this.suspicion = Math.min(100, this.suspicion + rise * dt);
        k.alertIcon = this.suspicion >= 55 ? '!' : '?';

        if (this.suspicion >= 28 && this.alertStage < 1) {
          this.alertStage = 1;
          k.alertBounce = 1;
          if (this.audio) this.audio.playAlert();
        } else if (this.suspicion >= 68 && this.alertStage < 2) {
          this.alertStage = 2;
          k.alertBounce = 1;
          if (this.audio) this.audio.playAlert();
        }
      } else {
        const cool = h.hidden ? P.suspicionCoolHideBonus : P.suspicionCoolRate;
        this.suspicion = Math.max(0, this.suspicion - cool * dt);
        if (this.suspicion < 20) {
          this.alertStage = 0;
          if (k.state !== 'turning') k.alertIcon = '';
        }
      }

      if (this.suspicion >= 100) {
        this._triggerSpotted();
      }
    },

    _triggerSpotted: function () {
      if (this.mode !== 'playing') return;
      this.hero.hidden = false;
      this.keeper.state = 'spotted';
      this.keeper.dir = this.hero.x >= this.keeper.x ? 1 : -1;
      this.keeper.alertIcon = '!';
      this.keeper.alertBounce = 1.2;

      this.shakeTime = 0.45;
      this.shakePower = 11;

      if (this.potsStolen > 0) {
        this.mode = 'spotted_to_chase';
        this.transitionTimer = 0.95;
        if (this.audio) this.audio.playSpotted();
        const line = this.cfg.COMEDY_LINES.pick(this.cfg.COMEDY_LINES.spotted);
        if (typeof this.callbacks.onCallout === 'function') {
          this.callbacks.onCallout(line, 1200);
        }
      } else {
        this.mode = 'caught_empty';
        this.transitionTimer = 0.85;
        if (this.audio) this.audio.playCaught();
        if (typeof this.callbacks.onCallout === 'function') {
          this.callbacks.onCallout('খালি হাতেই ধরা পড়ে গেছ!', 1200);
        }
      }
    },

    _triggerCleanEscape: function () {
      if (this.mode !== 'playing') return;
      this.mode = 'exit_to_chase';
      this.transitionTimer = 0.72;
      this.coinsEarned += 60; // স্নিক বোনাস!
      if (this.audio) this.audio.playSpotted();
      this._addFloatText(this.hero.x + 20, this.hero.y - 190, 'স্নিক বোনাস +60!', '#86efac');
      const line = this.cfg.COMEDY_LINES.pick(this.cfg.COMEDY_LINES.escapeStart);
      if (typeof this.callbacks.onCallout === 'function') {
        this.callbacks.onCallout(line, 1100);
      }
    },

    _finishTransition: function () {
      const m = this.mode;
      if (m === 'caught_empty') {
        if (typeof this.callbacks.onCaughtEmpty === 'function') {
          this.callbacks.onCaughtEmpty({
            reason: 'shop_caught',
            potsStolen: 0,
            coinsEarned: 0
          });
        }
      } else if (m === 'spotted_to_chase' || m === 'exit_to_chase') {
        if (typeof this.callbacks.onStartChase === 'function') {
          this.callbacks.onStartChase({
            potsStolen: this.potsStolen,
            coinsEarned: this.coinsEarned,
            maxRiskLevel: this.maxRiskLevel,
            chaseSpeedMult: this.chaseSpeedMult,
            spottedStart: m === 'spotted_to_chase'
          });
        }
      }
    },

    _findNearestPot: function () {
      const maxD = this.cfg.PHYSICS.grabRadius;
      let best = null;
      let bestD = maxD;
      for (let i = 0; i < this.pots.length; i++) {
        const p = this.pots[i];
        if (p.stolen) continue;
        const d = Math.abs(this.hero.x - p.x);
        if (d <= bestD) {
          bestD = d;
          best = p;
        }
      }
      return best;
    },

    _findNearestHideSpot: function () {
      const maxD = this.cfg.PHYSICS.hideRadius;
      let best = null;
      let bestD = maxD;
      for (let i = 0; i < this.hideSpots.length; i++) {
        const h = this.hideSpots[i];
        const d = Math.abs(this.hero.x - h.x);
        if (d <= bestD) {
          bestD = d;
          best = h;
        }
      }
      return best;
    },

    _emitHud: function () {
      if (typeof this.callbacks.onHudUpdate !== 'function') return;
      const canExit = this.potsStolen > 0 && this.hero.x <= this.cfg.WORLD.SHOP_EXIT_X + 75;
      let hint = 'লাল নজর এড়িয়ে হাঁড়ি চুরি করো — কলসের আড়ালে লুকাও!';
      if (this.hero.hidden) {
        hint = 'নিরাপদে লুকানো আছো! দোকানদার ঘুরে গেলে বেরিয়ে পড়ো';
      } else if (this.nearestPot) {
        hint = this.nearestPot.name + ' সামনেই — এখনই GRAB চাপো!';
      } else if (this.potsStolen > 0) {
        hint = 'বাম দরজা দিয়ে পালাও ← অথবা আরও বড় হাঁড়ির ঝুঁকি নাও!';
      }

      this.callbacks.onHudUpdate({
        suspicion: Math.round(this.suspicion),
        hidden: this.hero.hidden,
        grabReady: Boolean(this.nearestPot || canExit),
        hideReady: Boolean(this.nearestHide || this.hero.hidden),
        potsStolen: this.potsStolen,
        coinsEarned: this.coinsEarned,
        hint: hint
      });
    },

    /* =========================================================
       ৩. ৬০ FPS রেন্ডারিং (আসল HD ব্যাকগ্রাউন্ড + স্প্রাইট + লাইটিং)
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
        const mag = this.shakePower * (this.shakeTime / 0.45);
        shakeX = (Math.random() - 0.5) * 2 * mag;
        shakeY = (Math.random() - 0.5) * 2 * mag;
      }

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // ১. আসল ইলাস্ট্রেটেড মিষ্টির দোকান ব্যাকগ্রাউন্ড (ফুল-স্ক্রিন)
      const bg = this.assets.get('bgShop');
      if (bg && bg.complete && bg.naturalWidth > 0) {
        ctx.drawImage(bg, 0, 0, viewW, viewH);
      } else {
        ctx.fillStyle = '#3b2010';
        ctx.fillRect(0, 0, viewW, viewH);
      }

      // ২. ভাসমান সোনালি ধুলোর কণা
      this._drawDustMotes(ctx, sx, sy);

      // ৩. বাম দরজায় পালানোর সবুজ গ্লোয়িং সাইন (১+ হাঁড়ি চুরি করলে জ্বলবে)
      if (this.potsStolen > 0) {
        this._drawExitGuide(ctx, sx, sy, uScale);
      }

      // ৪. টেবিল ও কাউন্টারের ওপর ৩টি জ্বলজ্বলে মিষ্টির হাঁড়ি
      this._drawLootPots(ctx, sx, sy, uScale);

      // ৫. দোকানদারের লাল দৃষ্টিসীমা (Vision Cone)
      this._drawVisionCone(ctx, sx, sy);

      // ৬. ডেপথ অর্ডারিং: নায়ক কলসের আড়ালে লুকালে কলসের পেছনে আঁকা হবে!
      if (this.hero.hidden) {
        this._drawHero(ctx, sx, sy, uScale);
        this._drawHideSpots(ctx, sx, sy, uScale);
      } else {
        this._drawHideSpots(ctx, sx, sy, uScale);
        this._drawHero(ctx, sx, sy, uScale);
      }

      // ৭. দোকানদার ও তার মাথার ওপর '?' বা '!' অ্যালার্ট আইকন
      this._drawShopkeeper(ctx, sx, sy, uScale);

      // ৮. বিকেল / সন্ধ্যা / রাতের ফ্ল্যাশলাইট লাইটিং ওভারলে
      this._drawMoodLighting(ctx, viewW, viewH, sx, sy);

      // ৯. পার্টিকল ও ফ্লোটিং কয়েন টেক্সট
      this._drawParticles(ctx, sx, sy, uScale);
      this._drawFloatTexts(ctx, sx, sy, uScale);

      ctx.restore();
    },

    _drawExitGuide: function (ctx, sx, sy, uScale) {
      const ex = 148 * sx;
      const ey = 468 * sy;
      const bounce = Math.sin(this.time * 7) * 9 * uScale;

      ctx.save();
      ctx.translate(ex + bounce, ey);

      // সবুজ গ্লো
      const grad = ctx.createRadialGradient(0, 0, 6 * uScale, 0, 0, 74 * uScale);
      grad.addColorStop(0, 'rgba(74, 222, 128, 0.55)');
      grad.addColorStop(1, 'rgba(74, 222, 128, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 74 * uScale, 0, Math.PI * 2);
      ctx.fill();

      // পিল ব্যাজ
      const bw = 136 * uScale;
      const bh = 38 * uScale;
      this._roundRect(ctx, -bw * 0.5, -bh * 0.5, bw, bh, 19 * uScale);
      ctx.fillStyle = '#22c55e';
      ctx.fill();
      ctx.lineWidth = 3 * uScale;
      ctx.strokeStyle = '#14532d';
      ctx.stroke();

      ctx.font = '700 ' + Math.round(17 * uScale) + 'px "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('← পালাও!', 0, 1 * uScale);
      ctx.restore();
    },

    _drawLootPots: function (ctx, sx, sy, uScale) {
      const potImg = this.assets.get('propPot');
      for (let i = 0; i < this.pots.length; i++) {
        const p = this.pots[i];
        if (p.stolen) continue;

        const px = p.x * sx;
        const py = p.y * sy;
        const bob = Math.sin(this.time * 3.8 + p.pulsePhase) * 4 * uScale;
        const isNear = this.nearestPot && this.nearestPot.id === p.id;
        const size = 114 * p.scale * uScale * (isNear ? 1.09 : 1.0);

        ctx.save();
        ctx.translate(px, py + bob);

        // সোনালি আভা
        const glowR = size * (isNear ? 0.95 : 0.72);
        const grad = ctx.createRadialGradient(0, 0, size * 0.1, 0, 0, glowR);
        grad.addColorStop(0, p.glowColor);
        grad.addColorStop(1, 'rgba(255, 224, 94, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, glowR, 0, Math.PI * 2);
        ctx.fill();

        // হাঁড়ির স্প্রাইট
        if (potImg && potImg.complete && potImg.naturalWidth > 0) {
          const aspect = potImg.naturalWidth / potImg.naturalHeight;
          const dw = size * aspect;
          const dh = size;
          ctx.drawImage(potImg, -dw * 0.5, -dh * 0.75, dw, dh);
        }

        // ঝুঁকি/দাম ট্যাগ
        const label = isNear ? 'GRAB! (+' + p.coins + ')' : p.shortName;
        ctx.font = '700 ' + Math.round(13.5 * uScale) + 'px "Hind Siliguri", sans-serif';
        const tw = ctx.measureText(label).width;
        const pw = tw + 18 * uScale;
        const ph = 24 * uScale;
        const ly = -size * 0.92;

        this._roundRect(ctx, -pw * 0.5, ly - ph * 0.5, pw, ph, 12 * uScale);
        ctx.fillStyle = isNear ? '#ea4f3c' : (p.riskLevel >= 3 ? '#b91c1c' : 'rgba(67, 31, 12, 0.88)');
        ctx.fill();
        ctx.lineWidth = 2 * uScale;
        ctx.strokeStyle = isNear ? '#ffe45e' : '#f7b519';
        ctx.stroke();

        ctx.fillStyle = '#fff9eb';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, ly + 1 * uScale);

        ctx.restore();
      }
    },

    _drawHideSpots: function (ctx, sx, sy, uScale) {
      const clayImg = this.assets.get('propClaypots');
      for (let i = 0; i < this.hideSpots.length; i++) {
        const h = this.hideSpots[i];
        const hx = h.x * sx;
        const hy = h.y * sy;
        const isNear = this.nearestHide && this.nearestHide.id === h.id;
        const isActive = this.hero.hidden && this.hero.hideSpotId === h.id;
        const size = 148 * h.scale * uScale;

        ctx.save();
        ctx.translate(hx, hy);

        // মেঝেতে ছায়া
        ctx.fillStyle = 'rgba(35, 14, 4, 0.34)';
        ctx.beginPath();
        ctx.ellipse(0, -4 * uScale, size * 0.5, 13 * uScale, 0, 0, Math.PI * 2);
        ctx.fill();

        // কাছে থাকলে টিল হাইলাইট রিং
        if (isNear || isActive) {
          ctx.strokeStyle = isActive ? '#58e1c8' : 'rgba(88, 225, 200, 0.72)';
          ctx.lineWidth = 3 * uScale;
          ctx.setLineDash([7 * uScale, 5 * uScale]);
          ctx.beginPath();
          ctx.ellipse(0, -4 * uScale, size * 0.56, 17 * uScale, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        if (clayImg && clayImg.complete && clayImg.naturalWidth > 0) {
          const aspect = clayImg.naturalWidth / clayImg.naturalHeight;
          const dw = size * aspect;
          const dh = size;
          ctx.drawImage(clayImg, -dw * 0.5, -dh + 10 * uScale, dw, dh);
        }

        // কাছে থাকলে ছোট "HIDE" প্রম্পট
        if (isNear && !this.hero.hidden) {
          ctx.font = '700 ' + Math.round(12 * uScale) + 'px "Fredoka", sans-serif';
          const tw = ctx.measureText('HIDE').width;
          const pw = tw + 16 * uScale;
          const ph = 21 * uScale;
          this._roundRect(ctx, -pw * 0.5, -size - 8 * uScale, pw, ph, 10 * uScale);
          ctx.fillStyle = 'rgba(14, 122, 105, 0.92)';
          ctx.fill();
          ctx.lineWidth = 1.8 * uScale;
          ctx.strokeStyle = '#a7f3d0';
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('HIDE', 0, -size + 3 * uScale);
        }

        ctx.restore();
      }
    },

    _drawHero: function (ctx, sx, sy, uScale) {
      const h = this.hero;
      const hx = h.x * sx;
      const hy = h.y * sy;
      const spriteKey = this.potsStolen > 0 ? 'heroRun' : 'heroSneak';
      const img = this.assets.get(spriteKey);

      const moving = Math.abs(h.speedX) > 5;
      const bob = h.hidden ? 0 : (moving ? Math.abs(Math.sin(h.walkCycle)) * 10 * uScale : Math.sin(this.time * 3) * 2.5 * uScale);
      const tilt = h.hidden ? 0 : (moving ? Math.sin(h.walkCycle) * 0.065 * h.dir : 0);

      const drawH = (h.hidden ? 175 : (spriteKey === 'heroRun' ? 236 : 246)) * uScale;

      ctx.save();
      ctx.translate(hx, hy);

      // মাটিতে ছায়া
      if (!h.hidden) {
        ctx.fillStyle = 'rgba(32, 12, 4, 0.36)';
        ctx.beginPath();
        ctx.ellipse(0, -4 * uScale, 48 * uScale, 12 * uScale, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // লুকানো অবস্থায় নিচু হয়ে একটু উঁকি দেওয়া
      const yOffset = h.hidden ? -12 * uScale : -bob;
      ctx.translate(0, yOffset);
      ctx.rotate(tilt);
      ctx.scale(h.dir * h.squashX, h.squashY);

      if (h.hidden) {
        ctx.globalAlpha = 0.86;
      }

      if (img && img.complete && img.naturalWidth > 0) {
        const aspect = img.naturalWidth / img.naturalHeight;
        const dw = drawH * aspect;
        ctx.drawImage(img, -dw * 0.5, -drawH + 6 * uScale, dw, drawH);
      }

      ctx.restore();
    },

    _drawVisionCone: function (ctx, sx, sy) {
      const k = this.keeper;
      const skCfg = this.heist.shopkeeper;
      const eyeX = (k.x + k.dir * 26) * sx;
      const eyeY = (k.y - 186) * sy;
      const len = skCfg.visionLength * sx * (k.state === 'turning' ? 0.45 : 1.0);
      const endX = eyeX + k.dir * len;
      const spreadTop = 74 * sy;
      const spreadBottom = 165 * sy;

      const dangerBoost = Math.min(1, this.suspicion / 100);
      const baseAlpha = this.heist.flashlightMode ? 0.34 : 0.24;
      const alpha = baseAlpha + dangerBoost * 0.28 + Math.sin(this.time * 8) * (dangerBoost * 0.06);

      ctx.save();
      const grad = ctx.createLinearGradient(eyeX, eyeY, endX, eyeY);
      if (this.heist.flashlightMode && dangerBoost < 0.35) {
        grad.addColorStop(0, 'rgba(255, 240, 145, ' + (alpha + 0.22).toFixed(3) + ')');
        grad.addColorStop(0.45, 'rgba(255, 110, 64, ' + alpha.toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(239, 68, 68, 0.02)');
      } else {
        grad.addColorStop(0, 'rgba(255, 56, 46, ' + (alpha + 0.22).toFixed(3) + ')');
        grad.addColorStop(0.6, 'rgba(239, 68, 68, ' + alpha.toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(239, 68, 68, 0.02)');
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(eyeX, eyeY);
      ctx.lineTo(endX, eyeY - spreadTop);
      ctx.lineTo(endX, eyeY + spreadBottom);
      ctx.closePath();
      ctx.fill();

      // কোনের ধার হালকা গ্লো
      ctx.strokeStyle = 'rgba(255, 120, 95, ' + (0.28 + dangerBoost * 0.4).toFixed(3) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(eyeX, eyeY);
      ctx.lineTo(endX, eyeY - spreadTop);
      ctx.moveTo(eyeX, eyeY);
      ctx.lineTo(endX, eyeY + spreadBottom);
      ctx.stroke();

      ctx.restore();
    },

    _drawShopkeeper: function (ctx, sx, sy, uScale) {
      const k = this.keeper;
      const kx = k.x * sx;
      const ky = k.y * sy;
      const img = this.assets.get('shopkeeperChase');

      const walking = k.state === 'patrol';
      const bob = walking ? Math.abs(Math.sin(k.walkCycle)) * 8 * uScale : Math.sin(this.time * 2.4) * 2 * uScale;
      const tilt = walking ? Math.sin(k.walkCycle) * 0.045 * k.dir : (k.state === 'spotted' ? -0.08 * k.dir : 0);
      const drawH = 268 * uScale;

      ctx.save();
      ctx.translate(kx, ky);

      // মাটিতে ছায়া
      ctx.fillStyle = 'rgba(32, 12, 4, 0.38)';
      ctx.beginPath();
      ctx.ellipse(0, -4 * uScale, 58 * uScale, 14 * uScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(0, -bob);
      ctx.rotate(tilt);
      ctx.scale(k.dir, 1);

      if (img && img.complete && img.naturalWidth > 0) {
        const aspect = img.naturalWidth / img.naturalHeight;
        const dw = drawH * aspect;
        ctx.drawImage(img, -dw * 0.5, -drawH + 10 * uScale, dw, drawH);
      }
      ctx.restore();

      // মাথার ওপর '?' বা '!' কার্টুন অ্যালার্ট আইকন
      if (k.alertIcon) {
        const scalePop = 1 + k.alertBounce * 0.45;
        const iconY = -drawH - 6 * uScale - Math.abs(Math.sin(this.time * 8)) * 6 * uScale;
        ctx.save();
        ctx.translate(0, iconY);
        ctx.scale(scalePop, scalePop);
        ctx.font = '700 ' + Math.round(48 * uScale) + 'px "Fredoka", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 6 * uScale;
        ctx.strokeStyle = '#4c1808';
        ctx.strokeText(k.alertIcon, 0, 0);
        ctx.fillStyle = k.alertIcon === '!' ? '#ff3b30' : '#ffe45e';
        ctx.fillText(k.alertIcon, 0, 0);
        ctx.restore();
      }

      ctx.restore();
    },

    _drawMoodLighting: function (ctx, viewW, viewH, sx, sy) {
      if (!this.heist) return;
      if (this.heist.tintColor) {
        ctx.fillStyle = this.heist.tintColor;
        ctx.fillRect(0, 0, viewW, viewH);
      }

      // রাতের ফ্ল্যাশলাইট মোডে চারপাশে গাঢ় ভিনিয়েট ও নায়কের চারপাশে হালকা লণ্ঠনের আলো
      if (this.heist.flashlightMode) {
        const hx = this.hero.x * sx;
        const hy = (this.hero.y - 120) * sy;
        const r = Math.max(viewW, viewH) * 0.65;
        const grad = ctx.createRadialGradient(hx, hy, 95 * Math.min(sx, sy), hx, hy, r);
        grad.addColorStop(0, 'rgba(10, 16, 40, 0)');
        grad.addColorStop(0.55, 'rgba(8, 12, 32, 0.25)');
        grad.addColorStop(1, 'rgba(5, 8, 24, 0.64)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, viewW, viewH);
      }
    },

    /* =========================================================
       ৪. পার্টিকল, ধুলো ও ফ্লোটিং টেক্সট হেল্পার
       ========================================================= */
    _spawnDust: function (x, y, count) {
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: x + (Math.random() - 0.5) * 20,
          y: y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 65,
          vy: -25 - Math.random() * 45,
          r: 5 + Math.random() * 7,
          life: 0.4 + Math.random() * 0.25,
          maxLife: 0.65,
          color: '#f5e1c0',
          kind: 'dust'
        });
      }
    },

    _spawnSparkles: function (x, y, count, color) {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 80 + Math.random() * 170;
        this.particles.push({
          x: x,
          y: y - 35,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          r: 4 + Math.random() * 5,
          life: 0.5 + Math.random() * 0.35,
          maxLife: 0.85,
          color: color || '#ffe45e',
          kind: 'spark'
        });
      }
    },

    _addFloatText: function (x, y, text, color) {
      this.floatTexts.push({
        x: x,
        y: y,
        text: text,
        color: color || '#ffe45e',
        life: 1.15,
        maxLife: 1.15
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
        if (p.kind === 'spark') p.vy += 320 * dt;
        else {
          p.vx *= 0.94;
          p.r += 10 * dt;
        }
      }

      for (let j = this.floatTexts.length - 1; j >= 0; j--) {
        const ft = this.floatTexts[j];
        ft.life -= dt;
        if (ft.life <= 0) {
          this.floatTexts.splice(j, 1);
          continue;
        }
        ft.y -= 48 * dt;
      }
    },

    _updateAmbientDust: function (dt) {
      const W = this.cfg.WORLD.W;
      for (let i = 0; i < this.dustMotes.length; i++) {
        const m = this.dustMotes[i];
        m.x += m.vx * dt;
        m.y += (m.vy + Math.sin(this.time * 1.4 + m.phase) * 5) * dt;
        if (m.x > W + 10) m.x = -10;
        if (m.y < 80) m.y = 630;
        if (m.y > 650) m.y = 100;
      }
    },

    _drawDustMotes: function (ctx, sx, sy) {
      ctx.save();
      for (let i = 0; i < this.dustMotes.length; i++) {
        const m = this.dustMotes[i];
        ctx.fillStyle = 'rgba(255, 240, 195, ' + m.alpha.toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(m.x * sx, m.y * sy, m.r * Math.min(sx, sy), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    _drawParticles: function (ctx, sx, sy, uScale) {
      ctx.save();
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const a = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = a;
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
      ctx.font = '700 ' + Math.round(22 * uScale) + 'px "Hind Siliguri", "Fredoka", sans-serif';

      for (let i = 0; i < this.floatTexts.length; i++) {
        const ft = this.floatTexts[i];
        const a = Math.min(1, (ft.life / ft.maxLife) * 1.6);
        ctx.globalAlpha = a;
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

  global.BhaagStealth = BhaagStealth;
})(window);
