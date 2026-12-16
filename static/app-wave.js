// The poster and ordinary HTML icons are complete without scripting.
// Request the distance field and GPU context only near the illustration.
const stage = document.querySelector(".app-stage");
const motion = globalThis.matchMedia("(prefers-reduced-motion: no-preference)");
if (
  stage && "IntersectionObserver" in globalThis &&
  "ResizeObserver" in globalThis
) {
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || !motion.matches) return;
    near.disconnect();
    motion.removeEventListener("change", observe);
    enhance(stage).catch(() => {
      // Image decode, shader compilation or WebGL can fail independently.
      // Leave the server-rendered illustration in place.
    });
  }, { rootMargin: "240px" });
  const observe = () => {
    if (motion.matches) near.observe(stage);
    else near.disconnect();
  };
  motion.addEventListener("change", observe);
  observe();
}

async function enhance(stage) {
  const wave = stage.querySelector(".app-wave");
  const button = stage.querySelector(".app-spin");
  const images = [...wave.querySelectorAll(".app-trail img")];
  if (images.length !== 24) return;
  const field = new Image();
  field.src = stage.dataset.field;
  for (const img of images) img.loading = "eager";
  await Promise.all([...images, field].map((img) => img.decode()));
  const canvas = document.createElement("canvas");
  const background =
    getComputedStyle(stage.closest(".one-place")).backgroundColor;
  const draw = makeRenderer(
    canvas,
    images,
    field,
    background.match(/[\d.]+/g).map(Number),
  );
  if (!draw) return;

  // Read the media query on change. Polling matches in a frame can consume
  // a pending transition before the change event reaches its listeners.
  let animated = motion.matches;
  const rest = -.38;
  const turn = 2 * Math.PI;
  let width, height, size;
  let visible = false;
  let started = false;
  let frame = 0;
  let previous = 0;
  let yaw = rest, pitch = .195;
  let x = 0, y = 0, offset = 0, energy = 0;
  let sweep = null, drag = null;
  let moved = false;

  function wake() {
    if (!frame && visible && !document.hidden && animated) {
      frame = requestAnimationFrame(render);
    }
  }

  function play(spin) {
    sweep = { time: 0, start: offset, spin, duration: spin ? 2300 : 4200 };
    wake();
  }

  function render(now) {
    frame = 0;
    if (!visible || document.hidden || !animated || !size) {
      previous = 0;
      return;
    }
    const dt = previous ? Math.min(85, now - previous) : 16;
    previous = now;
    let targetYaw = rest + .53 * x;
    let targetPitch = .195 + .26 * y;
    let targetEnergy = 0;
    if (sweep) {
      sweep.time += dt;
      const t = Math.min(1, sweep.time / sweep.duration);
      const progress = t * t * (3 - 2 * t);
      targetEnergy = Math.sin(t * Math.PI);
      offset = sweep.start +
        (Math.round(sweep.start) + (sweep.spin ? 6 : 8) - sweep.start) *
          progress;
      targetYaw += sweep.spin ? turn * progress : .86 * targetEnergy;
      targetPitch -= .28 * targetEnergy;
      if (t >= 1) sweep = null;
    }
    if (drag && moved) {
      targetYaw = drag.yaw;
      targetPitch = drag.pitch;
      targetEnergy = 1;
    }
    // Follow the nearest equivalent angle, including after a full turn.
    const delta = Math.atan2(
      Math.sin(targetYaw - yaw),
      Math.cos(targetYaw - yaw),
    );
    const ease = 1 - Math.exp(-dt / (drag ? 34 : 104));
    yaw += delta * ease;
    pitch += (targetPitch - pitch) * ease;
    energy += (targetEnergy - energy) * ease;
    draw(width, height, size, yaw, pitch, offset, energy);
    if (!canvas.isConnected) wave.append(canvas);

    if (
      sweep || Math.abs(delta) > .001 || Math.abs(targetPitch - pitch) > .001 ||
      Math.abs(targetEnergy - energy) > .001
    ) wake();
    else previous = 0;
  }

  function measure() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    size = button.clientWidth;
    wake();
  }
  function syncMotion(event) {
    animated = event.matches;
    button.hidden = !animated;
    if (!animated) {
      cancelAnimationFrame(frame);
      frame = previous = 0;
      canvas.remove();
      drag = sweep = null;
      yaw = rest;
      pitch = .195;
      energy = x = y = 0;
      return;
    }
    measure();
  }
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .25;
    if (visible && !started) {
      started = true;
      play(false);
    } else wake();
  }, { threshold: .25 });
  const resize = new ResizeObserver(measure);
  const controller = new AbortController();
  const options = { signal: controller.signal };
  canvas.addEventListener("webglcontextlost", () => {
    controller.abort();
    cancelAnimationFrame(frame);
    visibility.disconnect();
    resize.disconnect();
    canvas.remove();
    button.hidden = true;
  }, options);
  motion.addEventListener("change", syncMotion, options);
  document.addEventListener("visibilitychange", wake, options);
  resize.observe(stage);
  syncMotion(motion);
  visibility.observe(stage);

  button.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    button.setPointerCapture(event.pointerId);
    moved = false;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startYaw: yaw,
      startOffset: offset,
    };
  }, options);
  stage.addEventListener("pointermove", (event) => {
    if (!event.isPrimary || !animated) return;
    if (drag) {
      const dx = event.clientX - drag.x;
      if (!moved && Math.abs(dx) < 5) return;
      moved = true;
      sweep = null;
      const distance = dx / size;
      drag.yaw = drag.startYaw + distance * 4;
      drag.pitch = Math.max(
        -.55,
        Math.min(.55, .195 + (event.clientY - drag.y) / size),
      );
      offset = drag.startOffset + distance * 4;
    } else if (event.pointerType !== "touch") {
      const bounds = stage.getBoundingClientRect();
      x = Math.max(
        -1,
        Math.min(1, (event.clientX - bounds.left - width / 2) / size),
      );
      y = (event.clientY - bounds.top) / height * 2 - 1;
    }
    wake();
  }, options);
  stage.addEventListener("pointerleave", () => {
    x = y = 0;
    wake();
  }, options);
  button.addEventListener("lostpointercapture", (event) => {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    if (moved) wake();
  }, options);
  button.addEventListener("click", (event) => {
    if (!moved || !event.detail) play(true);
  }, options);
}

// Render the original app art onto one plane, then sample that exact
// image through both surfaces of a clear, rounded extrusion of union.svg.
function makeRenderer(canvas, images, field, base) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    powerPreference: "low-power",
  });
  if (!gl) return null;

  function program(vertex, fragment) {
    const output = gl.createProgram();
    for (
      const [type, source] of [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
      ]
    ) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(output, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(output);
    if (!gl.getProgramParameter(output, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(output));
    }
    return { id: output, loc: (name) => gl.getUniformLocation(output, name) };
  }

  function texture(unit, data) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (data) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, data);
    }
  }

  // Rasterize the bevel and shadow once. Leave a gutter around each tile.
  const sheet = document.createElement("canvas");
  sheet.width = 6 * 144;
  sheet.height = 4 * 144;
  const ctx = sheet.getContext("2d");
  images.forEach((img, i) => {
    ctx.save();
    ctx.translate(i % 6 * 144 + 72, Math.floor(i / 6) * 144 + 72);
    ctx.beginPath();
    ctx.roundRect(-51, -51, 102, 102, 25);
    ctx.shadowColor = "#16295242";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 7;
    ctx.fillStyle = "white";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.beginPath();
    ctx.roundRect(-48, -48, 96, 96, 22);
    ctx.clip();
    ctx.drawImage(img, -48, -48, 96, 96);
    ctx.restore();
  });
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  texture(0, sheet);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  texture(1, field);
  texture(2);
  const tiles = program(
    `#version 300 es
uniform vec2 viewport;
uniform vec4 poses[24];
uniform float fades[24];
out vec2 uv;
out float alpha;
void main() {
  int i = gl_InstanceID;
  vec4 pose = poses[i];
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 p = (corner - .5) * pose.z;
  float c = cos(pose.w), s = sin(pose.w);
  p = mat2(c,s,-s,c) * p + pose.xy;
  gl_Position = vec4(p * vec2(2.,-2.) / viewport, 0., 1.);
  uv = (vec2(i % 6, i / 6) + corner) / vec2(6.,4.);
  alpha = fades[i];
}`,
    `#version 300 es
precision highp float;
uniform sampler2D atlas;
in vec2 uv;
in float alpha;
out vec4 pixel;
void main() {
  pixel = texture(atlas,uv) * alpha;
}`,
  );

  const posesLoc = tiles.loc("poses[0]"),
    fadesLoc = tiles.loc("fades[0]"),
    viewport = tiles.loc("viewport");
  const glass = program(
    `#version 300 es
out vec2 uv;
void main() {
  uv = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(uv, 0., 1.);
}`,
    `#version 300 es
precision highp float;
in vec2 uv;
uniform float extent;
out vec4 pixel;
uniform vec2 angle;
uniform sampler2D outline;

// Perspective view of the rounded, extruded @. The field covers 36
// logo units and follows the same y-down coordinates as union.svg.
float surface(vec3 p) {
  vec2 rg = texture(outline, vec2(.5) + p.xy * vec2(1., -1.) / 36.).rg;
  float contour = dot(rg, vec2(255. * 16., 15.)) / 768. - 2.;
  float edge = contour - .58;
  vec2 d = vec2(edge, abs(p.z) - 1.99 + .19 * pow(max(edge + 1.72, 0.), 2.)) + 1.03;
  return min(max(d.x, d.y), 0.) + length(max(d, 0.)) - 1.03;
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(.097, 0.);
  return normalize(vec3(
    surface(p + e.xyy) - surface(p - e.xyy),
    surface(p + e.yxy) - surface(p - e.yxy),
    surface(p + e.yyx) - surface(p - e.yyx)
  ));
}

// Follow the ray until it hits the front face or leaves the bounding slab.
bool hit(inout vec3 p, vec3 dir, float signOfStep) {
  for(int i = 0; i < 42; i++) {
    if (abs(p.z) > 2.24 || max(abs(p.x), abs(p.y)) > 17.4) break;
    float d = surface(p) * signOfStep;
    if(d < .009) return true;
    p += d * .89 * dir;
  }
  return false;
}

float strip(float v, float lo, float hi, float blur) {
  return smoothstep(lo - blur, lo + blur, v) * (1. - smoothstep(hi - blur, hi + blur, v));
}

// Neutral studio light. Color comes from the live strip under the glass.
uniform sampler2D scene;
uniform vec2 logoScale;
float studio(vec3 dir) {
  float u = dir.x + .42 * dir.y;
  float v = dir.y - .19 * dir.x;
  float light = .024 + .23 * smoothstep(-.42,.7,v);
  light += 4.1 * strip(v,.32,.66,.07) * smoothstep(-.8,-.2,u);
  light += 1.9 * strip(v,-.79,-.51,.095);
  light += 4.5 * strip(u,-.95,-.74,.054);
  light += 3.8 * strip(u,.66,.8,.04);
  light += 2.3 * strip(v,-.1,-.036,.023) * smoothstep(.41,.7,abs(u));
  light += 1.7 * strip(v,.91,.98,.012);
  light += 6. * pow(max(0.,dot(dir,normalize(vec3(-.7,.65,.53)))),65.);
  return light;
}

mat3 orientation(vec2 a) {
  vec2 co = cos(a), si = sin(a);
  return mat3(co.x,0.,-si.x, 0.,1.,0., si.x,0.,co.x) *
         mat3(1.,0.,0., 0.,co.y,si.y, 0.,-si.y,co.y);
}

void main() {
  mat3 rot = orientation(angle);
  vec2 screen = uv * extent;
  vec3 orig = vec3(screen, 0.) * rot;
  vec3 ray = normalize(vec3(screen*.0066, -1.)) * rot;
  vec3 bound = vec3(17.,17.,2.16);
  vec3 inv = 1. / (ray + vec3(.00000013));
  vec3 entry = min((-bound-orig)*inv,(bound-orig)*inv);
  vec3 p = orig + max(entry.z,max(entry.x,entry.y))*ray;
  if (!hit(p,ray,1.)) {
    // On the back plane, project a soft contact shadow of the contour.
    vec3 local = vec3(screen + vec2(-.22,1.13),0.) * rot;
    local += ray*(-local.z / (ray.z + .000001));
    float dist = max(0.,surface(vec3(local.xy,0.))) + length(max(abs(local.xy)-17.,0.));
    float shadow = .18 * exp(-.36*dist*dist) * (1. - smoothstep(1.6, 2.7, dist));
    shadow *= smoothstep(.12,.7,abs(ray.z)) * (1. - smoothstep(16.,extent,length(screen)));
    pixel = vec4(texture(scene, .5+screen*logoScale).rgb * (1.-shadow),1.);
    return;
  }
  vec3 n = normalAt(p);
  vec3 world = rot * p;
  vec3 reflected = rot * reflect(ray,n);
  float facing = clamp(-dot(n,ray),0.,1.);
  float light = studio(normalize(reflected + world*.025));
  // Trace both interfaces, allowing one internal reflection.
  vec3 inside = refract(ray,n,.6757);
  vec3 back = p + .065*inside;
  hit(back,inside,-1.);
  vec3 n2 = normalAt(back);
  vec3 through = refract(inside,-n2,1.48);
  bool internal = dot(through,through) < .1;
  float thickness = length(back - p);
  if (internal) {
    vec3 bounce = reflect(inside,n2);
    vec3 p2 = back + .05 * bounce;
    hit(p2,bounce,-1.);
    thickness += length(p2-back);
    back = p2;
    through = refract(bounce,-normalAt(p2),1.48);
  }
  vec3 exitRay = rot * through;
  vec3 exitPos = rot * back;
  // Project the transmitted ray onto the app plane behind the mark.
  vec2 q = exitPos.xy + exitRay.xy * (10. + .31 * exitPos.z) / max(.68, -exitRay.z);
  vec3 body = texture(scene, .5 + q * logoScale).rgb;
  vec3 surroundings = texture(scene, .5 + (world.xy + reflected.xy*18.) * logoScale).rgb;
  float path = smoothstep(-.1,.96,-exitRay.z);
  float value = mix(.21,1.05,path) * exp(-.043*thickness);
  if(internal) value = mix(.37,.72,path) + .10*studio(exitRay);
  float fresnel = .046 + .92*pow(1. - facing, 3.);
  vec3 c = mix(body*value, vec3(light), fresnel);
  c *= mix(vec3(1.),surroundings,.24 + .28 * (1.-facing));
  c += .006 * light * light;
  c *= .50 + .5*smoothstep(.0,.30,facing);
  pixel = vec4(c,1.);
}`,
  );

  const extent = glass.loc("extent");
  const logoScale = glass.loc("logoScale"), angle = glass.loc("angle");
  gl.useProgram(glass.id);
  gl.uniform1i(glass.loc("outline"), 1);
  gl.uniform1i(glass.loc("scene"), 2);
  gl.clearColor(base[0] / 255, base[1] / 255, base[2] / 255, 1);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const poses = new Float32Array(4 * images.length);
  const fades = new Float32Array(images.length);
  return (width, height, size, yaw, pitch, offset, energy) => {
    const ratio = Math.min(2.35, 2400 / width);
    const W = 2 * Math.round(width * ratio / 2),
      H = 2 * Math.round(height * ratio / 2),
      D = Math.round(size * ratio);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        W,
        H,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
    }
    gl.viewport(0, 0, W, H);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(tiles.id);
    gl.enable(gl.BLEND);
    gl.uniform2f(viewport, width, height);
    const step = Math.max(28, width / 22.5);
    for (let i = 0; i < images.length; i++) {
      // Wrap outside the faded edges so each icon can cross the glass.
      const x = (((i + .5 + offset) % 24 + 24) % 24 - 12) * step;
      const phase = 2 * Math.PI * x / Math.max(1.94 * size, .56 * width);
      const y = Math.min(height * .20, width * .112) * Math.sin(phase);
      const depth = Math.min(1, Math.max(0, (Math.abs(x) / size - .225) * 2.9));
      const lift = depth * depth * (3 - 2 * depth);
      poses[i * 4] = x;
      poses[i * 4 + 1] = y;
      poses[i * 4 + 2] = step * 1.7 * (.70 + .30 * lift);
      poses[i * 4 + 3] = .18 * Math.cos(phase) + .17 * Math.sin(i * 2.4);
      fades[i] = lift + (1 - lift) * (.021 + .70 * energy);
    }
    gl.uniform4fv(posesLoc, poses);
    gl.uniform1fv(fadesLoc, fades);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, images.length);
    gl.disable(gl.BLEND);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H);
    gl.useProgram(glass.id);
    gl.viewport(Math.round((W - H) / 2), 0, H, H);
    gl.uniform1f(extent, 18.35 * H / D);
    gl.uniform2f(logoScale, D / (36.7 * W), D / (36.7 * H));
    gl.uniform2f(angle, yaw, pitch);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
