(() => {
  try {
    localStorage.removeItem("track.device.test");
  } catch {}
  if (location.hash.startsWith("#test="))
    history.replaceState(null, "", location.pathname + location.search);
  let pass = "";
  window.trackUnlocked = () => !!pass;
  window.trackSession = (value) => {
    pass = value;
  };
  const call = (action, options = {}) =>
    fetch("https://track-places.vercel.app/api/test", {
      method: "POST",
      credentials: "omit",
      referrerPolicy:"no-referrer",
      redirect: "error",
      cache: "no-store",
      signal: options.signal,
      headers: {
        "Content-Type": "application/json",
        ...(pass ? { Authorization: "Bearer " + pass } : {}),
      },
      body: JSON.stringify({ ...JSON.parse(options.body || "{}"), action }),
    });
  window.trackTestCall = call;
  window.trackTestMap = async function (load, reject) {
    try {
      const res = await call("maps");
      if (!res.ok) throw Error();
      const { key } = await res.json();
      const url = new URL("https://maps.googleapis.com/maps/api/js");
      url.search = new URLSearchParams({
        key,
        libraries: "places",
        v: "weekly",
        loading: "async",
        callback: "initMap",
        auth_referrer_policy: "origin",
      });
      load(url.href);
    } catch {
      reject();
    }
  };
})();
