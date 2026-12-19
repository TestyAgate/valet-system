import { useState, useEffect } from 'react';

export function useFocusedTicket() {
  const [focusedTicketId, setFocusedTicketId] = useState(null);

  useEffect(() => {
    let clearTimer = null;
    let pollTimer = null;

    const focusTicket = (ticketId) => {
      if (!ticketId) return;
      clearTimeout(clearTimer);
      clearInterval(pollTimer);
      setFocusedTicketId(ticketId);

      let attempts = 0;
      const tryScroll = () => {
        attempts += 1;
        const el = document.querySelector(`[data-ticket-id="${ticketId}"]`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          clearInterval(pollTimer);
          clearTimeout(clearTimer);
          clearTimer = setTimeout(() => setFocusedTicketId(null), 4500);
          return true;
        }
        if (attempts >= 40) {
          clearInterval(pollTimer);
          clearTimer = setTimeout(() => setFocusedTicketId(null), 2000);
        }
        return false;
      };

      if (!tryScroll()) {
        pollTimer = setInterval(tryScroll, 200);
      }
    };

    const pending = window.__tapbringFocusTicket;
    if (pending?.ticketId && Date.now() - pending.ts < 30000) {
      window.__tapbringFocusTicket = null;
      focusTicket(pending.ticketId);
    }

    const onFocusEvent = (e) => {
      window.__tapbringFocusTicket = null;
      focusTicket(e.detail?.ticketId);
    };

    window.addEventListener('tapbring-focus-ticket', onFocusEvent);
    return () => {
      window.removeEventListener('tapbring-focus-ticket', onFocusEvent);
      clearTimeout(clearTimer);
      clearInterval(pollTimer);
    };
  }, []);

  return focusedTicketId;
}