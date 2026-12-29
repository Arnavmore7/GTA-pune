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
    "revision": "5fa451fb8f866388ad6cef7be9b83770"
  }, {
    "url": "pwa-512x512.png",
    "revision": "f4b6d5f1ca974dfba051e8b4148046dc"
  }, {
    "url": "pwa-192x192.png",
    "revision": "f0b929ee05ebf8e323d580aa7337bc1a"
  }, {
    "url": "index.html",
    "revision": "b27f857bcbef37acec6a89f205ae3fb9"
  }, {
    "url": "icon.svg",
    "revision": "05f2322cddf220971e53aead5716375b"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "349949faae7b6a417cfe8a1d8e04a76f"
  }, {
    "url": "assets/web-DXjkVs3a.js",
    "revision": null
  }, {
    "url": "assets/web-CmdeiIHa.js",
    "revision": null
  }, {
    "url": "assets/web-6zq5jGDf.js",
    "revision": null
  }, {
    "url": "assets/index-Dl20rzrg.js",
    "revision": null
  }, {
    "url": "assets/index-BGRVnQBM.css",
    "revision": null
  }, {
    "url": "assets/aistudio/1798533122997_f25fa1c3.png",
    "revision": null
  }, {
    "url": "assets/aistudio/1798530345947_b4fed9c0.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "349949faae7b6a417cfe8a1d8e04a76f"
  }, {
    "url": "icon.svg",
    "revision": "05f2322cddf220971e53aead5716375b"
  }, {
    "url": "pwa-192x192.png",
    "revision": "f0b929ee05ebf8e323d580aa7337bc1a"
  }, {
    "url": "pwa-512x512.png",
    "revision": "f4b6d5f1ca974dfba051e8b4148046dc"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "5fa451fb8f866388ad6cef7be9b83770"
  }, {
    "url": "manifest.webmanifest",
    "revision": "0f33403c46000d45a6f816e060b0df2a"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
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
