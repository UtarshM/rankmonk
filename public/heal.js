/**
 * Rank Monk Autonomous SEO Self-Healing Edge Script
 * Embed on your website with the tag from your Rank Monk dashboard:
 * <script src="https://rankmonk.in/heal.js" data-site="yourdomain.com" data-key="YOUR_SITE_KEY" async></script>
 *
 * Dynamically resolves 301 redirects, missing meta descriptions, duplicate title tags,
 * missing image alt attributes, and JSON-LD structured schemas.
 */
(function() {
  'use strict';

  var currentScript = document.currentScript || (function() {
    var scripts = document.getElementsByTagName('script');
    for (var i = 0; i < scripts.length; i++) {
      if (scripts[i].src && scripts[i].src.indexOf('heal.js') !== -1) return scripts[i];
    }
    return null;
  })();

  var domain = (currentScript && currentScript.getAttribute('data-site')) ||
               window.location.hostname.replace(/^www\./, '');

  var siteKey = (currentScript && currentScript.getAttribute('data-key')) || '';

  // Only same-site paths like "/new-page" are ever followed
  function safePath(dest) {
    if (typeof dest !== 'string' || dest.charAt(0) !== '/' || dest.charAt(1) === '/' || dest.indexOf('\\') !== -1) return '';
    try {
      var u = new URL(dest, window.location.origin);
      return u.origin === window.location.origin ? u.pathname + u.search + u.hash : '';
    } catch (e) { return ''; }
  }

  var endpoint = (currentScript && currentScript.getAttribute('data-api')) ||
                 ((currentScript && currentScript.src) ? new URL(currentScript.src).origin : '') ||
                 window.location.origin;

  function log(msg) {
    if (window.__RANKMONK_DEBUG__) {
      console.log('[Rank Monk Self-Healing SEO] ' + msg);
    }
  }

  function applyHealing(rules) {
    if (!rules) return;
    var pathname = window.location.pathname.replace(/\/$/, '') || '/';

    // 0. Instant 301 Redirect Handling
    if (rules.redirects && rules.redirects[pathname]) {
      var dest = safePath(rules.redirects[pathname].destination);
      if (dest && dest !== pathname) {
        log('Executing 301 redirect: ' + pathname + ' -> ' + dest);
        window.location.replace(dest);
        return;
      }
    }
    if (rules.pages && rules.pages[pathname] && rules.pages[pathname].redirect) {
      var rDest = safePath(rules.pages[pathname].redirect);
      if (rDest && rDest !== pathname) {
        log('Executing page redirect: ' + pathname + ' -> ' + rDest);
        window.location.replace(rDest);
        return;
      }
    }

    if (!rules.pages) return;
    var pageRule = rules.pages[pathname];

    var healedCount = 0;

    // 1. Meta Description Healing
    if (pageRule && pageRule.metaDesc) {
      var metaDesc = document.querySelector('meta[name="description"]');
      if (!metaDesc) {
        metaDesc = document.createElement('meta');
        metaDesc.name = 'description';
        metaDesc.content = pageRule.metaDesc;
        document.head.appendChild(metaDesc);
        healedCount++;
        log('Injected missing meta description: "' + pageRule.metaDesc.slice(0, 50) + '..."');
      } else if (!metaDesc.content || metaDesc.content.trim() === '') {
        metaDesc.content = pageRule.metaDesc;
        healedCount++;
        log('Updated empty meta description');
      }
    }

    // 2. Title Tag Healing
    if (pageRule && pageRule.title) {
      if (!document.title || document.title.trim().length > 65 || pageRule.forceTitle) {
        var oldTitle = document.title;
        document.title = pageRule.title;
        healedCount++;
        log('Healed title tag: from "' + oldTitle + '" to "' + pageRule.title + '"');
      }
    }

    // 3. Image Alt Tag Healing
    var images = document.querySelectorAll('img');
    for (var i = 0; i < images.length; i++) {
      var img = images[i];
      if (!img.getAttribute('alt') || img.getAttribute('alt').trim() === '') {
        var generatedAlt = (pageRule && pageRule.defaultAlt) ||
                           (img.src ? img.src.split('/').pop().replace(/[-_]/g, ' ').replace(/\.[^.]+$/, '') : '') ||
                           (rules.brandName ? rules.brandName + ' visual showcase' : 'Brand visual');
        img.setAttribute('alt', generatedAlt);
        healedCount++;
        log('Injected missing image alt attribute: "' + generatedAlt + '"');
      }
    }

    // 4. Schema.org JSON-LD Structured Data Injection
    if (pageRule && pageRule.schema && !document.querySelector('script[data-rankmonk-schema="true"]')) {
      var script = document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-rankmonk-schema', 'true');
      script.text = JSON.stringify(pageRule.schema);
      document.head.appendChild(script);
      healedCount++;
      log('Injected Schema.org JSON-LD structured data');
    }

    // 5. Semantic H1 Heading Tag Injection
    if (pageRule && pageRule.h1) {
      var existingH1 = document.querySelector('h1');
      if (!existingH1) {
        var h1Tag = document.createElement('h1');
        h1Tag.setAttribute('data-rankmonk-healed', 'h1');
        h1Tag.textContent = pageRule.h1;
        var parentTarget = document.querySelector('main') || document.querySelector('#__next') || document.querySelector('#root') || document.body;
        if (parentTarget) {
          parentTarget.insertBefore(h1Tag, parentTarget.firstChild);
          healedCount++;
          log('Injected missing <h1>: "' + pageRule.h1 + '"');
        }
      }
    }

    // 6. Canonical Tag Healing
    var canonicalOk = false;
    try { canonicalOk = !!(pageRule && pageRule.canonical) && new URL(pageRule.canonical).hostname.replace(/^www\./, '') === window.location.hostname.replace(/^www\./, ''); } catch (e) {}
    if (canonicalOk) {
      var canonicalTag = document.querySelector('link[rel="canonical"]');
      if (!canonicalTag) {
        canonicalTag = document.createElement('link');
        canonicalTag.rel = 'canonical';
        canonicalTag.href = pageRule.canonical;
        document.head.appendChild(canonicalTag);
        healedCount++;
        log('Injected canonical tag: ' + pageRule.canonical);
      } else if (canonicalTag.href !== pageRule.canonical) {
        canonicalTag.href = pageRule.canonical;
        healedCount++;
        log('Updated canonical tag: ' + pageRule.canonical);
      }
    }

    // 7. Robots Directive Healing
    if (pageRule && pageRule.robotsTag) {
      var robotsTag = document.querySelector('meta[name="robots"]');
      if (!robotsTag) {
        robotsTag = document.createElement('meta');
        robotsTag.name = 'robots';
        robotsTag.content = pageRule.robotsTag;
        document.head.appendChild(robotsTag);
        healedCount++;
      } else if (robotsTag.content && robotsTag.content.indexOf('noindex') !== -1) {
        robotsTag.content = pageRule.robotsTag;
        healedCount++;
        log('Removed noindex from robots tag');
      }
    }

    if (healedCount > 0) {
      console.log('⚡ [Rank Monk] Successfully healed ' + healedCount + ' SEO issues on ' + pathname + ' in ' + Math.round(performance.now()) + 'ms ✓');
    }
  }

  // SPA navigation support (Next.js App Router, React, Vue, Angular)
  var cachedRules = null;
  function onRouteTransition() {
    if (cachedRules) {
      setTimeout(function() {
        applyHealing(cachedRules);
      }, 80);
    }
  }

  try {
    var _pushState = history.pushState;
    if (_pushState) {
      history.pushState = function() {
        _pushState.apply(this, arguments);
        onRouteTransition();
      };
    }
    var _replaceState = history.replaceState;
    if (_replaceState) {
      history.replaceState = function() {
        _replaceState.apply(this, arguments);
        onRouteTransition();
      };
    }
    window.addEventListener('popstate', onRouteTransition);
  } catch (spaErr) {}

  // Fetch active edge rules for domain
  try {
    var rulesUrl = endpoint + '/api/seo/heal-rules?domain=' + encodeURIComponent(domain) + '&key=' + encodeURIComponent(siteKey);
    fetch(rulesUrl)
      .then(function(res) { return res.json(); })
      .then(function(data) {
        if (data && data.success && data.rules) {
          cachedRules = data.rules;
          if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', function() {
              applyHealing(cachedRules);
            });
          } else {
            applyHealing(cachedRules);
          }
        }
      })
      .catch(function(err) {
        log('Rule fetch notice: ' + err.message);
      });
  } catch (e) {}
})();
