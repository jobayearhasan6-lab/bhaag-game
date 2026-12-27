/* =========================================================
   BHAAG! — The Great Sweet Escape মূল অ্যাপ ও গেম কন্ট্রোলার (ধাপ ৯)
   স্ক্রিন ফ্লো • ৬০ FPS লুপ • মাল্টি-টাচ + কিবোর্ড • প্র্যাঙ্ক শপ • ভাইরাল স্কোর কার্ড • PWA রেজিস্ট্রেশন
   ========================================================= */

(function (global) {
  'use strict';

  const MAX_DPR = 2;

  const ICON_SOUND_ON =
    '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>' +
    '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>' +
    '<path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>';

  const ICON_SOUND_OFF =
    '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>' +
    '<line x1="23" y1="9" x2="17" y2="15"></line>' +
    '<line x1="17" y1="9" x2="23" y2="15"></line>';

  const BhaagApp = {
    cfg: null,
    assets: null,
    audio: null,
    stealth: null,
    chase: null,

    // স্ক্রিন ও ফেজ স্টেট
    screen: 'title',       // 'title' | 'game' | 'safehouse'
    phase: 'none',         // 'none' | 'stealth' | 'chase'
    paused: false,
    modalOpen: false,
    currentHeist: null,
    lastRunSummary: null,
    runStartCoins: 0,
    runStartPots: 0,
    lastDisplayedCombo: 1,

    // ক্যানভাস ও ৬০ FPS লুপ
    canvas: null,
    ctx: null,
    viewW: 1280,
    viewH: 720,
    dpr: 1,
    rafId: null,
    lastFrameTs: 0,

    // মাল্টি-টাচ ও কিবোর্ড ইনপুট
    touchInput: {
      left: false,
      right: false,
      grab: false,
      hide: false,
      slide: false,
      dash: false,
      jump: false,
      prank: false
    },
    keyInput: {
      left: false,
      right: false,
      grab: false,
      hide: false,
      slide: false,
      dash: false,
      jump: false,
      prank: false
    },

    // টাইমার ও DOM ক্যাশ
    toastTimer: null,
    calloutTimer: null,
    dom: {},

    /* =========================================================
       ১. বুটস্ট্র্যাপ ও অ্যাসেট লোডিং
       ========================================================= */
    start: function () {
      const self = this;
      this.cfg = global.BhaagConfig;
      this.assets = global.BhaagAssets;
      this.audio = global.BhaagAudio;
      this.stealth = global.BhaagStealth;
      this.chase = global.BhaagChase;

      this._cacheDom();

      if (!this.cfg || !this.assets || !this.audio || !this.stealth || !this.chase) {
        this._setLoadingStatus('গেমের ফাইলগুলো সম্পূর্ণ লোড হয়নি। রিপোজিটরি চেক করুন।');
        return;
      }

      // সেভ স্টেট ও অডিও লোড
      const save = this.cfg.Store.load();
      this.audio.init(save.soundEnabled);
      this._syncSoundButtons();

      // ক্যানভাস সেটআপ
      this.canvas = this.dom.gameCanvas;
      this.ctx = this.canvas ? this.canvas.getContext('2d', { alpha: false }) : null;
      this._resizeCanvas();

      // কন্ট্রোল ও UI ইভেন্ট বাইন্ড
      this._bindTouchControls();
      this._bindKeyboardControls();
      this._bindUiEvents();

      // অফলাইন PWA Service Worker রেজিস্ট্রেশন
      this._registerServiceWorker();

      // ১২টি HD আর্ট অ্যাসেট ডিকোড করে গেম শুরু করা
      this._setLoadingProgress(25);
      this._setLoadingStatus('মিষ্টির দোকান, নায়ক ও দোকানদার সাজানো হচ্ছে...');

      this.assets.loadAll(function (pct, loaded, total) {
        self._setLoadingProgress(20 + Math.round(pct * 0.8));
        self._setLoadingStatus('আর্টওয়ার্ক লোড হচ্ছে (' + loaded + '/' + total + ')...');
      }).then(function () {
        self._applyStaticArt();
        self._refreshTitleScreen();
        self._refreshSafehouseScreen();
        self._showScreen('title');

        setTimeout(function () {
          if (self.dom.loadingScreen) {
            self.dom.loadingScreen.classList.add('fade-out');
          }
        }, 260);

        // ৬০ FPS রেন্ডার লুপ শুরু
        self.lastFrameTs = performance.now();
        self._loop(self.lastFrameTs);
      });
    },

    _applyStaticArt: function () {
      if (this.dom.titleBgImg) {
        this.dom.titleBgImg.src = this.assets.getDataUri('bgTitle');
      }
      if (this.dom.titleLogoImg) {
        this.dom.titleLogoImg.src = this.assets.getDataUri('logoBhaag');
      }
      if (this.dom.safehouseBgImg) {
        this.dom.safehouseBgImg.src = this.assets.getDataUri('bgSafehouse');
      }
    },

    _registerServiceWorker: function () {
      try {
        if ('serviceWorker' in global.navigator && global.location && global.location.protocol !== 'file:') {
          global.navigator.serviceWorker.register('./sw.js').catch(function () {});
        }
      } catch (_) {}
    },

    /* =========================================================
       ২. স্ক্রিন সুইচিং ও HUD রিফ্রেশ
       ========================================================= */
    _showScreen: function (target) {
      this.screen = target;
      this._releaseAllInputs();

      const map = {
        title: this.dom.screenTitle,
        game: this.dom.screenGame,
        safehouse: this.dom.screenSafehouse
      };
      for (const key in map) {
        if (Object.prototype.hasOwnProperty.call(map, key) && map[key]) {
          map[key].classList.toggle('active', key === target);
        }
      }

      if (target === 'title') {
        this.phase = 'none';
        this.paused = false;
        this.audio.stopMusic();
        this._refreshTitleScreen();
      } else if (target === 'safehouse') {
        this.phase = 'none';
        this.paused = false;
        this.audio.stopMusic();
        this._refreshSafehouseScreen();
      } else if (target === 'game') {
        this._resizeCanvas();
      }
    },

    _refreshTitleScreen: function () {
      const s = this.cfg.Store.getState();
      const heist = this.cfg.getHeistConfig(s.currentHeist);
      const daily = this.cfg.Store.getDailyMissionInfo();

      if (this.dom.titleCoins) this.dom.titleCoins.textContent = this.cfg.formatNumber(s.coins);
      if (this.dom.titlePots) this.dom.titlePots.textContent = this.cfg.formatNumber(s.totalPots);
      if (this.dom.titleHeistBadge) this.dom.titleHeistBadge.textContent = heist.title;

      if (this.dom.dailyMissionText) {
        this.dom.dailyMissionText.textContent = daily.claimed
          ? 'সম্পন্ন! (+' + this.cfg.toBnDigits(daily.mission.reward) + ')'
          : this.cfg.toBnDigits(daily.progress) + '/' + this.cfg.toBnDigits(daily.target) + ' • ' + daily.mission.labelBn.split(' ')[1];
      }
      if (this.dom.dailyMissionFill) {
        this.dom.dailyMissionFill.style.width = daily.pct + '%';
      }
    },

    _refreshSafehouseScreen: function () {
      const s = this.cfg.Store.getState();
      const heist = this.cfg.getHeistConfig(s.currentHeist);

      if (this.dom.shopCoins) this.dom.shopCoins.textContent = this.cfg.formatNumber(s.coins);
      if (this.dom.shopPots) this.dom.shopPots.textContent = this.cfg.formatNumber(s.totalPots);
      if (this.dom.safehouseHeistInfo) {
        this.dom.safehouseHeistInfo.textContent = 'পরবর্তী মিশন: ' + heist.shortTitle;
      }

      this._renderShopCards();
    },

    _renderShopCards: function () {
      const self = this;
      const container = this.dom.shopCardsList;
      if (!container) return;

      const s = this.cfg.Store.getState();
      const upgrades = this.cfg.UPGRADES;
      container.innerHTML = '';

      for (let i = 0; i < upgrades.length; i++) {
        const u = upgrades[i];
        const lvl = this.cfg.Store.getUpgradeLevel(u.id);
        const cost = this.cfg.Store.getUpgradeCost(u.id);
        const isMax = cost === null;
        const canAfford = !isMax && s.coins >= cost;

        const card = document.createElement('div');
        card.className = 'shop-card';

        const iconBox = document.createElement('div');
        iconBox.className = 'shop-card-icon';
        iconBox.setAttribute('aria-hidden', 'true');
        iconBox.textContent = u.icon;

        const info = document.createElement('div');
        info.className = 'shop-card-info';

        const title = document.createElement('div');
        title.className = 'shop-card-title';
        title.textContent = u.title;

        const sub = document.createElement('div');
        sub.className = 'shop-card-sub';
        sub.textContent = u.describe(lvl);

        const stars = document.createElement('div');
        stars.className = 'shop-card-stars';
        stars.setAttribute('aria-label', 'লেভেল ' + lvl + '/' + u.maxLevel);
        for (let st = 1; st <= u.maxLevel; st++) {
          const sp = document.createElement('span');
          sp.className = st <= lvl ? 'st-on' : 'st-off';
          sp.textContent = '★';
          stars.appendChild(sp);
        }

        info.appendChild(title);
        info.appendChild(sub);
        info.appendChild(stars);

        const buyBtn = document.createElement('button');
        buyBtn.type = 'button';
        buyBtn.className = 'shop-buy-btn' + (isMax ? ' is-max' : (!canAfford ? ' is-locked' : ''));
        buyBtn.textContent = isMax ? 'MAX ✓' : '$ ' + this.cfg.formatNumber(cost);

        buyBtn.addEventListener('click', (function (upgradeId) {
          return function () {
            self.audio.unlock();
            const res = self.cfg.Store.buyUpgrade(upgradeId);
            if (res.ok) {
              self.audio.playBuy();
              self._refreshSafehouseScreen();
              self._refreshTitleScreen();
              self._popElement(self.dom.shopCoins ? self.dom.shopCoins.parentElement : null);
              self._showToast(res.item.bnName + ' লেভেল ' + res.newLevel + ' আপগ্রেড হয়েছে!', 2200);
            } else if (res.reason === 'max') {
              self.audio.playTap();
              self._showToast('এটি ইতিমধ্যেই সর্বোচ্চ লেভেলে আছে!');
            } else {
              self.audio.playError();
              self._showToast('আরও ' + self.cfg.formatNumber(res.needed || 0) + ' কয়েন দরকার!', 2000);
            }
          };
        })(u.id));

        card.appendChild(iconBox);
        card.appendChild(info);
        card.appendChild(buyBtn);
        container.appendChild(card);
      }
    },

    /* =========================================================
       ৩. হেইস্ট শুরু: ফেজ ১ (স্টিলথ) -> ফেজ ২ (ছাদে ধাওয়া) -> রেজাল্ট
       ========================================================= */
    startHeist: function () {
      const self = this;
      this.audio.unlock();
      this._closeAllModals();

      const s = this.cfg.Store.getState();
      this.currentHeist = this.cfg.getHeistConfig(s.currentHeist);
      this.runStartCoins = s.coins;
      this.runStartPots = s.totalPots;
      this.lastDisplayedCombo = 1;
      this.paused = false;

      this._showScreen('game');
      this.phase = 'stealth';

      // ফেজ ১-এর HUD ও কন্ট্রোল দেখাও
      this._setPhaseUi('stealth');
      if (this.dom.hudCoins) this.dom.hudCoins.textContent = this.cfg.formatNumber(this.runStartCoins);
      if (this.dom.hudPots) this.dom.hudPots.textContent = this.cfg.formatNumber(this.runStartPots);

      this.stealth.init(this.currentHeist, {
        onHudUpdate: function (hud) {
          self._updateStealthHud(hud);
        },
        onLootCollected: function (pot, totals) {
          self._popElement(self.dom.hudCoins ? self.dom.hudCoins.parentElement : null);
          self._popElement(self.dom.hudPots ? self.dom.hudPots.parentElement : null);
        },
        onCallout: function (msg, ms) {
          self._showCallout(msg, ms);
        },
        onStartChase: function (carryData) {
          self._beginChasePhase(carryData);
        },
        onCaughtEmpty: function (info) {
          self._handleRunComplete({
            won: false,
            reason: 'shop_caught',
            potsStolen: 0,
            coinsEarned: 0,
            pranksHit: 0,
            maxCombo: 1,
            stars: 0
          });
        }
      });

      this.audio.startMusic('stealth');
      this._showCallout(this.currentHeist.shortTitle + ' • চুপিচুপি চুরি করো!', 1450);
    },

    _beginChasePhase: function (carryData) {
      const self = this;
      this._releaseAllInputs();
      this.phase = 'chase';
      this.lastDisplayedCombo = 1;

      this._setPhaseUi('chase');

      const s = this.cfg.Store.getState();
      const upStats = this.cfg.getUpgradeStats(s.upgrades);

      this.chase.init(this.currentHeist, carryData, upStats, {
        onHudUpdate: function (hud) {
          self._updateChaseHud(hud);
        },
        onCallout: function (msg, ms) {
          self._showCallout(msg, ms);
        },
        onFinish: function (summary) {
          self._handleRunComplete(summary);
        }
      });

      this.audio.startMusic('chase');
    },

    _setPhaseUi: function (phaseName) {
      const isStealth = phaseName === 'stealth';

      if (this.dom.hudStealthGauge) this.dom.hudStealthGauge.classList.toggle('hidden', !isStealth);
      if (this.dom.controlsStealth) this.dom.controlsStealth.classList.toggle('hidden', !isStealth);

      if (this.dom.hudChaseProgress) this.dom.hudChaseProgress.classList.toggle('hidden', isStealth);
      if (this.dom.controlsChase) this.dom.controlsChase.classList.toggle('hidden', isStealth);
      if (this.dom.hudComboBadge) this.dom.hudComboBadge.classList.add('hidden');
    },

    _updateStealthHud: function (hud) {
      if (this.dom.stealthMeterFill) {
        this.dom.stealthMeterFill.style.width = Math.max(0, Math.min(100, hud.suspicion)) + '%';
      }
      if (this.dom.hudStealthGauge) {
        this.dom.hudStealthGauge.classList.toggle('is-hidden-safe', Boolean(hud.hidden));
        this.dom.hudStealthGauge.classList.toggle('is-danger', !hud.hidden && hud.suspicion >= 60);
      }
      if (this.dom.stealthStatusPill) {
        this.dom.stealthStatusPill.textContent = hud.hidden
          ? 'লুকানো'
          : hud.suspicion >= 65
            ? 'বিপদ!'
            : hud.suspicion >= 25
              ? 'সতর্ক!'
              : 'নিরাপদ';
      }
      if (this.dom.stealthHintPill && hud.hint) {
        this.dom.stealthHintPill.textContent = hud.hint;
      }
      if (this.dom.btnGrab) {
        this.dom.btnGrab.classList.toggle('is-ready', Boolean(hud.grabReady));
      }
      if (this.dom.btnHide) {
        this.dom.btnHide.classList.toggle('is-active', Boolean(hud.hidden));
      }
      if (this.dom.hudCoins) {
        this.dom.hudCoins.textContent = this.cfg.formatNumber(this.runStartCoins + (hud.coinsEarned || 0));
      }
      if (this.dom.hudPots) {
        this.dom.hudPots.textContent = this.cfg.formatNumber(this.runStartPots + (hud.potsStolen || 0));
      }
    },

    _updateChaseHud: function (hud) {
      if (this.dom.chaseTrackFill) {
        this.dom.chaseTrackFill.style.width = hud.heroPct.toFixed(1) + '%';
      }
      if (this.dom.chaseHeroMarker) {
        this.dom.chaseHeroMarker.style.left = hud.heroPct.toFixed(1) + '%';
      }
      if (this.dom.chaseChaserMarker) {
        this.dom.chaseChaserMarker.style.left = hud.chaserPct.toFixed(1) + '%';
      }
      if (this.dom.hudCoins) {
        this.dom.hudCoins.textContent = this.cfg.formatNumber(this.runStartCoins + (hud.coinsEarned || 0));
      }
      if (this.dom.hudPots) {
        this.dom.hudPots.textContent = this.cfg.formatNumber(this.runStartPots + (hud.potsStolen || 0));
      }
      if (this.dom.prankCountBadge) {
        this.dom.prankCountBadge.textContent = String(hud.prankCharges);
      }
      if (this.dom.btnPrank) {
        this.dom.btnPrank.classList.toggle('is-empty', hud.prankCharges <= 0);
      }
      if (this.dom.dashCooldownRing) {
        this.dom.dashCooldownRing.style.height = Math.max(0, Math.min(100, hud.dashCooldownPct || 0)) + '%';
      }

      if (this.dom.hudComboBadge && this.dom.hudComboText) {
        if (hud.combo >= 2) {
          this.dom.hudComboBadge.classList.remove('hidden');
          this.dom.hudComboText.textContent = 'x' + hud.combo + ' COMBO!';
          if (hud.combo !== this.lastDisplayedCombo) {
            this.lastDisplayedCombo = hud.combo;
            // পপ অ্যানিমেশন রিট্রিগার
            this.dom.hudComboBadge.style.animation = 'none';
            void this.dom.hudComboBadge.offsetWidth;
            this.dom.hudComboBadge.style.animation = '';
          }
        } else {
          this.dom.hudComboBadge.classList.add('hidden');
          this.lastDisplayedCombo = 1;
        }
      }
    },

    _handleRunComplete: function (summary) {
      this._releaseAllInputs();
      this.paused = true;
      this.audio.stopMusic();

      const recorded = this.cfg.Store.recordRunResult(summary);
      const totalEarned = (summary.coinsEarned || 0) + (recorded.dailyBonus || 0);

      this.lastRunSummary = Object.assign({}, summary, {
        heistNumber: this.currentHeist ? this.currentHeist.number : 1,
        dailyBonus: recorded.dailyBonus || 0,
        totalEarned: totalEarned
      });

      if (recorded.dailyBonus > 0) {
        this._showToast('ডেইলি মিশন কমপ্লিট! বোনাস +' + recorded.dailyBonus + ' কয়েন!', 3600);
      }

      this._openResultModal(this.lastRunSummary);
    },

    _openResultModal: function (res) {
      const lines = this.cfg.COMEDY_LINES;
      if (this.dom.resultTitle) {
        this.dom.resultTitle.textContent = res.won
          ? lines.pick(lines.winTitles)
          : lines.pick(lines.caughtTitles);
      }

      if (this.dom.resultSubtitle) {
        if (res.won) {
          this.dom.resultSubtitle.textContent = lines.pick(lines.winSubtitles);
        } else if (res.reason === 'shop_caught') {
          this.dom.resultSubtitle.textContent = 'মিষ্টির হাঁড়ি নেওয়ার আগেই ধরা পড়ে গেছ! মাটির কলসের পেছনে HIDE করে সময় নাও।';
        } else if (res.reason === 'fell_gap') {
          this.dom.resultSubtitle.textContent = 'ছাদের ফাঁকে পড়ে গেছ! বাতাসে দ্বিতীয়বার JUMP চেপে ডাবল জাম্প দাও।';
        } else if (res.reason === 'dog_caught') {
          this.dom.resultSubtitle.textContent = 'পাড়ার কুকুরটা ধরে ফেলেছে! কাছে এলেই PRANK চেপে কলার খোসা ছাড়ো!';
        } else {
          this.dom.resultSubtitle.textContent = lines.pick(lines.caughtSubtitles);
        }
      }

      if (this.dom.resultStars) {
        const starEls = this.dom.resultStars.querySelectorAll('.star');
        for (let i = 0; i < starEls.length; i++) {
          starEls[i].classList.toggle('earned', i < (res.stars || 0));
        }
      }

      if (this.dom.resPots) this.dom.resPots.textContent = String(res.won ? (res.potsStolen || 0) : 0);
      if (this.dom.resCombo) this.dom.resCombo.textContent = 'x' + Math.max(1, res.maxCombo || 1);
      if (this.dom.resCoins) this.dom.resCoins.textContent = '+' + this.cfg.formatNumber(res.totalEarned || 0);

      if (this.dom.btnResultPrimary) {
        this.dom.btnResultPrimary.textContent = res.won ? 'সেফ হাউস ও শপ' : 'প্র্যাঙ্ক শপ দেখো';
      }

      this.modalOpen = true;
      if (this.dom.modalResult) {
        this.dom.modalResult.classList.remove('hidden');
      }
    },

    /* =========================================================
       ৪. ৬০ FPS মূল গেম লুপ ও ক্যানভাস রিসাইজ
       ========================================================= */
    _loop: function (ts) {
      const self = this;
      this.rafId = global.requestAnimationFrame(function (nextTs) {
        self._loop(nextTs);
      });

      const dt = Math.min(Math.max((ts - this.lastFrameTs) / 1000, 0), 0.055);
      this.lastFrameTs = ts;

      if (this.screen !== 'game' || !this.ctx) return;

      const input = this.paused || this.modalOpen ? this._emptyInput() : this._getMergedInput();

      this.ctx.save();
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      if (this.phase === 'stealth') {
        if (!this.paused && !this.modalOpen) {
          this.stealth.update(dt, input);
        }
        this.stealth.render(this.ctx, this.viewW, this.viewH);
      } else if (this.phase === 'chase') {
        if (!this.paused && !this.modalOpen) {
          this.chase.update(dt, input);
        }
        this.chase.render(this.ctx, this.viewW, this.viewH);
      }

      this.ctx.restore();
    },

    _resizeCanvas: function () {
      if (!this.canvas) return;
      this.dpr = Math.min(global.devicePixelRatio || 1, MAX_DPR);
      const w = Math.max(320, global.innerWidth || 1280);
      const h = Math.max(240, global.innerHeight || 720);
      this.viewW = w;
      this.viewH = h;
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
    },

    /* =========================================================
       ৫. ভাইরাল সোশ্যাল মিডিয়া স্কোর কার্ড জেনারেটর (PNG ডাউনলোড / শেয়ার)
       ========================================================= */
    _shareScoreCard: function () {
      const res = this.lastRunSummary;
      if (!res) return;

      const c = document.createElement('canvas');
      c.width = 1080;
      c.height = 608;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      // ১. আসল ব্যাকগ্রাউন্ড
      const bg = this.assets.get(res.won ? 'bgSafehouse' : 'bgTitle');
      if (bg && bg.complete && bg.naturalWidth > 0) {
        ctx.drawImage(bg, 0, 0, c.width, c.height);
      } else {
        ctx.fillStyle = '#3d1c0c';
        ctx.fillRect(0, 0, c.width, c.height);
      }

      // গাঢ় ভিনিয়েট
      const grad = ctx.createLinearGradient(0, 0, c.width, 0);
      grad.addColorStop(0, 'rgba(30, 11, 4, 0.25)');
      grad.addColorStop(0.55, 'rgba(30, 11, 4, 0.72)');
      grad.addColorStop(1, 'rgba(30, 11, 4, 0.88)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, c.width, c.height);

      // ২. লোগো (বামে ওপরে)
      const logo = this.assets.get('logoBhaag');
      if (logo && logo.complete && logo.naturalWidth > 0) {
        const lw = 340;
        const lh = lw * (logo.naturalHeight / logo.naturalWidth);
        ctx.drawImage(logo, 34, 24, lw, lh);
      }

      // ৩. ডান পাশে কাঠের রেজাল্ট বোর্ড
      const bx = 460;
      const by = 56;
      const bw = 572;
      const bh = 496;
      this._roundRect(ctx, bx, by, bw, bh, 28);
      const boardGrad = ctx.createLinearGradient(0, by, 0, by + bh);
      boardGrad.addColorStop(0, '#dc9449');
      boardGrad.addColorStop(1, '#a95c20');
      ctx.fillStyle = boardGrad;
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#4c230f';
      ctx.stroke();

      // শিরোনাম
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 40px "Hind Siliguri", "Fredoka", sans-serif';
      ctx.fillStyle = '#fff9eb';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#4c1808';
      const headline = res.won ? 'সুপার এস্কেপ! (হেইস্ট ' + res.heistNumber + ')' : 'ঝাঁটার বাড়ি! (হেইস্ট ' + res.heistNumber + ')';
      ctx.strokeText(headline, bx + bw * 0.5, by + 62);
      ctx.fillText(headline, bx + bw * 0.5, by + 62);

      // স্টার রেটিং
      let starsStr = '';
      for (let i = 0; i < 3; i++) starsStr += i < (res.stars || 0) ? '★ ' : '☆ ';
      ctx.font = '700 54px sans-serif';
      ctx.fillStyle = '#ffe45e';
      ctx.strokeText(starsStr.trim(), bx + bw * 0.5, by + 132);
      ctx.fillText(starsStr.trim(), bx + bw * 0.5, by + 132);

      // ৩টি স্ট্যাট বক্স
      const stats = [
        { label: 'মিষ্টির হাঁড়ি', val: String(res.won ? (res.potsStolen || 0) : 0) },
        { label: 'সেরা কম্বো', val: 'x' + Math.max(1, res.maxCombo || 1) },
        { label: 'কয়েন', val: '+' + this.cfg.formatNumber(res.totalEarned || 0) }
      ];
      for (let k = 0; k < stats.length; k++) {
        const sx = bx + 28 + k * 176;
        const sy = by + 188;
        this._roundRect(ctx, sx, sy, 162, 128, 18);
        ctx.fillStyle = '#fff8e7';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#d49e52';
        ctx.stroke();

        ctx.font = '700 20px "Hind Siliguri", sans-serif';
        ctx.fillStyle = '#7a4c2a';
        ctx.fillText(stats[k].label, sx + 81, sy + 36);

        ctx.font = '700 40px "Fredoka", sans-serif';
        ctx.fillStyle = '#7c2d12';
        ctx.fillText(stats[k].val, sx + 81, sy + 88);
      }

      // ফানি ট্যাগলাইন
      ctx.font = '700 24px "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#fff7e0';
      const funnyLine = res.won
        ? 'দোকানদারের ঝাঁটা আর কুকুর—কেউ ধরতে পারল না!'
        : 'পরের বার কলার খোসা দিয়ে প্রতিশোধ নেবই!';
      ctx.fillText(funnyLine, bx + bw * 0.5, by + 372);

      ctx.font = '700 20px "Fredoka", sans-serif';
      ctx.fillStyle = '#ffe45e';
      ctx.fillText('BHAAG! — THE GREAT SWEET ESCAPE', bx + bw * 0.5, by + 440);

      // ডাউনলোড বা নেটিভ শেয়ার
      const self = this;
      try {
        c.toBlob(function (blob) {
          if (!blob) return;
          const fileName = 'BHAAG-score-heist-' + res.heistNumber + '.png';
          if (global.navigator && global.navigator.share && typeof File !== 'undefined') {
            try {
              const file = new File([blob], fileName, { type: 'image/png' });
              if (!global.navigator.canShare || global.navigator.canShare({ files: [file] })) {
                global.navigator.share({
                  title: 'BHAAG! — The Great Sweet Escape',
                  text: funnyLine + ' (কম্বো x' + Math.max(1, res.maxCombo || 1) + ')',
                  files: [file]
                }).catch(function () {
                  self._downloadBlob(blob, fileName);
                });
                return;
              }
            } catch (_) {}
          }
          self._downloadBlob(blob, fileName);
        }, 'image/png');
      } catch (_) {
        this._showToast('স্কোর কার্ড তৈরি করা যায়নি।');
      }
    },

    _downloadBlob: function (blob, fileName) {
      try {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1800);
        this._showToast('স্কোর কার্ড সেভ হয়েছে! এখন সোশ্যাল মিডিয়ায় শেয়ার করো।', 3000);
      } catch (_) {
        this._showToast('ডাউনলোড করা যায়নি।');
      }
    },

    /* =========================================================
       ৬. মাল্টি-টাচ কন্ট্রোল ও কিবোর্ড বাইন্ডিং
       ========================================================= */
    _bindTouchControls: function () {
      this._bindHoldButton(this.dom.btnSneakLeft, 'left');
      this._bindHoldButton(this.dom.btnSneakRight, 'right');
      this._bindHoldButton(this.dom.btnGrab, 'grab');
      this._bindHoldButton(this.dom.btnHide, 'hide');

      this._bindHoldButton(this.dom.btnSlide, 'slide');
      this._bindHoldButton(this.dom.btnDash, 'dash');
      this._bindHoldButton(this.dom.btnJump, 'jump');
      this._bindHoldButton(this.dom.btnPrank, 'prank');
    },

    _bindHoldButton: function (el, action) {
      const self = this;
      if (!el) return;
      const pointers = new Set();

      const sync = function () {
        const active = pointers.size > 0;
        self.touchInput[action] = active;
        el.classList.toggle('is-pressed', active || self.keyInput[action]);
      };

      el.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        self.audio.unlock();
        pointers.add(ev.pointerId);
        try { el.setPointerCapture(ev.pointerId); } catch (_) {}
        sync();
      });

      const release = function (ev) {
        if (pointers.has(ev.pointerId)) {
          pointers.delete(ev.pointerId);
          sync();
        }
      };

      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
      el.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    },

    _bindKeyboardControls: function () {
      const self = this;

      global.addEventListener('keydown', function (e) {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const code = e.code || '';
        const key = (e.key || '').toLowerCase();

        if (code === 'ArrowLeft' || key === 'a') {
          e.preventDefault();
          self.audio.unlock();
          self._setKey('left', true, self.dom.btnSneakLeft);
        } else if (code === 'ArrowRight' || key === 'd') {
          e.preventDefault();
          self.audio.unlock();
          self._setKey('right', true, self.dom.btnSneakRight);
        } else if (key === 'e') {
          e.preventDefault();
          self.audio.unlock();
          self._setKey('grab', true, self.dom.btnGrab);
        } else if (code === 'ArrowDown' || key === 's') {
          e.preventDefault();
          self.audio.unlock();
          self._setKey('hide', true, self.dom.btnHide);
          self._setKey('slide', true, self.dom.btnSlide);
        } else if (code === 'Space' || code === 'ArrowUp' || key === 'w') {
          e.preventDefault();
          self.audio.unlock();
          self._setKey('jump', true, self.dom.btnJump);
        } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
          e.preventDefault();
          self.audio.unlock();
          self._setKey('dash', true, self.dom.btnDash);
        } else if (key === 'f') {
          e.preventDefault();
          self.audio.unlock();
          self._setKey('prank', true, self.dom.btnPrank);
        } else if (!e.repeat && (code === 'Escape' || key === 'p')) {
          if (self.screen === 'game') {
            if (self.dom.modalPause && !self.dom.modalPause.classList.contains('hidden')) {
              self._setPaused(false);
            } else if (!self.modalOpen) {
              self._setPaused(true);
            }
          } else if (self.dom.modalGuide && !self.dom.modalGuide.classList.contains('hidden')) {
            self._closeAllModals();
          }
        }
      });

      global.addEventListener('keyup', function (e) {
        const code = e.code || '';
        const key = (e.key || '').toLowerCase();

        if (code === 'ArrowLeft' || key === 'a') self._setKey('left', false, self.dom.btnSneakLeft);
        else if (code === 'ArrowRight' || key === 'd') self._setKey('right', false, self.dom.btnSneakRight);
        else if (key === 'e') self._setKey('grab', false, self.dom.btnGrab);
        else if (code === 'ArrowDown' || key === 's') {
          self._setKey('hide', false, self.dom.btnHide);
          self._setKey('slide', false, self.dom.btnSlide);
        } else if (code === 'Space' || code === 'ArrowUp' || key === 'w') self._setKey('jump', false, self.dom.btnJump);
        else if (code === 'ShiftLeft' || code === 'ShiftRight') self._setKey('dash', false, self.dom.btnDash);
        else if (key === 'f') self._setKey('prank', false, self.dom.btnPrank);
      });

      const onBlur = function () {
        self._releaseAllInputs();
        if (self.screen === 'game' && !self.modalOpen) {
          self._setPaused(true);
        }
      };

      global.addEventListener('blur', onBlur);
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) onBlur();
      });
    },

    _setKey: function (action, pressed, el) {
      this.keyInput[action] = pressed;
      if (el) {
        el.classList.toggle('is-pressed', pressed || this.touchInput[action]);
      }
    },

    _emptyInput: function () {
      return { left: false, right: false, grab: false, hide: false, slide: false, dash: false, jump: false, prank: false };
    },

    _getMergedInput: function () {
      return {
        left: this.touchInput.left || this.keyInput.left,
        right: this.touchInput.right || this.keyInput.right,
        grab: this.touchInput.grab || this.keyInput.grab,
        hide: this.touchInput.hide || this.keyInput.hide,
        slide: this.touchInput.slide || this.keyInput.slide,
        dash: this.touchInput.dash || this.keyInput.dash,
        jump: this.touchInput.jump || this.keyInput.jump,
        prank: this.touchInput.prank || this.keyInput.prank
      };
    },

    _releaseAllInputs: function () {
      const keys = Object.keys(this.touchInput);
      for (let i = 0; i < keys.length; i++) {
        this.touchInput[keys[i]] = false;
        this.keyInput[keys[i]] = false;
      }
      const btns = [
        this.dom.btnSneakLeft,
        this.dom.btnSneakRight,
        this.dom.btnGrab,
        this.dom.btnHide,
        this.dom.btnSlide,
        this.dom.btnDash,
        this.dom.btnJump,
        this.dom.btnPrank
      ];
      for (let j = 0; j < btns.length; j++) {
        if (btns[j]) btns[j].classList.remove('is-pressed');
      }
    },

    /* =========================================================
       ৭. UI বাটন, পজ, ফুলস্ক্রিন ও সাউন্ড ইভেন্ট
       ========================================================= */
    _bindUiEvents: function () {
      const self = this;

      // রোটেট ওভারলে
      if (this.dom.btnEnterLandscape) {
        this.dom.btnEnterLandscape.addEventListener('click', function () {
          self.audio.unlock();
          self._enterFullscreenLandscape();
        });
      }
      if (this.dom.btnDismissRotate) {
        this.dom.btnDismissRotate.addEventListener('click', function () {
          if (self.dom.rotateOverlay) self.dom.rotateOverlay.classList.add('is-dismissed');
          self._resizeCanvas();
        });
      }

      // টাইটেল স্ক্রিন বাটন
      if (this.dom.btnPlay) {
        this.dom.btnPlay.addEventListener('click', function () {
          self.audio.unlock();
          self.audio.playTap();
          self.startHeist();
        });
      }
      if (this.dom.btnTitleShop) {
        this.dom.btnTitleShop.addEventListener('click', function () {
          self.audio.unlock();
          self.audio.playTap();
          self._showScreen('safehouse');
        });
      }
      if (this.dom.btnTitleGuide) {
        this.dom.btnTitleGuide.addEventListener('click', function () {
          self.audio.unlock();
          self.audio.playTap();
          self.modalOpen = true;
          if (self.dom.modalGuide) self.dom.modalGuide.classList.remove('hidden');
        });
      }
      if (this.dom.btnCloseGuide) {
        this.dom.btnCloseGuide.addEventListener('click', function () {
          self.audio.playTap();
          self._closeAllModals();
        });
      }
      if (this.dom.btnTitleFullscreen) {
        this.dom.btnTitleFullscreen.addEventListener('click', function () {
          self.audio.unlock();
          self.audio.playTap();
          self._toggleFullscreen();
        });
      }

      // সাউন্ড টগল (সব ৩টি স্ক্রিনের বাটন সিঙ্ক থাকবে)
      const soundBtns = [this.dom.btnTitleSound, this.dom.btnGameSound, this.dom.btnShopSound];
      for (let i = 0; i < soundBtns.length; i++) {
        if (!soundBtns[i]) continue;
        soundBtns[i].addEventListener('click', function () {
          const next = !self.audio.isEnabled();
          self.audio.setEnabled(next);
          self.cfg.Store.setSound(next);
          self._syncSoundButtons();
          if (next) {
            self.audio.playTap();
            self._showToast('সাউন্ড চালু হয়েছে');
          } else {
            self._showToast('সাউন্ড বন্ধ করা হয়েছে');
          }
        });
      }

      // গেমপ্লে পজ বাটন ও পজ মডাল
      if (this.dom.btnPause) {
        this.dom.btnPause.addEventListener('click', function () {
          self.audio.playTap();
          self._setPaused(true);
        });
      }
      if (this.dom.btnResume) {
        this.dom.btnResume.addEventListener('click', function () {
          self.audio.playTap();
          self._setPaused(false);
        });
      }
      if (this.dom.btnRestartHeist) {
        this.dom.btnRestartHeist.addEventListener('click', function () {
          self.audio.playTap();
          self.startHeist();
        });
      }
      if (this.dom.btnPauseShop) {
        this.dom.btnPauseShop.addEventListener('click', function () {
          self.audio.playTap();
          self._closeAllModals();
          self._showScreen('safehouse');
        });
      }
      if (this.dom.btnPauseHome) {
        this.dom.btnPauseHome.addEventListener('click', function () {
          self.audio.playTap();
          self._closeAllModals();
          self._showScreen('title');
        });
      }

      // রেজাল্ট মডাল বাটন
      if (this.dom.btnResultPrimary) {
        this.dom.btnResultPrimary.addEventListener('click', function () {
          self.audio.playTap();
          self._closeAllModals();
          self._showScreen('safehouse');
        });
      }
      if (this.dom.btnResultRetry) {
        this.dom.btnResultRetry.addEventListener('click', function () {
          self.audio.playTap();
          self.startHeist();
        });
      }
      if (this.dom.btnShareCard) {
        this.dom.btnShareCard.addEventListener('click', function () {
          self.audio.playTap();
          self._shareScoreCard();
        });
      }

      // সেফ হাউস ও প্র্যাঙ্ক শপ বাটন
      if (this.dom.btnNextHeist) {
        this.dom.btnNextHeist.addEventListener('click', function () {
          self.audio.unlock();
          self.audio.playTap();
          self.startHeist();
        });
      }
      if (this.dom.btnShopHome) {
        this.dom.btnShopHome.addEventListener('click', function () {
          self.audio.playTap();
          self._showScreen('title');
        });
      }

      // মডাল ব্যাকড্রপ ক্লিক (শুধু গাইড ও পজে)
      if (this.dom.modalGuide) {
        this.dom.modalGuide.addEventListener('click', function (ev) {
          if (ev.target === self.dom.modalGuide) self._closeAllModals();
        });
      }
      if (this.dom.modalPause) {
        this.dom.modalPause.addEventListener('click', function (ev) {
          if (ev.target === self.dom.modalPause) self._setPaused(false);
        });
      }

      // রিসাইজ ও ফুলস্ক্রিন লিসেনার
      global.addEventListener('resize', function () {
        self._resizeCanvas();
      });
      global.addEventListener('orientationchange', function () {
        setTimeout(function () { self._resizeCanvas(); }, 180);
      });
      document.addEventListener('fullscreenchange', function () {
        if (self.dom.btnTitleFullscreen) {
          self.dom.btnTitleFullscreen.classList.toggle('is-active', Boolean(document.fullscreenElement));
        }
        self._resizeCanvas();
      });
    },

    _setPaused: function (flag) {
      this.paused = Boolean(flag);
      this.modalOpen = this.paused;
      this._releaseAllInputs();
      this.audio.setMusicPaused(this.paused);
      if (this.dom.modalPause) {
        this.dom.modalPause.classList.toggle('hidden', !this.paused);
      }
    },

    _closeAllModals: function () {
      this.modalOpen = false;
      this.paused = false;
      if (this.dom.modalPause) this.dom.modalPause.classList.add('hidden');
      if (this.dom.modalResult) this.dom.modalResult.classList.add('hidden');
      if (this.dom.modalGuide) this.dom.modalGuide.classList.add('hidden');
    },

    _enterFullscreenLandscape: async function () {
      if (this.dom.rotateOverlay) this.dom.rotateOverlay.classList.add('is-dismissed');
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } catch (_) {}
      try {
        if (screen.orientation && screen.orientation.lock) {
          await screen.orientation.lock('landscape');
        }
      } catch (_) {}
      this._resizeCanvas();
    },

    _toggleFullscreen: async function () {
      try {
        if (document.fullscreenElement) {
          if (document.exitFullscreen) await document.exitFullscreen();
        } else if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
          if (screen.orientation && screen.orientation.lock) {
            screen.orientation.lock('landscape').catch(function () {});
          }
        }
      } catch (_) {
        this._showToast('এই ব্রাউজারে ফুলস্ক্রিন সাপোর্ট সীমিত।');
      }
    },

    /* =========================================================
       ৮. স্ট্যাটাস, টোস্ট, কলআউট ও DOM হেল্পার
       ========================================================= */
    _syncSoundButtons: function () {
      const on = this.audio.isEnabled();
      const svgs = document.querySelectorAll('.icon-sound-svg');
      for (let i = 0; i < svgs.length; i++) {
        svgs[i].innerHTML = on ? ICON_SOUND_ON : ICON_SOUND_OFF;
      }
      const btns = [this.dom.btnTitleSound, this.dom.btnGameSound, this.dom.btnShopSound];
      for (let j = 0; j < btns.length; j++) {
        if (btns[j]) btns[j].classList.toggle('is-muted', !on);
      }
    },

    _showCallout: function (msg, durationMs) {
      const self = this;
      if (!this.dom.phaseCallout || !msg) return;
      this.dom.phaseCallout.textContent = msg;
      this.dom.phaseCallout.classList.remove('hidden');
      this.dom.phaseCallout.style.animation = 'none';
      void this.dom.phaseCallout.offsetWidth;
      this.dom.phaseCallout.style.animation = '';

      if (this.calloutTimer) clearTimeout(this.calloutTimer);
      this.calloutTimer = setTimeout(function () {
        if (self.dom.phaseCallout) self.dom.phaseCallout.classList.add('hidden');
      }, durationMs || 1200);
    },

    _showToast: function (msg, durationMs) {
      const self = this;
      if (!this.dom.toast || !msg) return;
      this.dom.toast.textContent = msg;
      this.dom.toast.classList.remove('hidden');
      if (this.toastTimer) clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(function () {
        if (self.dom.toast) self.dom.toast.classList.add('hidden');
      }, durationMs || 2200);
    },

    _popElement: function (el) {
      if (!el) return;
      el.classList.remove('pop');
      void el.offsetWidth;
      el.classList.add('pop');
    },

    _setLoadingProgress: function (pct) {
      if (this.dom.loadingProgressBar) {
        this.dom.loadingProgressBar.style.width = Math.max(8, Math.min(100, pct)) + '%';
      }
    },

    _setLoadingStatus: function (msg) {
      if (this.dom.loadingStatus) this.dom.loadingStatus.textContent = msg;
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
    },

    _cacheDom: function () {
      const ids = {
        rotateOverlay: 'rotate-overlay',
        btnEnterLandscape: 'btn-enter-landscape',
        btnDismissRotate: 'btn-dismiss-rotate',
        loadingScreen: 'loading-screen',
        loadingProgressBar: 'loading-progress-bar',
        loadingStatus: 'loading-status',
        screenTitle: 'screen-title',
        titleBgImg: 'title-bg-img',
        titleLogoImg: 'title-logo-img',
        titleCoins: 'title-coins',
        titlePots: 'title-pots',
        btnTitleSound: 'btn-title-sound',
        btnTitleFullscreen: 'btn-title-fullscreen',
        titleHeistBadge: 'title-heist-badge',
        dailyMissionText: 'daily-mission-text',
        dailyMissionFill: 'daily-mission-fill',
        btnTitleShop: 'btn-title-shop',
        btnTitleGuide: 'btn-title-guide',
        btnPlay: 'btn-play',
        screenGame: 'screen-game',
        gameCanvas: 'game-canvas',
        hudCoins: 'hud-coins',
        hudPots: 'hud-pots',
        hudComboBadge: 'hud-combo-badge',
        hudComboText: 'hud-combo-text',
        hudStealthGauge: 'hud-stealth-gauge',
        stealthMeterFill: 'stealth-meter-fill',
        stealthStatusPill: 'stealth-status-pill',
        hudChaseProgress: 'hud-chase-progress',
        chaseTrackFill: 'chase-track-fill',
        chaseChaserMarker: 'chase-chaser-marker',
        chaseHeroMarker: 'chase-hero-marker',
        btnGameSound: 'btn-game-sound',
        btnPause: 'btn-pause',
        phaseCallout: 'phase-callout',
        controlsStealth: 'controls-stealth',
        btnSneakLeft: 'btn-sneak-left',
        btnSneakRight: 'btn-sneak-right',
        stealthHintPill: 'stealth-hint-pill',
        btnGrab: 'btn-grab',
        btnHide: 'btn-hide',
        controlsChase: 'controls-chase',
        btnSlide: 'btn-slide',
        btnDash: 'btn-dash',
        dashCooldownRing: 'dash-cooldown-ring',
        btnJump: 'btn-jump',
        btnPrank: 'btn-prank',
        prankCountBadge: 'prank-count-badge',
        screenSafehouse: 'screen-safehouse',
        safehouseBgImg: 'safehouse-bg-img',
        safehouseHeistInfo: 'safehouse-heist-info',
        shopCoins: 'shop-coins',
        shopPots: 'shop-pots',
        btnShopSound: 'btn-shop-sound',
        btnShopHome: 'btn-shop-home',
        shopCardsList: 'shop-cards-list',
        btnNextHeist: 'btn-next-heist',
        modalPause: 'modal-pause',
        btnResume: 'btn-resume',
        btnRestartHeist: 'btn-restart-heist',
        btnPauseShop: 'btn-pause-shop',
        btnPauseHome: 'btn-pause-home',
        modalResult: 'modal-result',
        resultTitle: 'result-title',
        resultStars: 'result-stars',
        resultSubtitle: 'result-subtitle',
        resPots: 'res-pots',
        resCombo: 'res-combo',
        resCoins: 'res-coins',
        btnResultPrimary: 'btn-result-primary',
        btnResultRetry: 'btn-result-retry',
        btnShareCard: 'btn-share-card',
        modalGuide: 'modal-guide',
        btnCloseGuide: 'btn-close-guide',
        toast: 'toast'
      };

      this.dom = {};
      for (const k in ids) {
        if (Object.prototype.hasOwnProperty.call(ids, k)) {
          this.dom[k] = document.getElementById(ids[k]);
        }
      }
    }
  };

  global.BhaagApp = BhaagApp;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      BhaagApp.start();
    });
  } else {
    BhaagApp.start();
  }
})(window);
