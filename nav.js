/* Real mobile device → fill the screen, no phone frame, no page scroll.
   Adds `pling-mobile` to <html> ONLY when this page is the top window (not a
   marketing-site embed) on a narrow viewport. styles.css keys the fullscreen
   layout off that class. Embeds (?demo=1 / iframed) are left framed. */
(function mobileFullscreen() {
    try {
        var params = new URLSearchParams(location.search);
        var embedded = (window.self !== window.top) || params.get('demo') === '1';
        if (embedded) return;
        var mq = window.matchMedia && window.matchMedia('(max-width: 768px)');
        if (!mq) return;
        function apply() {
            document.documentElement.classList.toggle('pling-mobile', mq.matches);
        }
        apply();
        if (mq.addEventListener) mq.addEventListener('change', apply);
        else if (mq.addListener) mq.addListener(apply); // older Safari
    } catch (e) { /* no-op */ }
})();

/* Back-to-site button — persists across ALL prototype tabs once you arrive
   from the marketing landing (?from=landing). Uses sessionStorage so switching
   tabs (Circles/Plans/Friends) keeps it. Never shown inside the demo/hero
   iframes (embedded or ?demo=1). */
(function backToSite() {
    try {
        var params = new URLSearchParams(location.search);
        if (params.get('from') === 'landing') {
            sessionStorage.setItem('pling_from_landing', '1');
        }
        var embedded = (window.self !== window.top) || params.get('demo') === '1';
        if (embedded) return;
        if (sessionStorage.getItem('pling_from_landing') !== '1') return;
        if (document.getElementById('lpBackToSite')) return;

        var s = document.createElement('style');
        s.textContent =
            '#lpBackToSite{position:fixed;top:22px;left:22px;z-index:9999;' +
            'display:inline-flex;align-items:center;gap:8px;padding:11px 18px 11px 15px;' +
            'background:rgba(255,255,255,0.82);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);' +
            'border:1px solid rgba(224, 90, 132,0.15);border-radius:999px;color:#e1457e;font-weight:700;font-size:14px;' +
            "font-family:'SF Pro Display',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;text-decoration:none;" +
            'box-shadow:0 8px 24px rgba(224, 90, 132,0.18);transition:transform 0.18s ease,box-shadow 0.2s ease;}' +
            '#lpBackToSite:hover{transform:translateY(-1px);box-shadow:0 12px 28px rgba(224, 90, 132,0.24);}' +
            '#lpBackToSite:active{transform:translateY(0) scale(0.97);}' +
            /* mobile: just the arrow, circular, no label — cleaner on a phone */
            '@media (max-width:768px){#lpBackToSite{gap:0;padding:0;width:44px;height:44px;justify-content:center;}' +
            '#lpBackToSite .lp-bts-label{display:none;}}';
        document.head.appendChild(s);

        var a = document.createElement('a');
        a.id = 'lpBackToSite';
        a.href = 'index.html';
        a.setAttribute('aria-label', 'Back to site');
        a.innerHTML =
            '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
            'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M19 12H5M12 19l-7-7 7-7"/></svg><span class="lp-bts-label"> Back to site</span>';
        a.addEventListener('click', function () {
            try { sessionStorage.removeItem('pling_from_landing'); } catch (e) {}
        });

        // flag so the page header can clear the fixed back button on mobile
        document.documentElement.classList.add('lp-bts-on');

        function mount() { if (document.body) document.body.appendChild(a); }
        if (document.body) mount();
        else document.addEventListener('DOMContentLoaded', mount, { once: true });
    } catch (e) { /* no-op */ }
})();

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
