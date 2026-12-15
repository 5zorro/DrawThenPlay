// Screen changes tied to browser history, so the phone's Back button (and the browser's)
// steps back through the app's screens instead of leaving the page. Each move forward is
// one history entry, with the screen in the address (#check, #map, #play).
//
// enter(id) shows a screen and returns the screen it actually showed: it may pick another
// when the asked-for one no longer makes sense (say Forward into a game that was closed).
// depth counts this visit's entries, so Back on the first screen never leaves the page
// by mistake: an in-app Back button there goes to its fallback screen instead.
export function createNav(enter, startId) {
  let current = null;
  const url = (id) => (id === startId ? location.pathname + location.search : `#${id.replace(/^scr-/, '')}`);
  const depth = () => history.state?.depth ?? 0;

  function land(id, d, push) {
    const shown = enter(id);
    // enter() may stay on the current screen (a game that failed to start): no new entry then,
    // or Back would seem to do nothing.
    if (push && shown === current) {
      push = false;
      d = depth();
    }
    const entry = { screen: shown, depth: d };
    if (push) history.pushState(entry, '', url(shown));
    else history.replaceState(entry, '', url(shown));
    current = shown;
  }

  window.addEventListener('popstate', (e) => {
    const asked = e.state?.screen ?? startId;
    current = enter(asked);
    if (current !== asked) history.replaceState({ screen: current, depth: depth() }, '', url(current));
  });

  return {
    current: () => current,
    // Open the start screen, then (after a reload) a screen that can be rebuilt from saved data.
    begin(restoreId) {
      land(startId, 0, false);
      if (restoreId) land(restoreId, 1, true);
    },
    go(id) {
      if (id !== current) land(id, depth() + 1, true);
    },
    back(fallbackId) {
      if (depth() > 0) history.back();
      else land(fallbackId, 0, false);
    },
  };
}
