// Icônes SVG inline (trait 2px, style épuré)
window.ICONS = (() => {
  const s = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
  return {
    menu: s('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    share: s('<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>'),
    target: s('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
    back: s('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
    plus: s('<path d="M12 5v14M5 12h14"/>'),
    pause: s('<path d="M9 5v14M15 5v14"/>'),
    play: s('<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>'),
    check: s('<path d="M5 12.5l4.5 4.5L19 7"/>'),
    checkBig: s('<path d="M5 12.5l4.5 4.5L19 7"/>', 'stroke-width="2.6"'),
    clock: s('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>',
    send: s('<path d="M4 12l16-8-6 16-3-7z"/>'),
    box: s('<path d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5l9 4.5 9-4.5M12 12v9"/>'),
    weight: s('<path d="M6 8h12l2 12H4z"/><circle cx="12" cy="5" r="2"/>'),
    route: s('<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>'),
    flag: s('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
    wallet: s('<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/>'),
    edit: s('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
    swap: s('<path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/>'),
    list: s('<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/>'),
    moon: s('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
    trash: s('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    refresh: s('<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8"/><path d="M4 3v5h5"/><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M20 21v-5h-5"/>'),
    flask: s('<path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3"/><path d="M7.5 15h9"/>'),
    pin: s('<path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>'),
    mark: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="currentColor"/><path d="M7 15.5l5-7 5 7" fill="none" stroke="var(--mark-ink,#000)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    // Camion vu du dessus (pointe vers le haut)
    truck: `<svg viewBox="0 0 40 64" class="truck-svg">
      <rect x="9" y="22" width="22" height="40" rx="3" fill="#e9e9e9" stroke="#1a1a1a" stroke-width="1.5"/>
      <path d="M12 28h16M12 34h16M12 40h16M12 46h16M12 52h16" stroke="#bdbdbd" stroke-width="1"/>
      <rect x="18.5" y="17" width="3" height="6" fill="#1a1a1a"/>
      <rect x="8" y="2" width="24" height="17" rx="5" fill="#111" stroke="#fff" stroke-width="1.5"/>
      <rect x="11" y="4" width="18" height="5" rx="2" fill="#5ad19a"/>
    </svg>`
  };
})();
