// The browser has a single game entry, not a history record for every tap or
// matchmaking update. Native Back uses the WebView bridge and never pops history.
export function bindBack({ back, confirmExit, onRelease }, host = window) {
  const native =
    host.location.origin === "https://localhost" || !!host.KiteAndroid;
  const { history } = host;
  let leaving = false;
  const guard = () => {
    if (native || leaving || history.state?.kite === "playing") return;
    history.replaceState({ kite: "base" }, "");
    history.pushState({ kite: "playing" }, "");
  };
  const dispatch = () => {
    if (!back()) confirmExit();
  };
  host.addEventListener("kite:back", (event) => {
    event.preventDefault();
    dispatch();
  });
  if (!native) {
    // Create the entry from an actual gesture so Chrome honours Back on mobile.
    host.addEventListener("click", guard, { capture: true });
    host.addEventListener("keydown", guard, { capture: true });
    host.addEventListener("pageshow", () => {
      leaving = false;
    });
    host.addEventListener("popstate", (e) => {
      if (leaving) {
        leaving = false;
        if (e.state?.kite === "base") onRelease();
        return;
      }
      if (e.state?.kite !== "base") return;
      guard();
      dispatch();
    });
  }
  return () => {
    if (native) {
      host.KiteAndroid?.exit?.();
      return;
    }
    // A tab opened directly cannot be closed by script. Release the guard
    // so the next Back gesture is handled by the system.
    leaving = true;
    history.go(history.length > 2 ? -2 : -1);
  };
}
