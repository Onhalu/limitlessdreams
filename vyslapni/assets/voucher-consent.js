/* Vyšlápni.cz voucher funnel cookie consent.
   Library: vanilla-cookieconsent 3.1.0 (pinned), self-hosted in /assets/.
   Consent Mode v2 Basic: GA4 G-209VK81L1T loads only after analytics opt-in.
   Meta Pixel 2488131608233788 loads only after marketing opt-in. */
(function () {
  'use strict';

  var CC_VERSION = '3.1.0';
  var GA_MEASUREMENT_ID = 'G-209VK81L1T';
  var META_PIXEL_ID = '2488131608233788';
  var gaConfigured = false;
  var metaPixelLoaded = false;
  var purchaseTracked = false;

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
    functionality_storage: 'denied',
    personalization_storage: 'denied',
    security_storage: 'granted',
    wait_for_update: 500
  });
  window.gtag('set', 'ads_data_redaction', true);
  window.gtag('set', 'url_passthrough', true);

  function findGoogleAnalyticsScript() {
    var marked = document.querySelector('script[data-vy-gtag="' + GA_MEASUREMENT_ID + '"]');
    if (marked) return marked;
    var scripts = document.getElementsByTagName('script');
    var needle = 'googletagmanager.com/gtag/js?id=' + GA_MEASUREMENT_ID;
    for (var i = 0; i < scripts.length; i++) {
      var src = scripts[i].getAttribute('src') || '';
      if (src.indexOf(needle) !== -1) return scripts[i];
    }
    return null;
  }

  function loadGoogleAnalytics() {
    if (!findGoogleAnalyticsScript()) {
      var script = document.createElement('script');
      script.async = true;
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_MEASUREMENT_ID;
      script.setAttribute('data-vy-gtag', GA_MEASUREMENT_ID);
      (document.head || document.documentElement).appendChild(script);
    }
    if (!gaConfigured) {
      window.gtag('js', new Date());
      window.gtag('config', GA_MEASUREMENT_ID, {
        anonymize_ip: true,
        send_page_view: true
      });
      gaConfigured = true;
    }
  }

  function shouldTrackPurchase() {
    if (window.__VOUCHER_TRACK_PURCHASE__ === true) return true;
    return !!(document.body && document.body.dataset.trackPurchase === 'true');
  }

  function findMetaPixelScript() {
    var marked = document.querySelector('script[data-vy-fbevents="' + META_PIXEL_ID + '"]');
    if (marked) return marked;
    var scripts = document.getElementsByTagName('script');
    for (var i = 0; i < scripts.length; i++) {
      var src = scripts[i].getAttribute('src') || '';
      if (src.indexOf('connect.facebook.net/en_US/fbevents.js') !== -1) return scripts[i];
    }
    return null;
  }

  function ensureMetaPixelStub() {
    if (window.fbq) return;
    var n = window.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    };
    if (!window._fbq) window._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];
  }

  function loadMetaPixel() {
    ensureMetaPixelStub();
    if (!findMetaPixelScript()) {
      var script = document.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      script.setAttribute('data-vy-fbevents', META_PIXEL_ID);
      (document.head || document.documentElement).appendChild(script);
    }
    if (!metaPixelLoaded) {
      window.fbq('init', META_PIXEL_ID);
      window.fbq('track', 'PageView');
      metaPixelLoaded = true;
    }
    if (shouldTrackPurchase() && !purchaseTracked) {
      window.fbq('track', 'Purchase', { value: 150, currency: 'CZK' });
      purchaseTracked = true;
    }
  }

  function syncConsentMode() {
    var analytics = !!(window.CookieConsent && CookieConsent.acceptedCategory('analytics'));
    var marketing = !!(window.CookieConsent && CookieConsent.acceptedCategory('marketing'));
    window.gtag('consent', 'update', {
      ad_storage: marketing ? 'granted' : 'denied',
      ad_user_data: marketing ? 'granted' : 'denied',
      ad_personalization: marketing ? 'granted' : 'denied',
      analytics_storage: analytics ? 'granted' : 'denied',
      functionality_storage: 'denied',
      personalization_storage: 'denied',
      security_storage: 'granted'
    });
    if (analytics) loadGoogleAnalytics();
    if (marketing) loadMetaPixel();
  }

  function cookieTable(rows) {
    return {
      caption: 'Cookies v této kategorii',
      headers: { name: 'Název', domain: 'Doména', description: 'Účel', expiration: 'Platnost' },
      body: rows
    };
  }

  var necessaryRows = [
    {
      name: 'cc_cookie',
      domain: 'vyslapni.limitlessdreams.cz',
      description: 'Ukládá volbu souhlasu (vanilla-cookieconsent ' + CC_VERSION + ').',
      expiration: '182 dní'
    },
    {
      name: '_nss',
      domain: 'limitlessdreams.cz',
      description: 'Technická cookie hostingu WEDOS. Potřebná pro provoz webu, neslouží k reklamě.',
      expiration: 'dle hostingu WEDOS'
    },
    {
      name: 'FAPI',
      domain: 'form.fapi.cz',
      description: 'Technické cookies objednávkového formuláře. Objednávka funguje i bez souhlasu s analytikou.',
      expiration: 'dle FAPI'
    }
  ];

  var analyticsRows = [
    {
      name: '_ga',
      domain: 'vyslapni.limitlessdreams.cz',
      description: 'Rozliší prohlížeč pro Google Analytics 4 (Google Ireland Limited / Google LLC). Uloží se jen po souhlasu s analytikou.',
      expiration: '2 roky'
    },
    {
      name: '_ga_*',
      domain: 'vyslapni.limitlessdreams.cz',
      description: 'Uchová stav návštěvy pro Google Analytics 4. Uloží se jen po souhlasu s analytikou.',
      expiration: '2 roky'
    }
  ];

  var marketingRows = [
    {
      name: '_fbp',
      domain: 'vyslapni.limitlessdreams.cz',
      description: 'Meta Pixel (Meta Platforms Ireland Limited). Rozliší prohlížeč pro měření reklamních kampaní a retargeting. Uloží se jen po souhlasu s marketingovými cookies.',
      expiration: '3 měsíce'
    }
  ];

  if (!window.CookieConsent || typeof CookieConsent.run !== 'function') return;

  CookieConsent.run({
    revision: 2,
    mode: 'opt-in',
    hideFromBots: false,
    disablePageInteraction: false,
    autoClearCookies: true,
    manageScriptTags: true,
    cookie: {
      name: 'cc_cookie',
      expiresAfterDays: 182,
      sameSite: 'Lax',
      path: '/'
    },
    guiOptions: {
      consentModal: {
        layout: 'box',
        position: 'bottom right',
        equalWeightButtons: true,
        flipButtons: false
      },
      preferencesModal: {
        layout: 'box',
        equalWeightButtons: true,
        flipButtons: false
      }
    },
    categories: {
      necessary: {
        enabled: true,
        readOnly: true
      },
      analytics: {
        autoClear: {
          cookies: [
            { name: /^_ga/ },
            { name: '_gid' },
            { name: '_gat' }
          ]
        },
        services: {
          ga: { label: 'Google Analytics 4' }
        }
      },
      marketing: {
        enabled: false,
        readOnly: false,
        autoClear: {
          cookies: [
            { name: '_fbp' },
            { name: '_fbc' }
          ]
        },
        services: {
          meta: { label: 'Meta Pixel' }
        }
      }
    },
    onFirstConsent: syncConsentMode,
    onConsent: syncConsentMode,
    onChange: syncConsentMode,
    language: {
      default: 'cs',
      translations: {
        cs: {
          consentModal: {
            title: 'Souhlas s cookies',
            description: 'Aby web a objednávka fungovaly, používáme nezbytné cookies (formulář FAPI a technickou cookie hostingu). Google Analytics 4 se načte jen po souhlasu s analytikou. Meta Pixel se načte jen po souhlasu s marketingovými cookies. <a class="cc__link" href="https://vyslapni.cz/cookies/">Více o cookies</a>',
            acceptAllBtn: 'Přijmout vše',
            acceptNecessaryBtn: 'Odmítnout vše',
            showPreferencesBtn: 'Nastavení'
          },
          preferencesModal: {
            title: 'Nastavení cookies',
            acceptAllBtn: 'Přijmout vše',
            acceptNecessaryBtn: 'Odmítnout vše',
            savePreferencesBtn: 'Uložit nastavení',
            closeIconLabel: 'Zavřít',
            serviceCounterLabel: 'služba|služby',
            sections: [
              {
                title: 'Jak cookies používáme',
                description: 'Nezbytné cookies jsou vždy zapnuté. Analytiku a marketing zapneš jen ty. Volbu změníš kdykoli odkazem Nastavení cookies v patičce nebo na stránce <a class="cc__link" href="https://vyslapni.cz/cookies/">Cookies</a>.'
              },
              {
                title: 'Nezbytné',
                description: 'Potřebné pro zobrazení webu a odeslání objednávky. Nelze je vypnout. Objednávkový formulář FAPI se načítá vždy, i když odmítneš analytiku nebo marketing.',
                linkedCategory: 'necessary',
                cookieTable: cookieTable(necessaryRows)
              },
              {
                title: 'Analytika',
                description: 'Google Analytics 4 (Google Ireland Limited / Google LLC), měřicí ID G-209VK81L1T. Ve výchozím stavu vypnutá. Měřicí kód se načte až po souhlasu a do té doby zůstává analytics_storage odmítnutý (Consent Mode v2). Po souhlasu se mohou uložit cookies _ga a _ga_*.',
                linkedCategory: 'analytics',
                cookieTable: cookieTable(analyticsRows)
              },
              {
                title: 'Marketing',
                description: 'Meta Pixel (Meta Platforms Ireland Limited), ID 2488131608233788. Ve výchozím stavu vypnutý. Slouží k měření reklamních kampaní a retargetingu. Kód z connect.facebook.net se načte až po souhlasu. Po souhlasu se může uložit cookie _fbp.',
                linkedCategory: 'marketing',
                cookieTable: cookieTable(marketingRows)
              }
            ]
          }
        }
      }
    }
  }).then(function () {
    syncConsentMode();
  });
})();
