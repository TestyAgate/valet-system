import { useState, useEffect } from 'react';

export function useFocusedTicket() {
  const [focusedTicketId, setFocusedTicketId] = useState(null);

  useEffect(() => {
    let clearTimer = null;

    const focusTicket = (ticketId) => {
      if (!ticketId) return;
      setFocusedTicketId(ticketId);

      // Wait a frame for the dashboard/list to render, then scroll the card into view
      setTimeout(() => {
        const el = document.querySelector(`[data-ticket-id="${ticketId}"]`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 150);

      clearTimeout(clearTimer);
      clearTimer = setTimeout(() => setFocusedTicketId(null), 4500);
    };

    const pending = window.__tapbringFocusTicket;
    if (pending?.ticketId && Date.now() - pending.ts < 15000) {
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
    };
  }, []);

  return focusedTicketId;
}