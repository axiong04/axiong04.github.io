/* Pling — shared group data. Read by groups.html (manage) and plans.html (Upcoming feed).
   Single source of truth; in a real build this is a Firebase collection. */
window.PLING_GROUPS = {
    gym: {
        name: 'Lifting Monkeys', emoji: '🏋️',
        members: [
            { i: 'NL', n: 'Nik Lako', s: 'free', st: 'free · RPAC Gym' },
            { i: 'AG', n: 'Ansh Gupta', s: 'busy', st: 'in class · until 3:30' },
            { i: 'SC', n: 'Shashank Chanomulu', s: 'free', st: 'free for 15 min' },
        ],
        best: '✨ Best: weekday evenings & Sat afternoon',
        heat: [[0,0,2,1],[0,1,3,0],[0,0,1,2],[0,0,3,3],[0,0,3,1],[1,2,3,0],[0,0,3,0]],
        events: [
            { id: 1, emoji: '🏀', title: 'Pickup at RPAC', loc: 'RPAC Gym', time: 'Today · 4:00 PM',
              going: ['NL'], maybe: ['SC'], cant: [], me: null },
        ],
    },
    study: {
        name: 'Study Squad', emoji: '📚',
        members: [
            { i: 'HY', n: 'Helen Yan', s: 'free', st: 'free · Thompson Library' },
            { i: 'SC', n: 'Shashank Chanomulu', s: 'free', st: 'free for 15 min' },
            { i: 'JE', n: 'Jeffery Epstein', s: 'busy', st: 'studying · Hagerty' },
            { i: 'AG', n: 'Ansh Gupta', s: 'busy', st: 'in class' },
        ],
        best: '✨ Best: Tue & Thu afternoons',
        heat: [[0,1,0,0],[1,4,1,0],[0,1,0,0],[1,4,2,0],[0,2,1,0],[0,0,1,0],[0,3,2,0]],
        events: [
            { id: 3, emoji: '📚', title: 'Midterm cram session', loc: 'Thompson Library', time: 'Thu · 2:00 PM',
              going: ['HY','SC'], maybe: ['JE'], cant: [], me: null },
        ],
    },
    roomies: {
        name: 'Roommates', emoji: '🏠',
        members: [
            { i: 'TW', n: 'Tara Whitfield', s: 'offline', st: 'offline' },
            { i: 'AG', n: 'Ansh Gupta', s: 'busy', st: 'in class' },
        ],
        best: '✨ Best: weeknights',
        heat: [[0,0,2,2],[0,0,1,2],[0,0,2,1],[0,0,2,2],[0,0,1,1],[1,1,2,2],[1,1,2,1]],
        events: [
            { id: 2, emoji: '🍜', title: 'Grocery + dinner', loc: 'Kroger', time: 'Sun · 6:00 PM',
              going: ['TW'], maybe: [], cant: ['AG'], me: null },
        ],
    },
};
