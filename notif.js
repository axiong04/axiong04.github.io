/* Pling — global notifications. Injects the bell + dropdown into #headerRight
   on every page. Tap a friend's pling to act (Reply / Join). Shared so pings
   are reachable from any tab, not just Home. */
(function () {
    const NOTIFS = [
        { emoji: '👋', html: '<b>Helen Yan</b> plinged you — free for 30 min', time: '2 min ago', action: 'Reply' },
        { emoji: '☕', html: '<b>Shashank Chanomulu</b> wants to grab coffee', time: '8 min ago', action: 'Join' },
        { emoji: '🏀', html: '<b>Nik Lako</b> started a pickup game at RPAC', time: '15 min ago', action: 'Join' },
    ];

    const slot = document.getElementById('headerRight');
    const screen = document.querySelector('.screen');
    if (!slot || !screen) return;

    const BELL = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#5b61e8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8z"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>';

    // bell button (sits at the end of the header-right row)
    const bell = document.createElement('div');
    bell.className = 'gear bell';
    bell.id = 'bellBtn';
    bell.innerHTML = `<span class="nav-ic">${BELL}<span class="nav-badge" id="bellBadge"></span></span>`;
    slot.appendChild(bell);

    // scrim + dropdown card
    const scrim = document.createElement('div');
    scrim.className = 'notif-scrim';
    scrim.id = 'notifScrim';

    const card = document.createElement('div');
    card.className = 'notif-card';
    card.id = 'notifCard';
    card.innerHTML =
        '<div class="notif-head"><span class="t">NEW PLINGS</span><span class="clear" id="notifClear">Mark all read</span></div>' +
        '<div id="notifList"></div>' +
        '<div class="notif-empty" id="notifEmpty" style="display:none">All caught up 🎉</div>';

    screen.appendChild(scrim);
    screen.appendChild(card);

    const badge = bell.querySelector('#bellBadge');
    const list = card.querySelector('#notifList');
    const empty = card.querySelector('#notifEmpty');

    function render() {
        badge.textContent = NOTIFS.length;
        badge.style.display = NOTIFS.length ? '' : 'none';
        empty.style.display = NOTIFS.length ? 'none' : '';
        list.innerHTML = NOTIFS.map(n => `
            <div class="notif-item">
                <div class="notif-emoji">${n.emoji}</div>
                <div class="notif-info"><div class="notif-tx">${n.html}</div><div class="notif-time">${n.time}</div></div>
                <button class="notif-btn">${n.action}</button>
            </div>`).join('');
    }
    function open() { scrim.classList.add('open'); card.classList.add('open'); }
    function close() { scrim.classList.remove('open'); card.classList.remove('open'); }

    bell.addEventListener('click', open);
    scrim.addEventListener('click', close);
    card.querySelector('#notifClear').addEventListener('click', () => {
        NOTIFS.length = 0;
        render();
    });

    render();
})();
