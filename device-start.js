(() => {
  const store = "track.device.test";
  const grant = location.hash.match(/^#test=([a-f0-9]{64})$/)?.[1];
  let pass;
  try {
    if (grant) {
      history.replaceState(null, "", location.pathname + location.search);
      localStorage.setItem(store, grant);
    }
    if (location.hash === "#standard") {
      localStorage.removeItem(store);
      history.replaceState(null, "", location.pathname);
    }
    pass = localStorage.getItem(store);
  } catch {
    pass = grant;
  }
  const start = document.createElement("script");
  start.src = "/_expo/static/js/web/index-ff7f6e61477309af468f097fc162a4c1.js";
  if (pass && /^[0-9a-f]{64}$/.test(pass)) {
    const call = (action, options = {}) =>
      fetch("https://track-places.vercel.app/api/test", {
        method: "POST",
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        signal: options.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + pass,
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
    start.src = "/_expo/static/js/web/AppEntry-b0e538b599e55fcdd29ee7c1f190c62f.js";
  }
  document.head.appendChild(start);
})();
