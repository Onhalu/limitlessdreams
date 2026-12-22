(function () {
  'use strict';

  var NEXT_YEAR_ROLLOVER_MONTH = 12;

  function readYearOverride() {
    try {
      var raw = new URLSearchParams(window.location.search).get('year');
      if (!raw || !/^\d{4}$/.test(raw)) return null;
      var year = parseInt(raw, 10);
      if (year < 2025 || year > 2099) return null;
      return year;
    } catch (err) {
      return null;
    }
  }

  function getVoucherYear(now) {
    var override = readYearOverride();
    if (override) return override;
    var date = now instanceof Date ? now : new Date();
    var month = date.getMonth() + 1;
    if (month >= NEXT_YEAR_ROLLOVER_MONTH) return date.getFullYear() + 1;
    return date.getFullYear();
  }

  function applyVoucherYear() {
    var year = String(getVoucherYear());
    var calendarYear = String(new Date().getFullYear());
    document.querySelectorAll('[data-voucher-year]').forEach(function (el) {
      el.textContent = year;
    });
    document.querySelectorAll('[data-copyright-year]').forEach(function (el) {
      el.textContent = calendarYear;
    });
    if (document.getElementById('voucher-jsonld') || document.querySelector('[data-voucher-year]')) {
      document.title = 'Dárkový voucher na turistickou výzvu ' + year + ' | Vyšlápni.cz';
    }
    var copyright = document.querySelector('meta[name="copyright"]');
    if (copyright) {
      copyright.setAttribute('content', '© ' + calendarYear + ' Limitless Dreams s.r.o., IČ 22512195');
    }
    var jsonLd = document.getElementById('voucher-jsonld');
    if (jsonLd) {
      jsonLd.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: 'Dárkový voucher Vyšlápni.cz ' + year,
        description: 'Dárkový voucher na turistickou výzvu Vyšlápni.cz, platný 1 rok od zakoupení. Lze vytisknout na A4, nebo poslat digitálně.',
        brand: { '@type': 'Brand', name: 'Vyšlápni.cz' },
        image: 'https://vyslapni.limitlessdreams.cz/voucher/og.jpg',
        url: 'https://vyslapni.limitlessdreams.cz/voucher/'
      });
    }
    document.documentElement.setAttribute('data-voucher-year-ready', year);
  }

  window.NEXT_YEAR_ROLLOVER_MONTH = NEXT_YEAR_ROLLOVER_MONTH;
  window.getVoucherYear = getVoucherYear;
  window.applyVoucherYear = applyVoucherYear;
  applyVoucherYear();
})();
