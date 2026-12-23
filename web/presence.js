// Keep one persistent avatar per document so opening the Twin never resets its expression.
(() => {
  const stage = document.querySelector("#twin-avatar");
  if (!stage) return;
  const orb = stage.querySelector("canvas"),
    faceCanvas = stage.querySelectorAll("canvas")[1];
  const ctx = orb.getContext("2d"),
    paint = window.createTwinChatOrb();
  let tone = "idle",
    since = performance.now(),
    frame = 0,
    reset = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function request() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }
  const face = window.createTwinChatFace(
    faceCanvas,
    orb,
    stage,
    document.body,
    request,
  );
  function draw(t) {
    frame = 0;
    if (document.hidden || !stage.getClientRects().length) return;
    const size = Math.round(orb.clientWidth * Math.min(devicePixelRatio, 2));
    if (size < 1) return;
    if (orb.width !== size) orb.width = orb.height = size;
    ctx.setTransform(size / 64, 0, 0, size / 64, 0, 0);
    ctx.clearRect(0, 0, 64, 64);
    paint(ctx, size, t, tone, since, reduced.matches);
    face.render(t, tone, since, reduced.matches, size);
    if (!reduced.matches) request();
  }
  window.twinTone = function (next) {
    tone = next;
    since = performance.now();
    clearTimeout(reset);
    if (next !== "idle")
      reset = setTimeout(() => window.twinTone("idle"), 2000);
    request();
  };
  document.addEventListener("input", () => window.twinTone("typing"));
  document.addEventListener("visibilitychange", request);
  new ResizeObserver(request).observe(stage);
  request();
})();
