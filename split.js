// Written by split_build.py (version 6851cc184653). Load it before the Unity loader.
// Files over 19 MB are stored as NAME.part0001, NAME.part0002, ...; this wraps window.fetch so a request
// for NAME (from the loader or from the game's UnityWebRequests: islands, sound banks) gets the parts
// joined into one response. .unityweb files (gzip) are unzipped with the browser's own decoder unless the
// server already did it (Content-Encoding: gzip), so plain static hosts load them fast too.
(function () {
  var FILES = {"Build/WebGLBuild.data.unityweb":{"gz":527596579,"p":25,"s":482162646,"t":"application/octet-stream"},"Build/WebGLBuild.framework.js.unityweb":{"gz":588302,"p":0,"s":103423,"t":"application/javascript"},"Build/WebGLBuild.wasm.unityweb":{"gz":117116951,"p":0,"s":19438667,"t":"application/wasm"},"StreamingAssets/Islands/grp_0a0112bf8282":{"p":2,"s":37787668,"t":"application/octet-stream"},"StreamingAssets/Islands/grp_0ee8e8050c30":{"p":2,"s":21534594,"t":"application/octet-stream"},"StreamingAssets/Islands/island_44":{"p":2,"s":22657165,"t":"application/octet-stream"},"StreamingAssets/Islands/island_45":{"p":3,"s":40651001,"t":"application/octet-stream"},"StreamingAssets/Islands/island_49":{"p":6,"s":114524343,"t":"application/octet-stream"},"StreamingAssets/Islands/island_50":{"p":13,"s":250961450,"t":"application/octet-stream"},"StreamingAssets/Islands/island_54":{"p":9,"s":173870158,"t":"application/octet-stream"},"StreamingAssets/Islands/island_55":{"p":5,"s":92615989,"t":"application/octet-stream"},"StreamingAssets/Islands/island_56":{"p":11,"s":211395339,"t":"application/octet-stream"},"StreamingAssets/MasterBank.bank":{"p":4,"s":77890528,"t":"application/octet-stream"}};
  var base = new URL(".", location.href);
  var origFetch = window.fetch.bind(window);

  function lookup(input) {
    var url;
    try { url = new URL(typeof input === "string" ? input : input.url, location.href); } catch (e) { return null; }
    if (url.origin !== base.origin || url.pathname.indexOf(base.pathname) !== 0) return null;
    var file = FILES[decodeURIComponent(url.pathname.slice(base.pathname.length))];
    return file ? { path: url.pathname, file: file } : null;
  }

  function serve(path, file, init) {
    var opts = { credentials: "same-origin" };
    if (init && init.signal) opts.signal = init.signal;
    var urls = [];
    if (file.p) for (var i = 1; i <= file.p; i++) urls.push(path + ".part" + String(i).padStart(4, "0"));
    else urls.push(path);
    return origFetch(urls[0], opts).then(function (first) {
      if (!first.ok) return first;
      // An unsplit .unityweb the server already unzipped: nothing to do.
      if (!file.p && first.headers.get("Content-Encoding")) return first;
      var index = 0, reader = null;
      var body = new ReadableStream({
        pull: function (controller) {
          function step() {
            if (!reader) {
              if (index >= urls.length) { controller.close(); return; }
              var next = index === 0 ? Promise.resolve(first) : origFetch(urls[index], opts);
              return next.then(function (res) {
                if (!res.ok) { controller.error(new Error("missing " + urls[index] + " (" + res.status + ")")); return; }
                index++;
                reader = res.body.getReader();
                return step();
              });
            }
            return reader.read().then(function (r) {
              if (r.done) { reader = null; return step(); }
              controller.enqueue(r.value);
            });
          }
          return step();
        },
        cancel: function (reason) { if (reader) reader.cancel(reason); }
      });
      var size = file.s;
      if (file.gz !== undefined && typeof DecompressionStream === "function") {
        body = body.pipeThrough(new DecompressionStream("gzip"));
        size = file.gz;
      }
      var headers = new Headers({ "Content-Type": file.t, "Content-Length": String(size) });
      ["Last-Modified", "ETag"].forEach(function (h) { var v = first.headers.get(h); if (v) headers.set(h, v); });
      return new Response(body, { status: 200, headers: headers });
    });
  }

  window.fetch = function (input, init) {
    var method = (init && init.method) || (typeof input !== "string" && input.method) || "GET";
    var hit = method.toUpperCase() === "GET" ? lookup(input) : null;
    return hit ? serve(hit.path, hit.file, init) : origFetch(input, init);
  };
})();
