/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "febf7066b3a846fc2dff7d406a51b372"
  }, {
    "url": "pwa-512x512.png",
    "revision": "328849778e68576d4725d317210cbe09"
  }, {
    "url": "pwa-192x192.png",
    "revision": "dd83a2f84c896f0e57bd8f5bb0701053"
  }, {
    "url": "maskable-icon.svg",
    "revision": "f535ac6940dd94dae3a40a8349d9c660"
  }, {
    "url": "index.html",
    "revision": "967c1256080c6716827fb32e9923fa0c"
  }, {
    "url": "icon.svg",
    "revision": "fbf76815d29022bd5d71b572b0ddadd4"
  }, {
    "url": "icon-1024.png",
    "revision": "cd2f7c0a2710145877f02258d6dd1384"
  }, {
    "url": "favicon.ico",
    "revision": "9bc18d9d2a169385a1511a6687896aab"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "de6e770a5667236321f3da849484f703"
  }, {
    "url": "assets/index-d-AuRcHm.css",
    "revision": null
  }, {
    "url": "assets/index-DxsDti6Z.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "de6e770a5667236321f3da849484f703"
  }, {
    "url": "favicon.ico",
    "revision": "9bc18d9d2a169385a1511a6687896aab"
  }, {
    "url": "icon.svg",
    "revision": "fbf76815d29022bd5d71b572b0ddadd4"
  }, {
    "url": "maskable-icon.svg",
    "revision": "f535ac6940dd94dae3a40a8349d9c660"
  }, {
    "url": "pwa-192x192.png",
    "revision": "dd83a2f84c896f0e57bd8f5bb0701053"
  }, {
    "url": "pwa-512x512.png",
    "revision": "328849778e68576d4725d317210cbe09"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "febf7066b3a846fc2dff7d406a51b372"
  }, {
    "url": "manifest.webmanifest",
    "revision": "a7cbefa69ad85abd2826486abb9260ef"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
