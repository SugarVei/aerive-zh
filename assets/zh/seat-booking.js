(() => {
  if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return;

  const bookingPath = window.aeriveSite.booking;
  // Keep the underlying page's lazy images and scripts relative to its original URL
  // while the address bar shows the embedded booking route.
  if (!document.querySelector('base[href]')) {
    const base = document.createElement('base');
    base.href = new URL('.', document.baseURI).href;
    document.head.prepend(base);
  }
  const stateKey = 'aeriveSeatBooking';
  let dialog;
  let frame;
  let opener;
  let returning = false;

  function returnToHome() {
    if (!dialog?.open || returning || !history.state?.[stateKey]) return;
    returning = true;
    history.back();
  }

  function showBooking(anchor) {
    if (dialog) return;
    opener = anchor || document.activeElement;
    dialog = document.createElement('dialog');
    dialog.id = 'sterna-booking';
    dialog.setAttribute('aria-label', '订座');
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      returnToHome();
    });
    frame = document.createElement('iframe');
    frame.title = 'Sterna 订座';
    frame.src = bookingPath + '?embed=1';
    frame.addEventListener('load', () => {
      // Let a seat selector or another native dialog inside the page handle Escape first.
      frame?.contentDocument?.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !event.defaultPrevented && !frame.contentDocument.querySelector('dialog[open]')) {
          event.preventDefault();
          returnToHome();
        }
      });
    });
    dialog.append(frame);
    document.body.append(dialog);
    dialog.showModal();
    frame.focus();
  }

  function hideBooking() {
    dialog.close();
    dialog.remove();
    dialog = null;
    frame = null;
    returning = false;
    const target = opener?.getClientRects().length ? opener : document.querySelector('[aria-controls="mobile-menu"]');
    target?.focus({ preventScroll: true });
    opener = null;
  }

  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    if (!link || link.origin !== location.origin || link.pathname !== bookingPath || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (dialog) return;
    history.pushState({ [stateKey]: true }, '', bookingPath);
    showBooking(link);
  });

  // The existing single-page router handles section links. Only consume our own history transitions.
  window.addEventListener('popstate', event => {
    if (event.state?.[stateKey]) {
      event.stopImmediatePropagation();
      showBooking();
    } else if (dialog) {
      event.stopImmediatePropagation();
      hideBooking();
    }
  }, true);

  window.addEventListener('message', event => {
    if (event.origin === location.origin && event.source === frame?.contentWindow && event.data?.type === 'sterna:close') {
      returnToHome();
    }
  });
})();
