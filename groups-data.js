/* Pling — shared group data. Read by groups.html (manage) and plans.html (Upcoming feed).
   Single source of truth; in a real build this is a Firebase collection. */
window.PLING_GROUPS = {
    gym: {
        name: 'Lifting Monkeys', emoji: '🏋️',
        members: [
            { i: 'JM', n: 'Jacob Miller', s: 'free', st: 'free · RPAC Gym' },
            { i: 'MB', n: 'Michael Brooks', s: 'busy', st: 'in class · until 3:30' },
            { i: 'AT', n: 'Ashley Turner', s: 'free', st: 'free for 15 min' },
        ],
        best: '✨ Best: weekday evenings & Sat afternoon',
        heat: [[0,0,2,1],[0,1,3,0],[0,0,1,2],[0,0,3,3],[0,0,3,1],[1,2,3,0],[0,0,3,0]],
        events: [
            { id: 1, emoji: '🏀', title: 'Pickup at RPAC', loc: 'RPAC Gym', time: 'Today · 4:00 PM',
              going: ['JM'], maybe: ['AT'], cant: [], me: null },
        ],
    },
    study: {
        name: 'Study Squad', emoji: '📚',
        members: [
            { i: 'EC', n: 'Emily Carter', s: 'free', st: 'free · Thompson Library' },
            { i: 'AT', n: 'Ashley Turner', s: 'free', st: 'free for 15 min' },
            { i: 'DF', n: 'Daniel Foster', s: 'busy', st: 'studying · Hagerty' },
            { i: 'MB', n: 'Michael Brooks', s: 'busy', st: 'in class' },
        ],
        best: '✨ Best: Tue & Thu afternoons',
        heat: [[0,1,0,0],[1,4,1,0],[0,1,0,0],[1,4,2,0],[0,2,1,0],[0,0,1,0],[0,3,2,0]],
        events: [
            { id: 3, emoji: '📚', title: 'Midterm cram session', loc: 'Thompson Library', time: 'Thu · 2:00 PM',
              going: ['EC','AT'], maybe: ['DF'], cant: [], me: null },
        ],
    },
    roomies: {
        name: 'Roommates', emoji: '🏠',
        members: [
            { i: 'SB', n: 'Sarah Bennett', s: 'offline', st: 'offline' },
            { i: 'MB', n: 'Michael Brooks', s: 'busy', st: 'in class' },
        ],
        best: '✨ Best: weeknights',
        heat: [[0,0,2,2],[0,0,1,2],[0,0,2,1],[0,0,2,2],[0,0,1,1],[1,1,2,2],[1,1,2,1]],
        events: [
            { id: 2, emoji: '🍜', title: 'Grocery + dinner', loc: 'Kroger', time: 'Sun · 6:00 PM',
              going: ['SB'], maybe: [], cant: ['MB'], me: null },
        ],
    },
};
