// js/back-step.js — the phone's Back button goes back one step inside a one-page game instead of leaving the page.
//   const sync = VBBack(canStep, step): canStep() = is there something to go back from; step() = go back one step. Call sync() after every redraw.
// How: while there is something to go back from, one extra entry stays in the history; Back uses it up, and it is put back if needed.
(function (root) {
    'use strict';
    function VBBack(canStep, step, win = root) {
        let leaving = false;   // the entry is being taken away by us, not by the person
        const guarded = () => !!(win.history.state && win.history.state.vbBack);
        function sync() {
            if (leaving) return;
            if (canStep()) { if (!guarded()) win.history.pushState({ vbBack: true }, ''); }
            else if (guarded()) { leaving = true; win.history.back(); }
        }
        win.addEventListener('popstate', () => {
            if (leaving) leaving = false;
            else if (!guarded() && canStep()) step();
            sync();
        });
        return sync;
    }
    if (typeof module !== 'undefined' && module.exports) module.exports = VBBack; else root.VBBack = VBBack;
})(typeof window !== 'undefined' ? window : globalThis);
