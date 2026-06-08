/* Pling — shared bottom nav. Renders into <div id="nav"></div>.
   Home sits in the center. Active tab inferred from the page URL. */
(function () {
    const ICONS = {
        friends:  '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16.5 5.2a3 3 0 0 1 0 5.6M19 19.5c0-2.5-1.3-4.3-3.2-5"/>',
        plans:    '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9h18"/><path d="M8 2.5v4M16 2.5v4"/>',
        home:     '<path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V9.5z"/>',
        groups:   '<rect x="3" y="3" width="8" height="8" rx="2.2"/><rect x="13" y="3" width="8" height="8" rx="2.2"/><rect x="3" y="13" width="8" height="8" rx="2.2"/><rect x="13" y="13" width="8" height="8" rx="2.2"/>',
    };
    /* 4 tabs. Schedule moved into Home settings; Plans is now a dedicated
       coordination tab. Order: Home · Groups · Plans · Friends. */
    const ITEMS = [
        { key: 'home',    href: 'app.html',     label: 'Home' },
        { key: 'groups',  href: 'groups.html',  label: 'Circles' },
        { key: 'plans',   href: 'plans.html',   label: 'Plans' },
        { key: 'friends', href: 'friends.html', label: 'Friends' },
    ];

    /* Prototype home now lives at app.html (index.html is the marketing landing). */
    const file = (location.pathname.split('/').pop() || 'app.html').toLowerCase();
    const cur = file === '' ? 'app.html' : file;

    const nav = document.getElementById('nav');
    if (!nav) return;
    nav.className = 'nav';
    nav.innerHTML = ITEMS.map(it => {
        const active = it.href === cur || (it.key === 'home' && cur === 'app.html');
        const sw = active ? '2.2' : '2';
        const svg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${ICONS[it.key]}</svg>`;
        const icon = it.badge
            ? `<span class="nav-ic">${svg}<span class="nav-badge">${it.badge}</span></span>`
            : svg;
        return `<a class="nav-item${active ? ' active' : ''}" href="${it.href}">${icon}<span>${it.label}</span><div class="nav-dot"></div></a>`;
    }).join('');
})();
