/* =========================================================
   BHAAG! — The Great Sweet Escape কনফিগারেশন ও সেভ সিস্টেম (ধাপ ৫)
   হেইস্ট প্রগ্রেশন • ৩-হাঁড়ি লোভ-ঝুঁকি • প্র্যাঙ্ক শপ • ডেইলি মিশন • অফলাইন সেভ
   ========================================================= */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'bhaag_save_v1';

  /* =========================================================
     ১. ভার্চুয়াল ক্যানভাস ও ফিজিক্স কনস্ট্যান্ট (১৬:৯ HD স্কেল)
     ========================================================= */
  const WORLD = {
    W: 1280,
    H: 720,
    SHOP_GROUND_Y: 652,
    SHOP_MIN_X: 95,
    SHOP_MAX_X: 1185,
    SHOP_EXIT_X: 190,      // বাম দরজা (টং দোকানের পাশ দিয়ে পালানোর পথ)
    CHASE_BASE_ROOF_Y: 540
  };

  const PHYSICS = {
    // ফেজ ১: স্নিক ও চুরি
    stealthWalkSpeed: 295,
    stealthSneakSpeed: 215,
    suspicionRiseVision: 76,     // লাল দৃষ্টিসীমায় পড়লে প্রতি সেকেন্ডে কত দ্রুত সন্দেহ বাড়বে
    suspicionRiseClose: 95,      // দোকানদারের খুব কাছে শব্দ করলে
    suspicionCoolRate: 28,       // লুকানো বা নিরাপদ থাকলে ঠান্ডা হওয়ার গতি
    suspicionCoolHideBonus: 54,  // মাটির কলসের পেছনে লুকালে দ্রুত ঠান্ডা হবে
    grabRadius: 128,
    hideRadius: 118,

    // ফেজ ২: ছাদে পার্কোর ধাওয়া (প্রো-লেভেল Coyote Time + Jump Buffer)
    gravity: 2350,
    jumpVelocity: -845,
    doubleJumpVelocity: -740,
    coyoteTime: 0.13,            // ছাদের কিনারা ছাড়ার ০.১৩ সে. পরও লাফ দেওয়া যাবে
    jumpBufferTime: 0.14,        // মাটিতে নামার ০.১৪ সে. আগে জাম্প চাপলেও কাজ করবে
    slideDuration: 0.62,
    hitboxForgiveness: 0.76      // বাধার হিটবক্স ছবির চেয়ে সামান্য ছোট যাতে অন্যায় আউট না হয়
  };

  /* =========================================================
     ২. লোভ বনাম ঝুঁকি — দোকানের ভেতরের ৩টি মিষ্টির হাঁড়ি ও লুকানোর কলস
     ========================================================= */
  const LOOT_POTS = [
    {
      id: 'pot_normal',
      name: 'রসগোল্লার হাঁড়ি',
      shortName: 'রসগোল্লা',
      x: 505,
      y: 448,
      scale: 0.88,
      coins: 120,
      pots: 1,
      riskLevel: 1,
      chaseSpeedMult: 1.0,
      glowColor: 'rgba(255, 224, 94, 0.55)',
      callout: '১ হাঁড়ি রসগোল্লা গায়েব!'
    },
    {
      id: 'pot_special',
      name: 'স্পেশাল চমচম হাঁড়ি',
      shortName: 'চমচম (২x)',
      x: 845,
      y: 382,
      scale: 0.96,
      coins: 240,
      pots: 2,
      riskLevel: 2,
      chaseSpeedMult: 1.08,
      glowColor: 'rgba(255, 168, 52, 0.7)',
      callout: '২x স্পেশাল চমচম! সাবধান!'
    },
    {
      id: 'pot_royal',
      name: 'গোল্ডেন রসমালাই',
      shortName: 'রসমালাই (৩x)',
      x: 1142,
      y: 446,
      scale: 1.06,
      coins: 420,
      pots: 3,
      riskLevel: 3,
      chaseSpeedMult: 1.16,
      glowColor: 'rgba(255, 86, 48, 0.85)',
      callout: 'গোল্ডেন রসমালাই! টার্বো ধাওয়া!'
    }
  ];

  // মাটির কলসের আড়াল (HIDE স্পট)
  const HIDE_SPOTS = [
    { id: 'hide_1', x: 342, y: 652, scale: 0.96 },
    { id: 'hide_2', x: 696, y: 652, scale: 0.92 },
    { id: 'hide_3', x: 1018, y: 652, scale: 0.9 }
  ];

  /* =========================================================
     ৩. প্রগ্রেসিভ হেইস্ট কনফিগারেশন (বিকেল -> সন্ধ্যা -> রাতের ফ্ল্যাশলাইট)
     ========================================================= */
  const BASE_HEISTS = [
    {
      number: 1,
      title: 'হেইস্ট ১ • বিকেলের মিষ্টির দোকান',
      shortTitle: 'হেইস্ট ১ (বিকেল)',
      mood: 'afternoon',
      tintColor: 'rgba(255, 198, 112, 0.06)',
      flashlightMode: false,
      shopkeeper: {
        startX: 935,
        minX: 540,
        maxX: 1120,
        patrolSpeed: 108,
        visionLength: 325,
        lookPauseSec: 1.45,
        turnWarnSec: 0.72
      },
      chase: {
        distance: 2300,
        baseSpeed: 395,
        maxSpeed: 545,
        chaserPressure: 1.0,
        dogStartsAtRatio: 0.34,
        obstacleGapMin: 370,
        obstacleGapMax: 520,
        winBonusCoins: 160
      }
    },
    {
      number: 2,
      title: 'হেইস্ট ২ • সন্ধ্যার জমজমাট বাজার',
      shortTitle: 'হেইস্ট ২ (সন্ধ্যা)',
      mood: 'dusk',
      tintColor: 'rgba(128, 42, 92, 0.19)',
      flashlightMode: false,
      shopkeeper: {
        startX: 880,
        minX: 460,
        maxX: 1135,
        patrolSpeed: 136,
        visionLength: 365,
        lookPauseSec: 1.15,
        turnWarnSec: 0.62
      },
      chase: {
        distance: 2750,
        baseSpeed: 432,
        maxSpeed: 590,
        chaserPressure: 1.1,
        dogStartsAtRatio: 0.16,
        obstacleGapMin: 340,
        obstacleGapMax: 485,
        winBonusCoins: 260
      }
    },
    {
      number: 3,
      title: 'হেইস্ট ৩ • রাতের ফ্ল্যাশলাইট অভিযান',
      shortTitle: 'হেইস্ট ৩ (রাত)',
      mood: 'night',
      tintColor: 'rgba(12, 20, 48, 0.44)',
      flashlightMode: true,
      shopkeeper: {
        startX: 840,
        minX: 420,
        maxX: 1145,
        patrolSpeed: 158,
        visionLength: 405,
        lookPauseSec: 0.95,
        turnWarnSec: 0.56
      },
      chase: {
        distance: 3200,
        baseSpeed: 468,
        maxSpeed: 640,
        chaserPressure: 1.18,
        dogStartsAtRatio: 0.05,
        obstacleGapMin: 315,
        obstacleGapMax: 455,
        winBonusCoins: 400
      }
    }
  ];

  function getHeistConfig(heistNumber) {
    const n = Math.max(1, Math.floor(heistNumber || 1));
    if (n <= BASE_HEISTS.length) {
      return BASE_HEISTS[n - 1];
    }

    // হেইস্ট ৪+ : চক্রাকারে বিকেল/সন্ধ্যা/রাত বদলাবে আর উত্তেজনা ও বোনাস বাড়বে
    const template = BASE_HEISTS[(n - 1) % BASE_HEISTS.length];
    const extraTier = Math.floor((n - 1) / BASE_HEISTS.length);
    const moodTag =
      template.mood === 'night'
        ? 'রাতের ফ্ল্যাশলাইট'
        : template.mood === 'dusk'
          ? 'সন্ধ্যার ধাওয়া'
          : 'বিকেলের ঝড়';

    return {
      number: n,
      title: 'হেইস্ট ' + n + ' • ' + moodTag + ' (প্রো)',
      shortTitle: 'হেইস্ট ' + n + ' (প্রো)',
      mood: template.mood,
      tintColor: template.tintColor,
      flashlightMode: template.flashlightMode,
      shopkeeper: {
        startX: template.shopkeeper.startX,
        minX: Math.max(380, template.shopkeeper.minX - extraTier * 18),
        maxX: template.shopkeeper.maxX,
        patrolSpeed: Math.min(215, template.shopkeeper.patrolSpeed + extraTier * 16),
        visionLength: Math.min(450, template.shopkeeper.visionLength + extraTier * 18),
        lookPauseSec: Math.max(0.75, template.shopkeeper.lookPauseSec - extraTier * 0.08),
        turnWarnSec: Math.max(0.46, template.shopkeeper.turnWarnSec - extraTier * 0.04)
      },
      chase: {
        distance: Math.min(4400, template.chase.distance + extraTier * 360),
        baseSpeed: Math.min(545, template.chase.baseSpeed + extraTier * 22),
        maxSpeed: Math.min(720, template.chase.maxSpeed + extraTier * 24),
        chaserPressure: Math.min(1.45, template.chase.chaserPressure + extraTier * 0.07),
        dogStartsAtRatio: 0.04,
        obstacleGapMin: Math.max(275, template.chase.obstacleGapMin - extraTier * 14),
        obstacleGapMax: Math.max(395, template.chase.obstacleGapMax - extraTier * 16),
        winBonusCoins: template.chase.winBonusCoins + extraTier * 180
      }
    };
  }

  /* =========================================================
     ৪. PRANK SHOP আপগ্রেডসমূহ (কনসেপ্ট ছবির ৩টি কার্ড)
     ========================================================= */
  const UPGRADES = [
    {
      id: 'slipTrap',
      title: 'SLIP TRAP',
      bnName: 'কলার খোসা ট্র্যাপ',
      icon: '🍌',
      maxLevel: 5,
      costs: [180, 360, 620, 960, 1400],
      describe: function (lvl) {
        const charges = 3 + lvl;
        const stun = (1.35 + lvl * 0.28).toFixed(1);
        return charges + 'টি ট্র্যাপ • ' + stun + ' সে. আছাড়';
      }
    },
    {
      id: 'chiliSmoke',
      title: 'CHILI SMOKE',
      bnName: 'মরিচ ধোঁয়া বোমা',
      icon: '🌶️',
      maxLevel: 5,
      costs: [240, 480, 780, 1200, 1750],
      describe: function (lvl) {
        if (lvl <= 0) return 'কিনলে মরিচ ধোঁয়ায় কুকুর ও দোকানদার একসাথে ঘায়েল!';
        const bonus = 40 + lvl * 25;
        return 'ব্লাস্ট লেভেল ' + lvl + ' • +' + bonus + ' কম্বো কয়েন';
      }
    },
    {
      id: 'turboDash',
      title: 'TURBO DASH',
      bnName: 'টার্বো ড্যাশ জুতা',
      icon: '👟',
      maxLevel: 5,
      costs: [280, 540, 880, 1350, 1950],
      describe: function (lvl) {
        const cd = Math.max(1.8, 4.4 - lvl * 0.45).toFixed(1);
        return 'দ্রুত স্পিড বুস্ট • রিলোড ' + cd + ' সে.';
      }
    }
  ];

  function getUpgradeStats(upgradesObj) {
    const u = upgradesObj || {};
    const slip = Math.max(0, Math.min(5, u.slipTrap || 0));
    const chili = Math.max(0, Math.min(5, u.chiliSmoke || 0));
    const dash = Math.max(0, Math.min(5, u.turboDash || 0));

    return {
      slipLevel: slip,
      chiliLevel: chili,
      dashLevel: dash,
      prankCharges: 3 + slip,
      stunDuration: 1.35 + slip * 0.28,
      prankPushback: 155 + slip * 26 + chili * 18,
      chiliEnabled: chili > 0,
      chiliRadius: chili > 0 ? 155 + chili * 26 : 0,
      prankCoinBonus: 45 + slip * 15 + chili * 25,
      dashSpeedBoost: 245 + dash * 38,
      dashDuration: 0.48 + dash * 0.08,
      dashCooldown: Math.max(1.8, 4.4 - dash * 0.45)
    };
  }

  /* =========================================================
     ৫. ডেইলি মিশন টেমপ্লেট (অফলাইনে তারিখ অনুযায়ী অটো রিসেট)
     ========================================================= */
  const DAILY_MISSION_POOL = [
    { id: 'pots_3', type: 'pots', target: 3, reward: 220, labelBn: '৩ হাঁড়ি মিষ্টি গায়েব করো' },
    { id: 'pranks_4', type: 'pranks', target: 4, reward: 260, labelBn: '৪ বার প্র্যাঙ্ক হিট করো' },
    { id: 'wins_2', type: 'wins', target: 2, reward: 320, labelBn: '২টি হেইস্ট সফলভাবে জিতো' },
    { id: 'coins_600', type: 'coins', target: 600, reward: 280, labelBn: '৬০০ কয়েন জমাও' }
  ];

  function getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function pickDailyMissionForDate(dateKey) {
    let hash = 0;
    for (let i = 0; i < dateKey.length; i++) {
      hash = (hash * 31 + dateKey.charCodeAt(i)) % 997;
    }
    return DAILY_MISSION_POOL[hash % DAILY_MISSION_POOL.length];
  }

  /* =========================================================
     ৬. মজার বাংলা কমেডি ডায়ালগ ও ভাইরাল রেজাল্ট বার্তা
     ========================================================= */
  const COMEDY_LINES = {
    spotted: [
      'ধর ধর! রসগোল্লা নিয়ে পালালো!',
      'ওই ছোকরা, দাঁড়া! ঝাঁটা খা!',
      'মিষ্টি চোর! আজ তোর খবর আছে!'
    ],
    escapeStart: [
      'হাঁড়ি হাতে! এখন ছাদে ভাগো!',
      'মিশন অন! ঝাঁটা থেকে বাঁচো!'
    ],
    prankSlip: [
      'আহহ! কলার খোসায় আছাড়!',
      'ধপাস! দোকানদার কুপোকাত!',
      'দারুণ স্লিপ ট্র্যাপ!'
    ],
    prankChili: [
      'উফ! মরিচের ধোঁয়ায় হ্যাঁচো!',
      'POOF! চোখে ধোঁয়া ঢুকে গেছে!',
      'ডাবল প্র্যাঙ্ক! কুকুরও কুপোকাত!'
    ],
    winTitles: [
      'সুপার এস্কেপ!',
      'মিষ্টি চোর চ্যাম্পিয়ন!',
      'ঝাঁটাকে বুড়ো আঙুল!'
    ],
    winSubtitles: [
      'দোকানদারের ঝাঁটা এড়িয়ে নিরাপদে ছাদের আস্তানায় পৌঁছেছ!',
      'পাড়ার কুকুর আর ঝাঁটা—কেউ তোমাকে ধরতে পারল না!',
      'আসল বস! এখন শপে গিয়ে আরও ভয়ঙ্কর প্র্যাঙ্ক আপগ্রেড করো!'
    ],
    caughtTitles: [
      'ধরা পড়ে গেছ!',
      'ঝাঁটার বাড়ি খেয়েছ!',
      'আহা! আর একটু হলেই...'
    ],
    caughtSubtitles: [
      'দোকানদারের ঝাঁটা থেকে বাঁচতে আরও জোরে PRANK আর DASH ব্যবহার করো!',
      'ছাদের ফাঁকে পড়ে গেছ—ডাবল জাম্প দিলে সহজেই পার হয়ে যেত!',
      'কুকুরটা পেছনে লেগেই ছিল! কলার খোসা দিয়ে ওকে আছাড় খাওয়াও!'
    ],
    pick: function (arr) {
      if (!Array.isArray(arr) || !arr.length) return '';
      return arr[Math.floor(Math.random() * arr.length)];
    }
  };

  /* =========================================================
     ৭. অফলাইন সেভ স্টোর (localStorage + অটো মাইগ্রেশন)
     ========================================================= */
  function createDefaultSave() {
    const today = getTodayKey();
    return {
      coins: 120,
      totalPots: 0,
      currentHeist: 1,
      bestHeist: 1,
      bestCombo: 1,
      totalWins: 0,
      totalPranks: 0,
      soundEnabled: true,
      upgrades: {
        slipTrap: 0,
        chiliSmoke: 0,
        turboDash: 0
      },
      daily: {
        date: today,
        progress: 0,
        claimed: false
      }
    };
  }

  const Store = {
    state: null,

    load: function () {
      const def = createDefaultSave();
      let loaded = null;
      try {
        const raw = global.localStorage.getItem(STORAGE_KEY);
        if (raw) loaded = JSON.parse(raw);
      } catch (_) {}

      const merged = Object.assign({}, def, loaded || {});
      merged.upgrades = Object.assign({}, def.upgrades, (loaded && loaded.upgrades) || {});
      merged.daily = Object.assign({}, def.daily, (loaded && loaded.daily) || {});

      // নতুন দিন শুরু হলে ডেইলি মিশন রিসেট
      const today = getTodayKey();
      if (merged.daily.date !== today) {
        merged.daily = { date: today, progress: 0, claimed: false };
      }

      // সংখ্যার নিরাপত্তা নিশ্চিত করা
      merged.coins = Math.max(0, Math.floor(Number(merged.coins) || 0));
      merged.totalPots = Math.max(0, Math.floor(Number(merged.totalPots) || 0));
      merged.currentHeist = Math.max(1, Math.floor(Number(merged.currentHeist) || 1));
      merged.bestHeist = Math.max(merged.currentHeist, Math.floor(Number(merged.bestHeist) || 1));
      merged.bestCombo = Math.max(1, Math.floor(Number(merged.bestCombo) || 1));

      this.state = merged;
      this.save();
      return this.state;
    },

    getState: function () {
      if (!this.state) this.load();
      return this.state;
    },

    save: function () {
      if (!this.state) return;
      try {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch (_) {}
    },

    setSound: function (enabled) {
      const s = this.getState();
      s.soundEnabled = Boolean(enabled);
      this.save();
    },

    getUpgradeLevel: function (id) {
      const s = this.getState();
      return Math.max(0, Math.min(5, (s.upgrades && s.upgrades[id]) || 0));
    },

    getUpgradeCost: function (id) {
      const item = UPGRADES.find(function (u) { return u.id === id; });
      if (!item) return null;
      const lvl = this.getUpgradeLevel(id);
      if (lvl >= item.maxLevel) return null;
      return item.costs[lvl];
    },

    buyUpgrade: function (id) {
      const s = this.getState();
      const item = UPGRADES.find(function (u) { return u.id === id; });
      if (!item) return { ok: false, reason: 'invalid' };
      const lvl = this.getUpgradeLevel(id);
      if (lvl >= item.maxLevel) return { ok: false, reason: 'max' };
      const cost = item.costs[lvl];
      if (s.coins < cost) return { ok: false, reason: 'coins', needed: cost - s.coins };

      s.coins -= cost;
      s.upgrades[id] = lvl + 1;
      this.save();
      return { ok: true, newLevel: lvl + 1, item: item, coinsLeft: s.coins };
    },

    getDailyMissionInfo: function () {
      const s = this.getState();
      const today = getTodayKey();
      if (s.daily.date !== today) {
        s.daily = { date: today, progress: 0, claimed: false };
        this.save();
      }
      const mission = pickDailyMissionForDate(today);
      const progress = Math.min(mission.target, s.daily.progress || 0);
      const pct = Math.min(100, Math.round((progress / mission.target) * 100));
      return {
        mission: mission,
        progress: progress,
        target: mission.target,
        pct: pct,
        claimed: Boolean(s.daily.claimed)
      };
    },

    recordRunResult: function (summary) {
      const s = this.getState();
      const coinsEarned = Math.max(0, Math.floor(summary.coinsEarned || 0));
      const potsStolen = Math.max(0, Math.floor(summary.potsStolen || 0));
      const pranksHit = Math.max(0, Math.floor(summary.pranksHit || 0));
      const maxCombo = Math.max(1, Math.floor(summary.maxCombo || 1));
      const won = Boolean(summary.won);

      s.coins += coinsEarned;
      if (won) {
        s.totalPots += potsStolen;
        s.totalWins += 1;
        s.currentHeist += 1;
        if (s.currentHeist > s.bestHeist) s.bestHeist = s.currentHeist;
      }
      s.totalPranks += pranksHit;
      if (maxCombo > s.bestCombo) s.bestCombo = maxCombo;

      // ডেইলি মিশন প্রগ্রেস ও অটো রিওয়ার্ড
      let dailyBonus = 0;
      const dInfo = this.getDailyMissionInfo();
      if (!dInfo.claimed) {
        let delta = 0;
        if (dInfo.mission.type === 'pots' && won) delta = potsStolen;
        else if (dInfo.mission.type === 'pranks') delta = pranksHit;
        else if (dInfo.mission.type === 'wins' && won) delta = 1;
        else if (dInfo.mission.type === 'coins') delta = coinsEarned;

        s.daily.progress = Math.min(dInfo.target, (s.daily.progress || 0) + delta);
        if (s.daily.progress >= dInfo.target) {
          s.daily.claimed = true;
          dailyBonus = dInfo.mission.reward;
          s.coins += dailyBonus;
        }
      }

      this.save();
      return {
        dailyBonus: dailyBonus,
        state: s
      };
    }
  };

  /* =========================================================
     ৮. সাহায্যকারী ফরম্যাটিং ইউটিলিটি
     ========================================================= */
  function formatNumber(n) {
    const val = Math.max(0, Math.floor(Number(n) || 0));
    try {
      return val.toLocaleString('en-US');
    } catch (_) {
      return String(val);
    }
  }

  function toBnDigits(input) {
    const map = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
    return String(input).replace(/\d/g, function (d) {
      return map[Number(d)];
    });
  }

  global.BhaagConfig = {
    VERSION: '1.0.0',
    WORLD: WORLD,
    PHYSICS: PHYSICS,
    LOOT_POTS: LOOT_POTS,
    HIDE_SPOTS: HIDE_SPOTS,
    UPGRADES: UPGRADES,
    COMEDY_LINES: COMEDY_LINES,
    Store: Store,
    getHeistConfig: getHeistConfig,
    getUpgradeStats: getUpgradeStats,
    formatNumber: formatNumber,
    toBnDigits: toBnDigits
  };
})(window);
