// Inline stroke icons, 24x24 grid.
(function () {
  const svg = (d, extra) =>
    `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra || ''}>${d}</svg>`;

  window.I = {
    trips: svg('<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 13h18"/>'),
    itinerary: svg('<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01"/>'),
    map: svg('<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/>'),
    budget: svg('<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H18v4M4 6.5V17a3 3 0 0 0 3 3h11a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 1 4 6.5zM16 14h1.5"/>'),
    bookings: svg('<path d="M3 9V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a3 3 0 0 0 0 6v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a3 3 0 0 0 0-6zM9 12l2 2 4-4"/>'),
    checklist: svg('<path d="M3 6l2 2 3-3.5M3 12.5l2 2 3-3.5M12 7h9M12 13.5h9M12 20h9M4.5 20h.01"/>'),
    places: svg('<path d="M12 20.5s-7.5-4.6-9.2-9.6A5.2 5.2 0 0 1 12 7a5.2 5.2 0 0 1 9.2 3.9c-1.7 5-9.2 9.6-9.2 9.6z"/>'),
    notes: svg('<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M9 8h6M9 12h6M9 16h4"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
    grip: svg('<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>', ' stroke-width="2.6"'),
    pin: svg('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    chevron: svg('<path d="M9 6l6 6-6 6"/>'),
    down: svg('<path d="M6 9l6 6 6-6"/>'),
    edit: svg('<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/>'),
    x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', ' stroke-width="2.6"'),
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
    users: svg('<circle cx="9" cy="8.5" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0M16 5.6a3.2 3.2 0 0 1 0 5.8M18 14.6A6 6 0 0 1 21 20"/>'),
    route: svg('<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5"/>'),
    cloud: svg('<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1-.5 8.5H7z"/>'),
    cloudOff: svg('<path d="M7 18a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 1.2-2.2M10.5 4.7A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1 2.3 7.4M17.5 18H7M4 4l16 16"/>'),
    plane: svg('<path d="M21 4 3 11l6 2.5L11.5 20l3-5.5L21 4zM9 13.5 21 4"/>'),
    bed: svg('<path d="M3 18v-9M3 13h18v5M21 13a3 3 0 0 0-3-3h-6v3M7 11.5h.01"/>'),
    fork: svg('<path d="M7 3v7a2 2 0 0 0 2 2v9M5 3v5M9 3v5M16 3c-1.5 1.5-2 4-2 6s.5 3 2 3v9"/>'),
    bus: svg('<rect x="5" y="4" width="14" height="13" rx="3"/><path d="M5 11h14M8 17v2.5M16 17v2.5M8.5 14h.01M15.5 14h.01"/>'),
    landmark: svg('<path d="M4 10l8-5 8 5M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>'),
    bag: svg('<path d="M6 8h12l1 12H5L6 8zM9 8V7a3 3 0 0 1 6 0v1"/>'),
    ticket: svg('<path d="M3 9V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a3 3 0 0 0 0 6v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a3 3 0 0 0 0-6zM14 5v14"/>'),
    dot: svg('<circle cx="12" cy="12" r="3.5"/>'),
    filter: svg('<path d="M5 7h14M8 12h8M10.5 17h3"/>'),
    logoPlane: '<svg class="logo-plane" viewBox="0 0 40 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 20c7-9 12-2 18-9"/><path d="M38 3 24 7.5l5 2.5 1.5 5L38 3z" fill="currentColor"/></svg>'
  };
})();
