(function () {
  'use strict';

  if (typeof window.applyVoucherYear === 'function') {
    window.applyVoucherYear();
  }

  document.querySelectorAll('a[href="#objednavka"]').forEach(function (link) {
    link.addEventListener('click', function (event) {
      var target = document.getElementById('objednavka');
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (history.replaceState) history.replaceState(null, '', '#objednavka');
    });
  });

  var header = document.querySelector('.site-header');
  if (header) {
    var onScroll = function () {
      header.classList.toggle('is-scrolled', window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }
})();
