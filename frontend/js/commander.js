/* Commander VQPULA: 2.5D WebGL treatment of the supplied image (depth map + shader).
   It is not a fully modelled 3D character. Falls back to a CSS parallax image. */
(() => {
  'use strict';
  const AX = window.AX;
  const VS = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  const FS = `precision mediump float;
varying vec2 v;uniform sampler2D tImg,tDep;uniform vec2 uRes,uLook;
uniform float uTime,uRoll,uJaw,uEye,uBreath,uScan,uLines,uPulse,uErr,uRing;
float ell(vec2 p,vec2 c,vec2 r){return length((p-c)/r);}
void main(){
  float asp=uRes.x/uRes.y;
  float h=min(1.04,asp*1.55);              /* image height in canvas units */
  vec2 uv=vec2((v.x-.5)*asp/h+.5,(v.y-.5)/h+.5-.012*(1.-h));
  vec3 d0=texture2D(tDep,uv).rgb;
  vec2 q=uv;
  q-=uLook*(d0.r-.32)*vec2(.030,.022);
  float hw=d0.g;
  q-=uLook*hw*vec2(.012,.010);
  q.x+=hw*uLook.x*(uv.x-.5)*.06;
  float a=-uRoll*hw;vec2 pv=vec2(.5,.72);vec2 r=q-pv;
  q=pv+vec2(r.x*cos(a)-r.y*sin(a),r.x*sin(a)+r.y*cos(a));
  q.y+=uBreath*(.0035*hw+.006*smoothstep(.68,.95,uv.y));
  /* jaw: shift everything below the mouth line */
  float mx=(q.x-.5)/.1;float mouth=.622-.014*mx*mx;
  float jw=(1.-smoothstep(.65,1.15,abs(mx)))*(1.-smoothstep(.70,.75,q.y));
  float open=uJaw*.012*jw*(1.-.55*min(mx*mx,1.));float below=step(mouth,q.y);
  float gap=below*(1.-step(mouth+open,q.y))*step(.0005,open);
  q.y-=open*below;
  vec3 dep=texture2D(tDep,q).rgb;float subj=dep.b;
  vec3 col=texture2D(tImg,q).rgb;
  float soft=gap*smoothstep(0.,.004,q.y+open-mouth)*smoothstep(0.,.004,mouth-q.y);
  col=mix(col,vec3(.05,.008,.012),soft*.88);
  col+=vec3(.55,.08,.04)*soft*uJaw*.35*(1.-smoothstep(0.,.9,abs(mx)));
  /* halo rings, hidden behind the figure */
  vec2 hc=uv-vec2(.5,.40);float hr=length(hc);float ang=atan(hc.y,hc.x);
  float back=1.-subj;
  float halo=exp(-pow((hr-.385)*170.,2.))*(.75+.25*sin(ang*3.+uTime*uRing))
    +exp(-pow((hr-.425)*260.,2.))*step(.35,fract(ang*3.82+uTime*.05*uRing))*.7
    +exp(-pow((hr-.345)*320.,2.))*step(.7,fract(ang*9.55-uTime*.11*uRing))*.8
    +exp(-pow((hr-.385)*14.,2.))*.16;
  col+=vec3(1.,.09,.11)*halo*back*.85;
  /* energy rings around the shoulders: back half occluded, front half in front */
  for(int i=0;i<2;i++){
    float fi=float(i);
    vec2 e=uv-vec2(.5,.83+fi*.055);float tl=(fi-.5)*.09;e.y+=e.x*tl;
    vec2 rad=vec2(.43+fi*.04,.075+fi*.01);
    float el=length(e/rad);float ea=atan(e.y/rad.y,e.x/rad.x);
    float line=exp(-pow((el-1.)*rad.y*330.,2.));
    float dash=.35+.65*smoothstep(.3,.9,sin(ea*(2.+fi)+uTime*uRing*(1.6-fi*2.6))*.5+.5);
    float vis=mix(back,1.,smoothstep(-.02,.02,e.y));
    col+=vec3(1.,.12,.13)*line*dash*vis*.62;
  }
  /* eyes */
  float g=0.,streak=0.;
  vec2 e1=q-vec2(.4085,.4165),e2=q-vec2(.5955,.4185);
  g+=exp(-dot(e1,e1)*2600.)+exp(-dot(e2,e2)*2600.);
  g+=(exp(-dot(e1,e1)*380.)+exp(-dot(e2,e2)*380.))*.22;
  streak=exp(-e1.y*e1.y*90000.)*exp(-e1.x*e1.x*160.)+exp(-e2.y*e2.y*90000.)*exp(-e2.x*e2.x*160.);
  float eye=uEye-1.;
  col+=vec3(1.,.16,.08)*(g*eye*.9+streak*max(uEye-.7,0.)*.55);
  col*=1.+min(eye,0.)*g*.8;
  /* scanning line and analysis contours */
  if(uScan>0.){float sy=fract(uTime*.42);float s=exp(-pow((uv.y-sy)*60.,2.));
    col+=vec3(1.,.25,.2)*s*(.18+subj*.55)*uScan;}
  if(uLines>0.){float c=smoothstep(.86,1.,abs(sin(dep.r*46.-uTime*3.)));
    col+=vec3(.9,.2,.22)*c*subj*.35*uLines;}
  if(uPulse>0.){float pr=fract(uTime*.8)*.6;float w=exp(-pow((length(q-vec2(.5,.82))-pr)*30.,2.));
    col+=vec3(1.,.15,.12)*w*(1.-pr*1.6)*uPulse*(.35+subj*.5);}
  col=mix(col,col*vec3(1.35,.62,.62),uErr);
  float fx=smoothstep(0.,.17,uv.x)*smoothstep(0.,.17,1.-uv.x);
  float fy=smoothstep(0.,.06,uv.y)*(1.-smoothstep(.93,1.,v.y));
  gl_FragColor=vec4(col,fx*fy);
  gl_FragColor.rgb*=gl_FragColor.a;
}`;

  const MODES = {
    idle:      { eye: 1.05, ring: 0.5, scan: 0, lines: 0, pulse: 0, err: 0 },
    listening: { eye: 1.55, ring: 0.9, scan: 0, lines: 0, pulse: 0, err: 0 },
    thinking:  { eye: 1.4,  ring: 2.6, scan: 0, lines: 0.35, pulse: 0, err: 0 },
    searching: { eye: 1.5,  ring: 2.0, scan: 1, lines: 0, pulse: 0, err: 0 },
    analysing: { eye: 1.35, ring: 1.8, scan: 0, lines: 1, pulse: 0, err: 0 },
    executing: { eye: 1.7,  ring: 3.0, scan: 0, lines: 0, pulse: 1, err: 0 },
    speaking:  { eye: 1.45, ring: 0.8, scan: 0, lines: 0, pulse: 0, err: 0 },
    error:     { eye: 1.9,  ring: 0.3, scan: 0, lines: 0, pulse: 0, err: 1 }
  };

  AX.Commander = function (stage) {
    const canvas = AX.$('canvas', stage), img = AX.$('img', stage);
    const cur = { eye: 1.05, ring: .5, scan: 0, lines: 0, pulse: 0, err: 0, x: 0, y: 0, jaw: 0, roll: 0 };
    let mode = 'idle', target = { x: 0, y: 0 }, tracking = true, jawKick = 0, gl = null, uni = {}, loaded = 0;
    img.src = window.ADX_ASSETS.commander;

    function fallback(reason) {
      gl = null; stage.classList.add('no-webgl'); stage.classList.add('ready');
      stage.dataset.renderer = 'fallback'; api.reason = reason;
      api.onfallback && api.onfallback(reason);
    }
    function init() {
      const g = canvas.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' });
      if (!g) return fallback('WebGL unavailable');
      const sh = (type, src) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s);
        if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); return s; };
      try {
        const pr = g.createProgram();
        g.attachShader(pr, sh(g.VERTEX_SHADER, VS)); g.attachShader(pr, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(pr);
        if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw new Error('link failed');
        g.useProgram(pr);
        g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
        g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
        const loc = g.getAttribLocation(pr, 'p'); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
        ['tImg','tDep','uRes','uLook','uTime','uRoll','uJaw','uEye','uBreath','uScan','uLines','uPulse','uErr','uRing']
          .forEach(n => (uni[n] = g.getUniformLocation(pr, n)));
        gl = g; loaded = 0;
        [window.ADX_ASSETS.commander, window.ADX_ASSETS.depth].forEach((src, unit) => {
          const im = new Image();
          im.onload = () => {
            if (!gl) return;
            gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
            [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]
              .forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
            gl.uniform1i(unit ? uni.tDep : uni.tImg, unit);
            if (++loaded === 2) { stage.classList.add('ready'); stage.dataset.renderer = 'webgl'; AX.renderOnce(); }
          };
          im.onerror = () => fallback('texture failed to load');
          im.src = src;
        });
      } catch (e) { console.warn('Commander shader:', e.message); fallback('shader failed'); }
    }
    function resize() {
      const r = stage.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, api.quality === 'low' ? 0.7 : 1.5);
      const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; if (gl) gl.viewport(0, 0, w, h); if (AX.reduced) AX.renderOnce(); }
    }

    function tick(t, dt) {
      const m = MODES[mode], k = AX.reduced ? 1 : 1 - Math.pow(0.001, dt);
      ['eye', 'ring', 'scan', 'lines', 'pulse', 'err'].forEach(p => (cur[p] += (m[p] - cur[p]) * k));
      const still = AX.reduced;
      let tx = (tracking ? target.x : 0) * 0.85 + (still ? 0 : Math.sin(t * 0.47) * 0.22);
      let ty = (tracking ? target.y : 0) * 0.6 + (still ? 0 : Math.sin(t * 0.71) * 0.10);
      let roll = still ? 0 : Math.sin(t * 0.33) * 0.008;
      if (mode === 'listening') { roll += 0.035; ty += 0.2; }
      if (mode === 'thinking') { tx += 0.45; ty -= 0.45; roll -= 0.022; }
      if (mode === 'searching') tx += Math.sin(t * 1.6) * 0.75;
      if (mode === 'error' && !still) tx += Math.sin(t * 17) * 0.22;
      const s = still ? 1 : 1 - Math.pow(0.03, dt);
      cur.x += (tx - cur.x) * s; cur.y += (ty - cur.y) * s; cur.roll += (roll - cur.roll) * s;
      jawKick *= Math.pow(0.015, dt);
      const talk = mode === 'speaking' && !still ? 0.12 + 0.4 * Math.abs(Math.sin(t * 10.5) * Math.sin(t * 3.7 + 1)) + jawKick * 0.6 : 0;
      cur.jaw += (Math.min(1, talk) - cur.jaw) * (1 - Math.pow(0.0000001, dt));
      const flicker = still ? 0 : Math.sin(t * 2.1) * 0.12 + (mode === 'thinking' ? Math.sin(t * 19) * 0.12 : 0) - (Math.sin(t * 0.9) > 0.9985 ? 0.6 : 0);

      if (!gl) {
        if (stage.classList.contains('no-webgl')) stage.style.setProperty('--lx', cur.x.toFixed(3)), stage.style.setProperty('--ly', cur.y.toFixed(3));
        return;
      }
      if (loaded < 2 || !stage.offsetParent) return;
      resize();
      gl.uniform2f(uni.uRes, canvas.width, canvas.height);
      gl.uniform2f(uni.uLook, cur.x, cur.y);
      gl.uniform1f(uni.uTime, still ? 4 : t % 600);
      gl.uniform1f(uni.uRoll, cur.roll);
      gl.uniform1f(uni.uJaw, cur.jaw);
      gl.uniform1f(uni.uEye, cur.eye + flicker);
      gl.uniform1f(uni.uBreath, still ? 0 : Math.sin(t * 1.35));
      gl.uniform1f(uni.uScan, cur.scan);
      gl.uniform1f(uni.uLines, cur.lines);
      gl.uniform1f(uni.uPulse, cur.pulse);
      gl.uniform1f(uni.uErr, cur.err * (still ? 1 : 0.6 + 0.4 * Math.sin(t * 7)));
      gl.uniform1f(uni.uRing, m.ring);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function move(e) {
      const r = stage.getBoundingClientRect(); if (!r.width) return;
      const cl = v => Math.max(-1, Math.min(1, v));
      target.x = cl((e.clientX - r.left - r.width / 2) / (window.innerWidth * 0.4));
      target.y = cl((e.clientY - r.top - r.height * 0.42) / (window.innerHeight * 0.5));
    }
    const api = {
      quality: 'high',
      get mode() { return mode; },
      setMode(m) { mode = MODES[m] ? m : 'idle'; stage.dataset.mode = mode; if (AX.reduced) AX.renderOnce(); },
      setTracking(v) { tracking = v; },
      kick() { jawKick = 1; }
    };
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => (target = { x: 0, y: 0 }));
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fallback('graphics context lost'); });
    if (/[?&]nowebgl\b/.test(location.search)) fallback('disabled by ?nowebgl'); else init();
    new ResizeObserver(resize).observe(stage);
    AX.addTicker(tick);
    return api;
  };
})();
