/* =========================================================
   BHAAG! — The Great Sweet Escape অফলাইন সার্ভিস ওয়ার্কার (ধাপ ১১)
   ১০০% অফলাইন PWA ক্যাশিং • ইনস্ট্যান্ট লোড • অটো আপডেট ও ফন্ট ক্যাশ
   ========================================================= */

'use strict';

const CACHE_VERSION = 'bhaag-offline-v1.0.0';
const FONT_CACHE = 'bhaag-fonts-v1';

// প্রথমবার ওপেন হলেই এই সব কোর ফাইল ফোনের ক্যাশে স্থায়ীভাবে সেভ হয়ে যাবে
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './game-assets.js',
  './game-config.js',
  './audio-fx.js',
  './stealth.js',
  './chase.js',
  './app.js',
  './manifest.json'
];

/* =========================================================
   ১. ইনস্টল: কোর গেম ফাইলগুলো প্রি-ক্যাশ করা
   ========================================================= */
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(function (cache) {
      return Promise.all(
        CORE_ASSETS.map(function (url) {
          return cache.add(new Request(url, { cache: 'reload' })).catch(function () {
            // কোনো একটি ঐচ্ছিক পাথ না মিললেও ইনস্টল আটকাবে না
            return null;
          });
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

/* =========================================================
   ২. অ্যাক্টিভেট: পুরোনো ভার্সনের ক্যাশ মুছে নতুন ভার্সন চালু করা
   ========================================================= */
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key !== CACHE_VERSION && key !== FONT_CACHE) {
            return caches.delete(key);
          }
          return null;
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

/* =========================================================
   ৩. ফেচ: ১০০% অফলাইন-ফার্স্ট রেসপন্স স্ট্র্যাটেজি
   ========================================================= */
self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (!req || req.method !== 'GET') return;

  const url = new URL(req.url);

  // ১. Google Fonts (থাকলে ক্যাশ থেকে দেবে, অনলাইনে ব্যাকগ্রাউন্ডে সেভ করবে)
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(function (cache) {
        return cache.match(req).then(function (cached) {
          const networkFetch = fetch(req).then(function (res) {
            if (res && (res.ok || res.type === 'opaque')) {
              cache.put(req, res.clone());
            }
            return res;
          }).catch(function () {
            return cached;
          });
          return cached || networkFetch;
        });
      })
    );
    return;
  }

  // অন্য কোনো বাইরের ডোমেইন হলে সার্ভিস ওয়ার্কার হস্তক্ষেপ করবে না
  if (url.origin !== self.location.origin) return;

  // ২. পেজ নেভিগেশন (অফলাইনে অ্যাপ খুললে সাথে সাথে ক্যাশড index.html দেবে)
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then(function (cachedPage) {
        if (cachedPage) {
          // অনলাইনে থাকলে ব্যাকগ্রাউন্ডে হালনাগাদ করে রাখবে
          fetch(req).then(function (fresh) {
            if (fresh && fresh.ok) {
              caches.open(CACHE_VERSION).then(function (c) {
                c.put('./index.html', fresh.clone());
              });
            }
          }).catch(function () {});
          return cachedPage;
        }
        return fetch(req).then(function (fresh) {
          if (fresh && fresh.ok) {
            caches.open(CACHE_VERSION).then(function (c) {
              c.put('./index.html', fresh.clone());
            });
          }
          return fresh;
        }).catch(function () {
          return caches.match('./');
        });
      })
    );
    return;
  }

  // ৩. গেমের সব JS, CSS ও JSON ফাইল: Cache-First + ব্যাকগ্রাউন্ড আপডেট
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (cached) {
      if (cached) {
        return cached;
      }
      return fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return res;
      }).catch(function () {
        return caches.match('./index.html');
      });
    })
  );
});

/* =========================================================
   ৪. মেসেজ হ্যান্ডলার (প্রয়োজনে তাৎক্ষণিক আপডেটের জন্য)
   ========================================================= */
self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
