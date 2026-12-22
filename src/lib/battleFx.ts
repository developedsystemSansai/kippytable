/** Battle visuals: a WebGL mesh warp that makes one painted monster move by body part, and a 2D canvas for spells. */
export type FoeState = "idle" | "hit" | "attack" | "defeat";
export type Rig = { wing: number; sway: number; flame: number; float: number };
export type SpellKind = "fire" | "frost" | "storm" | "night" | "light" | "arcane";
export type Pt = { x: number; y: number };

const VS = `attribute vec2 p; varying vec2 v; uniform mediump float t, atk, hit; uniform float wing, sway, flo;
void main(){ v=p; vec2 q=p; float up=1.0-p.y, side=abs(p.x-.5)*2.0;
 q.y += wing*side*side*sin(t*3.2-side*1.8)*(1.0-p.y*.6);
 float chest=exp(-pow((p.y-.45)*4.0,2.0)), br=sin(t*2.1);
 q.x += (p.x-.5)*.035*br*chest + sway*sin(t*1.5+p.y*4.0)*up;
 q.y -= .018*br*up + flo*sin(t*1.7);
 float wind=sin(clamp(atk/.35,0.0,1.0)*3.1416), strike=sin(clamp((atk-.35)/.65,0.0,1.0)*3.1416);
 q = vec2(.5,1.0) + (q-vec2(.5,1.0))*(1.0-.07*wind+.24*strike);
 q.y += strike*.05 - wind*.04*up; q.x += .06*(strike-wind)*up*up;
 q.x += sin(hit*22.0)*(1.0-hit)*step(.001,hit)*.09*up;
 gl_Position=vec4((q.x-.5)*1.56, (.5-q.y)*1.56, 0.0, 1.0); }`;
const FS = `precision mediump float; varying vec2 v; uniform sampler2D img; uniform float t, hit, dead, flame, atk; uniform vec3 col;
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
 float a=fract(sin(dot(i,vec2(12.9,78.2)))*437.5), b=fract(sin(dot(i+vec2(1,0),vec2(12.9,78.2)))*437.5),
 c=fract(sin(dot(i+vec2(0,1),vec2(12.9,78.2)))*437.5), d=fract(sin(dot(i+vec2(1,1),vec2(12.9,78.2)))*437.5);
 return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
void main(){ vec2 uv=v; uv.x += flame*(n(vec2(v.x*9.0, v.y*9.0+t*3.0))-.5)*(1.0-v.y*.5);
 vec4 c=texture2D(img,uv);
 float glow=smoothstep(.55,.95,max(c.r,max(c.g,c.b)));
 c.rgb += col*glow*(.22+.18*sin(t*4.0+v.y*8.0)) + col*sin(atk*3.1416)*.35*c.a;
 if(hit>0.0) c.rgb = mix(c.rgb, vec3(1.0), (1.0-hit)*.8);
 if(dead>0.0){ float k=n(v*14.0)*.7+(1.0-v.y)*.3; if(k<dead) discard; c.rgb += col*2.0*(1.0-smoothstep(0.0,.09,k-dead)); }
 gl_FragColor=vec4(c.rgb*c.a, c.a); }`;

/** Returns null when WebGL is unavailable (the caller then shows the still picture). */
export function startFoe(cv: HTMLCanvasElement, img: HTMLImageElement, hex: string, rig: Rig, state: () => FoeState) {
  const gl = cv.getContext("webgl");
  if (!gl) return null;
  const prog = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const N = 24, pts: number[] = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = x / N, b = y / N, c = (x + 1) / N, d = (y + 1) / N;
    pts.push(a, b, c, b, a, d, a, d, c, b, c, d);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const u = (k: string) => gl.getUniformLocation(prog, k);
  gl.uniform3f(u("col"), ...(([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number]));
  gl.uniform1f(u("wing"), rig.wing); gl.uniform1f(u("sway"), rig.sway); gl.uniform1f(u("flame"), rig.flame); gl.uniform1f(u("flo"), rig.float);
  const [ut, ua, uh, ud] = ["t", "atk", "hit", "dead"].map(u);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let last: FoeState = "idle", since = 0, raf = 0;
  const frame = (ms: number) => {
    const s = state();
    if (s !== last) { last = s; since = ms; }
    const e = (ms - since) / 1000;
    gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(ut, still ? 0 : ms / 1000);
    gl.uniform1f(ua, s === "attack" && !still ? Math.min(1, e / 0.9) : 0);
    gl.uniform1f(uh, s === "hit" && !still ? Math.min(1, e / 0.42) : 0);
    gl.uniform1f(ud, s === "defeat" ? Math.min(1.01, e / 1.2) : 0);
    gl.drawArrays(gl.TRIANGLES, 0, pts.length / 2);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

const COLORS: Record<SpellKind, string> = { fire: "#ff7a2a", frost: "#8fe4ff", storm: "#ffe45c", night: "#b47cff", light: "#fff2b0", arcane: "#8fa8ff" };

/** One spell from `a` to `b` on a full-screen canvas; `onImpact` fires when it lands. */
export function castSpell(cv: HTMLCanvasElement, kind: SpellKind, a: Pt, b: Pt, onImpact?: () => void) {
  const g = cv.getContext("2d");
  if (!g || matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const color = COLORS[kind], FLY = kind === "storm" || kind === "light" ? 120 : 340, END = FLY + 520;
  const bits = Array.from({ length: 36 }, (_, i) => ({ ang: (i / 36) * 6.283 + Math.random(), v: 40 + Math.random() * 110, r: 2 + Math.random() * 4 }));
  let t0 = 0, raf = 0, landed = false;
  const dot = (x: number, y: number, r: number, c = color) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 6.283); g.fill(); };
  const line = (pts: Pt[], w: number, c: string) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); };
  const shard = (x: number, y: number, ang: number, len: number) => {
    g.save(); g.translate(x, y); g.rotate(ang); g.fillStyle = color; g.beginPath();
    g.moveTo(len, 0); g.lineTo(0, len * 0.22); g.lineTo(-len * 0.6, 0); g.lineTo(0, -len * 0.22); g.fill(); g.restore();
  };
  const frame = (ms: number) => {
    t0 ||= ms;
    const t = ms - t0, p = Math.min(1, t / FLY), q = Math.max(0, (t - FLY) / (END - FLY));
    g.clearRect(0, 0, cv.width, cv.height);
    g.globalCompositeOperation = "lighter"; g.shadowColor = color; g.shadowBlur = 18;
    if (t < FLY) {
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      if (kind === "storm") line(Array.from({ length: 9 }, (_, i) => ({ x: b.x + (i < 8 ? (Math.random() - 0.5) * 46 : 0), y: (b.y * i) / 8 })), 4, color);
      else if (kind === "light") { g.fillStyle = color; g.globalAlpha = p * 0.8; g.fillRect(b.x - 30 * p, 0, 60 * p, b.y); g.globalAlpha = 1; }
      else for (let k = 10; k >= 0; k--) {
        const s = Math.max(0, p - k * 0.028), e = s * s;
        const swirl = kind === "night" ? Math.sin(s * 14) * 26 : kind === "fire" ? Math.sin(s * 3.14) * 34 : 0;
        const x = a.x + (b.x - a.x) * e - Math.sin(ang) * swirl, y = a.y + (b.y - a.y) * e + Math.cos(ang) * swirl;
        g.globalAlpha = 1 - k / 11;
        if (kind === "frost") for (const o of [-22, 0, 22]) shard(x - Math.sin(ang) * o * (1 - e), y + Math.cos(ang) * o * (1 - e), ang, 20 - k);
        else dot(x, y, 15 - k);
        if (!k) dot(x, y, 6, "#fff");
        g.globalAlpha = 1;
      }
    } else {
      if (!landed) { landed = true; onImpact?.(); }
      g.globalAlpha = 1 - q;
      dot(b.x, b.y, 46 * (1 - q) * (1 - q), "#fff");
      g.strokeStyle = color; g.lineWidth = 6 * (1 - q); g.beginPath(); g.arc(b.x, b.y, 20 + 80 * q, 0, 6.283); g.stroke();
      for (const s of bits) {
        const x = b.x + Math.cos(s.ang) * s.v * q, y = b.y + Math.sin(s.ang) * s.v * q + (kind === "fire" ? -60 : kind === "frost" ? 90 : 0) * q * q;
        if (kind === "frost") shard(x, y, s.ang, s.r * 3);
        else if (kind === "storm") line([{ x, y }, { x: x + Math.cos(s.ang) * 12 + (Math.random() - 0.5) * 12, y: y + Math.sin(s.ang) * 12 }], 2, color);
        else dot(x, y, s.r * (1 - q));
      }
      g.globalAlpha = 1;
    }
    if (t < END) raf = requestAnimationFrame(frame); else g.clearRect(0, 0, cv.width, cv.height);
  };
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); g.clearRect(0, 0, cv.width, cv.height); };
}
