import * as THREE from 'three';

// Medidas em centímetros: A5 deitado, dobra no lado de cima.
const L = 21, A = 14.85, ESP = 0.045, SEG = 28;
const EL = 22.4, EA = 15.8, ALT = 12.9;                 // envelope
const OLIVA = 0x5c5e39, FOIL = 0xd9dbdf;   // metal do envelope: prata (o dourado era 0xf1bd70)
const ZAP = '5541987417800';                // WhatsApp que recebe as confirmações, só números com 55 e DDD. Vazio: a pessoa escolhe o contato
const ENDERECO = 'Teatro Santa Maria – Marista, Rua Prof. Joaquim de Matos Barreto, 98, São Lourenço, Curitiba – PR';
const PONTO = '-25.3887970,-49.2689649';    // latitude e longitude do local, para Waze, Apple Mapas e Uber
const $ = id => document.getElementById(id);
const canvas = $('cena');
const calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
const toque = matchMedia('(pointer:coarse)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const suave = t => t * t * (3 - 2 * t);

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true });
} catch (e) {
  document.body.classList.add('sem3d');
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.autoClear = false;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const cena = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(26, 1, 1, 400);

/* ---------- estúdio de luz: é isto que o ouro reflete ---------- */
{
  const s = new THREE.Scene();
  const esfera = new THREE.SphereGeometry(50, 32, 16), tom = [], alto = new THREE.Color(0.46, 0.47, 0.49), baixo = new THREE.Color(0.27, 0.28, 0.14), cor = new THREE.Color();
  for (let i = 0; i < esfera.attributes.position.count; i++) cor.lerpColors(baixo, alto, clamp(esfera.attributes.position.getY(i) / 24 + 0.5, 0, 1)).toArray(tom, i * 3);
  esfera.setAttribute('color', new THREE.Float32BufferAttribute(tom, 3));   // céu em cima, capim embaixo
  s.add(new THREE.Mesh(esfera, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  // [azimute, altura, largura, comprimento, inclinação, força]
  const paineis = [
    [-62, 25, 14, 46, 12, 7], [-27, 8, 5, 60, 24, 6], [-9, 34, 9, 40, 24, 7],
    [15, -8, 4, 60, 24, 4.5], [38, 22, 10, 50, 20, 7], [75, 5, 16, 50, 0, 5],
    [0, 82, 50, 50, 0, 4.5], [180, 20, 40, 30, 0, 4], [-120, 10, 14, 50, 10, 5], [125, 10, 14, 50, -10, 5]
  ];
  const escuros = [[-44, -5, 10, 60, 20], [3, 4, 9, 70, 24], [26, 10, 8, 70, 22]];
  const poe = ([az, al, w, h, inc], cor) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: cor, side: THREE.DoubleSide }));
    m.position.setFromSphericalCoords(40, THREE.MathUtils.degToRad(90 - al), THREE.MathUtils.degToRad(az));
    m.lookAt(0, 0, 0); m.rotateZ(THREE.MathUtils.degToRad(inc)); s.add(m);
  };
  paineis.forEach(p => poe(p, new THREE.Color(1, 0.95, 0.88).multiplyScalar(p[5])));
  escuros.forEach(p => poe(p, new THREE.Color(0.05, 0.04, 0.04)));
  const pm = new THREE.PMREMGenerator(renderer);
  cena.environment = pm.fromScene(s, 0.012, 1, 100).texture;
}
cena.environmentIntensity = 0.62;

const sol = new THREE.DirectionalLight(0xfff7ee, 1.8);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 5, far: 120 });
sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.03; sol.shadow.radius = 5;
cena.add(sol, sol.target);

/* ---------- fundo: campo de arroz ao vento, um pouco desfocado ---------- */
const cenaFundo = new THREE.Scene(), camFundo = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const fundo = new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false, toneMapped: false,
  uniforms: { foto: { value: null }, filme: { value: null }, mv: { value: 0 }, prof: { value: null }, t: { value: 0 }, rato: { value: new THREE.Vector2() }, esc: { value: new THREE.Vector2(1, 1) }, zoom: { value: 1 }, foco: { value: 0.5 } },
  vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `varying vec2 v; uniform sampler2D foto,filme,prof; uniform float t,zoom,foco,mv; uniform vec2 rato,esc;
    void main(){
      vec2 u=(v-.5)*esc/zoom+vec2(foco,.5);
      float d=texture2D(prof,u,2.).r; u+=rato*vec2(.018,.008)*(d+.05);
      float w=sin(u.x*30.+t*1.25+sin(u.y*17.+t*.6)*1.4)+.45*sin(u.x*77.-t*2.0+u.y*25.);
      vec2 s=u+vec2(w*(.55+.45*sin(t*.43+u.x*4.))*smoothstep(.20,.60,d)*.0019,0.);
      gl_FragColor=vec4(mix(texture2D(foto,s).rgb,texture2D(filme,u).rgb,mv),1.);
    }`
});
cenaFundo.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fundo)); cenaFundo.children[0].frustumCulled = false;
let filme = null;
async function vento() {                     // sem o vídeo, a foto ondula pelo próprio desenho
  if (calmo) return;
  const v = document.createElement('video'), src = window.IMAGENS?.vento ?? './img/vento.mp4';
  Object.assign(v, { muted: true, loop: true, playsInline: true }); v.setAttribute('playsinline', '');
  v.src = src; if (window.IMAGENS?.vento || !location.protocol.startsWith('file')) try { v.src = URL.createObjectURL(await (await fetch(src)).blob()); } catch { v.src = src; }
  v.addEventListener('playing', () => {
    const tx = new THREE.VideoTexture(v); tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter; fundo.uniforms.filme.value = tx; filme = v;
  }, { once: true });
  const toca = () => v.play().catch(() => {}); toca(); addEventListener('click', toca, { once: true });
}

/* ---------- texturas ---------- */
const nomes = ['capa', 'capa-relevo', 'solenidades', 'solenidades-relevo', 'ricardo', 'ricardo-relevo',
  'pessoas', 'pessoas-relevo', 'turma', 'fibra', 'sombra', 'emblema', 'emblema-relevo', 'forro', 'campo', 'campo-prof'];
const T = {};
async function carrega(n) {
  const im = new Image();
  im.src = window.IMAGENS?.[n] ?? `./img/${n}.webp`;
  await im.decode();
  let fonte = im;
  if (toque && im.width > 2048) {          // celulares: menos memória de vídeo
    fonte = document.createElement('canvas');
    fonte.width = 2048; fonte.height = Math.round(im.height * 2048 / im.width);
    fonte.getContext('2d').drawImage(im, 0, 0, fonte.width, fonte.height);
  }
  const t = T[n] = new THREE.Texture(fonte);
  if (!/relevo|fibra|sombra|campo/.test(n)) t.colorSpace = THREE.SRGBColorSpace;
  if (/fibra/.test(n)) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.needsUpdate = true;
}

/* ---------- material: papel com fibra + metal em relevo ---------- */
const livre = { value: 0 };                  // o envelope em descanso troca a sombra dura do cartão pela suave (halo)
function papel(nome, { foil = null, rFoil = 0.2, rPapel = 0.86, fibra = 0.3, cor = null, brilho = 1, relevo = nome + '-relevo', rep = [7, 4.95], ...resto } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: T[nome], ...resto });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, {
      relevo: { value: T[relevo] }, corPapel: { value: new THREE.Color(cor ?? 0) }, rep: { value: new THREE.Vector2(...rep) }, fibraT: { value: T.fibra },
      fibra: { value: fibra }, rFoil: { value: rFoil }, rPapel: { value: rPapel },
      corFoil: { value: new THREE.Color(foil ?? 0) }
    });
    if (cor !== null || nome === 'forro') {
      s.uniforms.livre = livre;
      s.fragmentShader = 'uniform float livre;\n' + s.fragmentShader.replace('#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin.replace(/(getShadow\( directionalShadowMap.*\)) : 1\.0/, 'mix( $1, 1.0, livre ) : 1.0'));
    }
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D relevo, fibraT; uniform float fibra, rFoil, rPapel; uniform vec3 corFoil, corPapel; uniform vec2 rep;
        mat3 base(vec3 eye, vec3 N, vec2 uv){
          vec3 q0=dFdx(eye), q1=dFdy(eye); vec2 s0=dFdx(uv), s1=dFdy(uv);
          vec3 a=cross(q1,N), b=cross(N,q0);
          vec3 Tn=a*s0.x+b*s1.x, Bn=a*s0.y+b*s1.y;
          float d=max(dot(Tn,Tn),dot(Bn,Bn)); float k=d==0.?0.:inversesqrt(d);
          return mat3(Tn*k,Bn*k,N);
        }`)
      .replace('#include <map_fragment>', cor !== null ? 'diffuseColor.rgb=corPapel;' : 'diffuseColor*=texture2D(map,vMapUv,-.8);')
      .replace('#include <roughnessmap_fragment>', `
        vec4 rv=texture2D(relevo,vMapUv); vec4 fb=texture2D(fibraT,vMapUv*rep);
        float metal=rv.b, liso=${nome === 'pessoas' ? 'min(1.,rv.b*2.)' : 'rv.b'};
        ${foil !== null ? 'diffuseColor.rgb=mix(diffuseColor.rgb,corFoil,metal);' : ''}
        diffuseColor.rgb*=1.+(fb.b-.5)*fibra*.35*(1.-liso);
        float roughnessFactor=mix(rPapel,rFoil,liso);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nmaterial.specularColor*=mix(${brilho.toFixed(2)},1.,metal);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
      .replace('#include <normal_fragment_maps>', `
        vec2 inc=(rv.xy*255.-128.)/127.;
        inc+=(fb.xy*2.-1.)*fibra*(1.-liso*.96);
        normal=normalize(base(-vViewPosition,normal,vMapUv)*vec3(inc,sqrt(max(.04,1.-dot(inc,inc)))));`);
  };
  m.customProgramCacheKey = () => `${nome === 'pessoas'}|${brilho}|${foil !== null}|${cor !== null}|${nome === 'forro'}`;
  return m;
}

/* ---------- cartão ---------- */
const cartao = new THREE.Group();           // gira com o arrasto
const livro = new THREE.Group();            // origem na dobra
const capa = new THREE.Group();             // folha que abre
cartao.add(livro); livro.add(capa); cena.add(cartao);
capa.position.z = ESP / 2 + 0.01;
let geoCapa, pessoas, sombraP, pingente, saia;

function folha(frente, verso, giraVerso) {
  const g = new THREE.BoxGeometry(L, A, ESP, 1, SEG, 1);
  g.translate(0, -A / 2, 0);
  if (giraVerso) {                          // o verso da capa é lido depois de virar para cima
    const uv = g.attributes.uv, n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) if (n.getZ(i) < -0.5) uv.setXY(i, 1 - uv.getX(i), 1 - uv.getY(i));
  }
  const borda = new THREE.MeshStandardMaterial({ color: 0xe9dccb, roughness: 0.9 });
  const m = new THREE.Mesh(g, [borda, borda, borda, borda, frente, verso]);
  m.castShadow = m.receiveShadow = true;
  return m;
}

let flex = 0, flexAplicado = 0, posBase;
function dobraPapel() {                     // o papel arqueia enquanto se move
  if (Math.abs(flex - flexAplicado) < 1e-4) return;
  flexAplicado = flex;
  const p = geoCapa.attributes.position, n = geoCapa.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const y = posBase[i * 3 + 1], z = posBase[i * 3 + 2], s = y / A;
    p.setZ(i, z + flex * s * s);
    if (Math.abs(n.getZ(i)) > 0.3) {
      const d = 2 * flex * s / A, k = Math.sign(n.getZ(i)) / Math.hypot(1, d);
      n.setXYZ(i, 0, -d * k, k);
    }
  }
  p.needsUpdate = n.needsUpdate = true;
}

function fazPingente() {
  const fio = new THREE.MeshStandardMaterial({ color: 0xf0b860, metalness: 0.92, roughness: 0.3 });
  const g = new THREE.Group();
  const cabeca = new THREE.Mesh(new THREE.LatheGeometry(
    [[0.02, 0.02], [0.1, 0], [0.14, -0.06], [0.145, -0.2], [0.12, -0.27], [0.15, -0.3], [0.15, -0.37], [0.12, -0.4], [0.13, -0.46]]
      .map(p => new THREE.Vector2(...p)).reverse(), 28), fio);
  g.add(cabeca);
  for (const y of [-0.24, -0.335, -0.42]) {
    const a = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.018, 8, 28), fio);
    a.rotation.x = Math.PI / 2; a.position.y = y; g.add(a);
  }
  saia = new THREE.Group(); saia.position.y = -0.42;
  const n = 64, geo = new THREE.CylinderGeometry(0.0105, 0.014, 1, 6, 1); geo.translate(0, -0.5, 0);
  const fios = new THREE.InstancedMesh(geo, fio, n), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const t = i * 2.39996, r = Math.sqrt((i + 0.5) / n);
    o.position.set(Math.cos(t) * r * 0.12, 0, Math.sin(t) * r * 0.12);
    o.rotation.set(-Math.sin(t) * r * 0.09, 0, Math.cos(t) * r * 0.105);
    o.scale.set(1, 1.82 + Math.sin(i * 7.3) * 0.035, 1); o.updateMatrix(); fios.setMatrixAt(i, o.matrix);
  }
  fios.frustumCulled = false; saia.add(fios); g.add(saia);
  g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  g.position.set((937 / 990 - 0.5) * L, (0.5 - 519 / 700) * A, 0);
  return g;
}

const dentro = new THREE.Group();           // face de dentro da capa, já na orientação de leitura
dentro.rotation.x = Math.PI; dentro.position.set(0, -A / 2, -ESP / 2);

function monta() {
  const M = {
    capa: papel('capa', { foil: 0xa8a4a2, rFoil: 0.17, fibra: 0.26 }), solenidades: papel('solenidades', { rFoil: 0.17, fibra: 0.26 }),
    ricardo: papel('ricardo', { rFoil: 0.17, fibra: 0.14, rPapel: 0.8 }),
    // foto da turma em papel brilhante, colada no cartão
    turma: papel('turma', { relevo: 'neutro', rPapel: 0.25, fibra: 0.015, brilho: 1.5 }),
    pessoas: papel('pessoas', { transparent: true, rFoil: 0.24, rPapel: 0.62, fibra: 0, alphaTest: 0.02 })
  };
  const f = folha(M.capa, M.solenidades, true);
  geoCapa = f.geometry; posBase = geoCapa.attributes.position.array.slice();
  capa.add(f, dentro);
  const b = folha(M.ricardo, M.turma, false);
  b.position.z = -ESP / 2; livro.add(b);

  const plano = new THREE.PlaneGeometry(L, A);
  sombraP = new THREE.Mesh(plano, new THREE.MeshBasicMaterial({
    color: 0x2a1210, alphaMap: T.sombra, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  pessoas = new THREE.Mesh(plano, M.pessoas);
  pessoas.receiveShadow = true; pessoas.renderOrder = 2; sombraP.renderOrder = 1;
  sombraP.position.set(0, -A / 2, 0.006); pessoas.position.set(0, -A / 2, 0.012);
  livro.add(sombraP, pessoas);
  pingente = fazPingente(); dentro.add(pingente); montaTira(M, plano);
}

/* ---------- envelope ---------- */
const envelope = new THREE.Group(), aba = new THREE.Group(); let lombo, sombraAba;
cena.add(envelope); envelope.add(aba); aba.position.y = EA / 2;
function forma(pts, raio) {                  // polígono com cantos arredondados
  const s = new THREE.Shape(), n = pts.length, v = i => new THREE.Vector2(...pts[(i + n) % n]);
  for (let i = 0; i < n; i++) {
    const r = pts[i][2] ?? raio, a = v(i - 1).sub(v(i)).normalize().multiplyScalar(r).add(v(i)), b = v(i + 1).sub(v(i)).normalize().multiplyScalar(r).add(v(i));
    i ? s.lineTo(a.x, a.y) : s.moveTo(a.x, a.y); s.quadraticCurveTo(v(i).x, v(i).y, b.x, b.y);
  }
  s.closePath(); return s;
}
function uvEnvelope(g, dy = 0) {
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / EL + 0.5, (p.getY(i) + dy) / EA + 0.5);
  return g;
}
// papel de verdade não é reto: nas dobras as folhas se juntam, no meio o cartão estufa e a superfície ondula de leve
const MEIO = -0.09;
function relevoPapel(x, y, z, naAba) {
  const X = EL / 2, Y = EA / 2, borda = (d, r) => Math.sin(clamp(d / r, 0, 1) * Math.PI / 2);
  const h = 0.3 + 0.7 * borda(X - Math.abs(x), 0.9) * borda(Y - Math.abs(y), 0.65), b = (1 - clamp(x / X, -1, 1) ** 2) * (1 - clamp(y / Y, -1, 1) ** 2);
  const onda = 0.016 * Math.sin(0.55 * x + 1.1) * Math.sin(0.62 * y + 0.4) + 0.008 * Math.sin(1.25 * x - 0.9 * y);
  const t = naAba ? clamp((Y - y) / ALT, 0, 1) : 0;
  return MEIO + (z - MEIO) * h + (z > MEIO ? 0.1 : -0.08) * b + onda * Math.sqrt(b) + 0.075 * t ** 3;
}
function molda(geo, z, naAba = false) {   // subdivide a folha e dá a ela a forma do papel, com as normais certas
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, dy = naAba ? EA / 2 : 0;
  const grupos = g.groups.length ? g.groups : [{ start: 0, count: P.count, materialIndex: 0 }], sai = new THREE.BufferGeometry(), pos = [], nor = [], uvs = [];
  const meio = (a, b) => a.map((v, i) => (v + b[i]) / 2), longe = (a, b) => {   // malha fina junto às dobras, onde o papel curva
    const m = Math.min(EL / 2 - Math.abs(a[0] + b[0]) / 2, EA / 2 - Math.abs(a[1] + b[1]) / 2), l = Math.hypot(a[0] - b[0], a[1] - b[1]); return l > Math.max(0.24, Math.min(0.9, (m - l / 2) * 0.7));
  };
  for (const q of grupos) {
    const de = pos.length / 3, pilha = [];
    for (let i = q.start; i < q.start + q.count; i += 3) pilha.push([0, 1, 2].map(k => [P.getX(i + k), P.getY(i + k) + dy, P.getZ(i + k) + z, N.getX(i + k), N.getY(i + k), N.getZ(i + k), U.getX(i + k), U.getY(i + k)]));
    while (pilha.length) {
      let [a, b, c] = pilha.pop(); const f = [longe(a, b), longe(b, c), longe(c, a)], n = f[0] + f[1] + f[2];
      if (n === 3) { const x = meio(a, b), y = meio(b, c), w = meio(c, a); pilha.push([a, x, w], [x, b, y], [w, y, c], [x, y, w]); continue; }
      if (n) {
        while (!(f[0] && (n === 1 || f[1]))) { [a, b, c] = [b, c, a]; f.push(f.shift()); }
        const x = meio(a, b); if (n === 1) pilha.push([a, x, c], [x, b, c]); else { const y = meio(b, c); pilha.push([x, b, y], [a, x, y], [a, y, c]); }
        continue;
      }
      for (const [x, y, w, nx, ny, nz, u, v] of [a, b, c]) {
        const e = 0.01, F = (p, q, r) => relevoPapel(p, q, r, naAba), fz = Math.max(0.05, (F(x, y, w + e) - F(x, y, w)) / e);
        const m = nz / fz, mx = nx - (F(x + e, y, w) - F(x - e, y, w)) / (2 * e) * m, my = ny - (F(x, y + e, w) - F(x, y - e, w)) / (2 * e) * m, l = Math.hypot(mx, my, m) || 1;
        pos.push(x, y - dy, F(x, y, w)); nor.push(mx / l, my / l, m / l); uvs.push(u, v);
      }
    }
    sai.addGroup(de, pos.length / 3 - de, q.materialIndex);
  }
  sai.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sai.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); sai.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (naAba) sai.translate(0, 0, -EIXO); return sai;
}
const EIXO = MEIO + 0.19 * 0.3, COSTAS = MEIO - 0.05 * 0.3;     // altura da dobra de cima e das costas, na borda
function montaEnvelope() {
  const neutro = T.neutro = new THREE.DataTexture(new Uint8Array([128, 128, 0, 255]), 1, 1); neutro.needsUpdate = true;
  const oliva = papel('capa', { cor: OLIVA, relevo: 'neutro', fibra: 0.24 });
  const quina = new THREE.MeshStandardMaterial({ color: 0x74764c, roughness: 0.9 });
  const forro = lado => papel('forro', { side: lado, relevo: 'neutro', fibra: 0.1, rPapel: 0.8 });
  const poe = (pai, geo, mat) => { const m = new THREE.Mesh(geo, Array.isArray(mat) || !geo.groups.length ? mat : [mat]); m.castShadow = m.receiveShadow = true; pai.add(m); return m; };
  const x = EL / 2, y = EA / 2, corte = (pts, r, bisel, dy = 0) => uvEnvelope(new THREE.ExtrudeGeometry(forma(pts, r), { depth: 0.014, bevelEnabled: true, bevelSize: bisel, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 16 }), dy);
  // costas e forro de dentro
  const c0 = uvEnvelope(new THREE.PlaneGeometry(EL, EA)).rotateY(Math.PI); poe(envelope, molda(c0, -0.14), papel('capa', { cor: OLIVA, foil: FOIL, rFoil: 0.17, fibra: 0.24 }));
  const M = 0.74, dentroG = new THREE.PlaneGeometry(EL - 2 * M, EA - 0.1); uvForro(dentroG, false); poe(envelope, molda(dentroG, -0.118), forro(THREE.FrontSide)).castShadow = false;
  const c1 = uvEnvelope(new THREE.PlaneGeometry(EL, EA)); poe(envelope, molda(c1, -0.124), oliva);
  // abas laterais e de baixo formam o bolso
  for (const s of [-1, 1]) poe(envelope, molda(corte([[s * x, y, 0.1], [s * 3.6, y - 6.3, 0.35], [s * 3.2, -3, 0.35], [s * x, -y, 0.1]], 0.1, 0.012), 0.05), [oliva, quina]);
  poe(envelope, molda(corte([[-x, -y, 0.1], [x, -y, 0.1], [x, -y + 3.3, 0.1], [4.1, y - 6.3, 1.1], [-4.1, y - 6.3, 1.1], [-x, -y + 3.3, 0.1]], 0.1, 0.012), 0.072), [oliva, quina]);
  // dobras arredondadas que fecham as laterais e o fundo; a de cima acompanha a aba
  const dobra = (comp, giro, px, py, ate) => {
    const g = new THREE.CylinderGeometry(1, 1, comp, 14, 1, true, 0, Math.PI), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.2 + p.getZ(i) * 0.004, p.getY(i) / EA + 0.5);
    const m = poe(envelope, g, oliva); m.rotation.z = giro; m.position.set(px, py, (COSTAS + ate) / 2); m.scale.set(0.035, 1, (ate - COSTAS) / 2); return m;
  };
  const f = MEIO + 0.182 * 0.3; dobra(EA, 0, x, 0, f); dobra(EA, Math.PI, -x, 0, f); dobra(EL, -Math.PI / 2, 0, -y, f); lombo = dobra(EL, Math.PI / 2, 0, y, EIXO);
  // aba de cima, com o medalhão
  const pontos = d => [[-x + d, 0, 0.05], [x - d, 0, 0.05], [x - d, -3.1, 0.7], [0, -ALT + d * 1.35, 1.9], [-x + d, -3.1, 0.7]];
  poe(aba, molda(corte(pontos(0), 0.1, 0.018, y), 0.098, true), [oliva, quina]);
  // sombra de contato: é ela que desenha o V
  const c = document.createElement('canvas'), k = 1024 / EL; c.width = 1024; c.height = Math.round(EA * k); const x2 = c.getContext('2d'), contorno = forma(pontos(0), 0.1).getPoints(16);
  x2.shadowColor = '#000'; x2.shadowOffsetX = 3000;
  for (const [borra, desce, forca] of [[30, 12, 0.5], [7, 3, 0.6]]) {
    x2.shadowBlur = borra; x2.shadowOffsetY = desce; x2.globalAlpha = forca; x2.beginPath();
    contorno.forEach((p, n) => x2[n ? 'lineTo' : 'moveTo']((p.x + x) * k - 3000, -p.y * k)); x2.closePath(); x2.fill();
  }
  x2.shadowColor = 'transparent'; x2.globalAlpha = 1; x2.globalCompositeOperation = 'destination-out'; x2.beginPath();   // embaixo da aba não precisa de sombra
  contorno.forEach((p, n) => x2[n ? 'lineTo' : 'moveTo']((p.x * 1.02 + x) * k, (-p.y - 0.06) * k)); x2.closePath(); x2.fill();
  sombraAba = poe(envelope, molda(new THREE.PlaneGeometry(EL, EA), 0.0925), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2 }));
  sombraAba.castShadow = sombraAba.receiveShadow = false; sombraAba.renderOrder = 1;
  const gf = new THREE.ShapeGeometry(forma(pontos(M), 0.1), 16); uvForro(gf, true); poe(aba, molda(gf, 0.088, true), forro(THREE.BackSide)).castShadow = false;
  const h = 7, mg = new THREE.PlaneGeometry(h * 1314 / 1736, h); mg.translate(0, -5.25, 0);
  const med = poe(aba, molda(mg, 0.122, true), papel('emblema', { transparent: true, foil: FOIL, rFoil: 0.27, fibra: 0.2, rep: [1.77, 2.35] })); med.castShadow = false; med.renderOrder = 2;
}
function uvForro(g, aba) {                    // uma pintura só: aba aberta em cima, fundo do envelope embaixo
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / EL + 0.5, (aba ? EA - p.getY(i) : p.getY(i) + EA / 2) / (EA + ALT));
}

/* ---------- tela cheia: as quatro páginas em uma tira contínua ---------- */
const tira = new THREE.Group(); tira.visible = false; cena.add(tira);
let pagSol;
const vincos = [];
function montaTira(M, plano) {
  ['capa', 'solenidades', 'ricardo', 'turma'].forEach((n, i) => {
    const p = new THREE.Mesh(plano, M[n]); p.position.y = -A * (i + 0.5); p.receiveShadow = true; tira.add(p);
    if (n === 'solenidades') pagSol = p;
    if (n === 'ricardo') { const g = new THREE.Mesh(plano, M.pessoas), s = new THREE.Mesh(plano, sombraP.material); g.receiveShadow = true; s.position.z = 0.006; g.position.z = 0.432; s.renderOrder = 1; g.renderOrder = 2; p.add(s, g); }
  });
  // vinco entre as páginas: a mesma sombra suave de uma dobra de papel
  const c = document.createElement('canvas'); c.width = 1; c.height = 64; const x = c.getContext('2d'), d = x.createLinearGradient(0, 0, 0, 64);
  [[0, 0], [0.38, 0.1], [0.5, 0.42], [0.53, 0.12], [1, 0]].forEach(([k, a]) => d.addColorStop(k, `rgba(38,10,14,${a})`)); x.fillStyle = d; x.fillRect(0, 0, 1, 64);
  const m = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }); m.map.colorSpace = THREE.SRGBColorSpace;
  for (const i of [1, 2, 3]) { const v = new THREE.Mesh(new THREE.PlaneGeometry(L, 1.5), m); v.position.set(0, -A * i, 0.02); v.renderOrder = 3; tira.add(v); vincos.push(v); }
}
const V = { on: false, z: 1, zA: 1, x: 0, y: 0, xA: 0, yA: 0, vx: 0, vy: 0, toque: 0 };
const meiaTela = z => { const w = L / 2 / z; return [w, w * innerHeight / innerWidth]; };
const zMin = () => Math.max(1.002, innerHeight / innerWidth * L / (4 * A));   // a página sempre cobre a tela
function seguraTela(x, y, z) {                   // o fundo nunca aparece: nem antes da primeira página, nem depois da última
  const [w, h] = meiaTela(z), fx = Math.max(0, L / 2 - w), fy = Math.max(0, 2 * A - h - 0.02); return [clamp(x, -fx, fx), clamp(y, -2 * A - fy, -2 * A + fy)];
}
function prende() { [V.xA, V.yA] = seguraTela(V.xA, V.yA, V.zA); }
function primeira() {                        // abre na capa, centralizada
  V.zA = V.z = zMin(); V.xA = V.vx = V.vy = 0; V.yA = -A / 2; V.mexeu = false; prende(); V.x = V.xA; V.y = V.yA;
}
function zoomTela(x, y, f) {
  const [w0, h0] = meiaTela(V.zA), z = clamp(V.zA * f, zMin(), 6), [w, h] = meiaTela(z); V.mexeu = true;
  V.xA += x * (w0 - w); V.yA += y * (h0 - h); V.zA = z; prende(); acorda();
}
function rola(dx, dy) {                      // em pixels da tela
  const [w, h] = meiaTela(V.zA); V.mexeu = true; V.xA += dx * 2 * w / innerWidth; V.yA -= dy * 2 * h / innerHeight; prende(); acorda();
  if (Math.abs(dy) > 1) document.body.classList.toggle('lendo', dy > 0 && V.yA > -4 * A + h + 1);
}
const pausa = ms => new Promise(r => setTimeout(r, ms));
async function telaCheia(v) {
  if (V.on === v) return;
  V.on = v; document.body.classList.toggle('tela', v); document.body.classList.remove('lendo');
  $('tela').title = v ? 'Fechar tela cheia' : 'Tela cheia'; $('tela').setAttribute('aria-label', $('tela').title);
  canvas.setAttribute('aria-label', v ? 'Convite em tela cheia. Setas rolam as páginas, mais e menos aproximam, Esc fecha.' : ROTULO);
  if (v) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  canvas.style.opacity = 0; await pausa(calmo ? 0 : 230); if (V.on !== v) return;
  dedos.clear(); modo = null; segurando = false;
  tira.visible = v; cartao.visible = !v; (v ? pagSol : dentro).add(pingente);
  if (v) primeira();
  acorda(3); await pausa(60); canvas.style.opacity = 1; canvas.focus({ preventScroll: true });
}
const ROTULO = canvas.getAttribute('aria-label');
$('tela').onclick = () => telaCheia(!V.on);
// impressão: a mesma folha A4 do convite de papel. Fora: turma (de cabeça para baixo) e capa. Dentro: solenidades e mensagem.
let folhasA4 = null, pdfPronto = null;
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), NOMEPDF = 'Convite de formatura - Ricardo.pdf';
const emBlob = c => new Promise((ok, erro) => c.toBlob(b => b ? ok(b) : erro(new Error('sem imagem')), 'image/jpeg', 0.95));
async function preparaFolhas() {
  const w = toque ? 2480 : 3508, h = Math.round(w * A / L), guarda = { ...V }, luz = [lx, ly], pr = renderer.getPixelRatio(), rolo = [ang, angS];   // 300 dpi no celular, 424 no computador
  const f = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = w; c.height = 2 * h; return c; }), x = f.map(c => c.getContext('2d'));
  try {
    renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = L / A; vincos.forEach(v => { v.visible = false; }); lx = ly = ang = angS = 0; V.x = 0; V.z = L / A * innerHeight / innerWidth;
    [[0, 0, h], [1, 1, 0], [2, 1, h], [3, 0, 0]].forEach(([pag, folha, y]) => {
      V.y = -A * (pag + 0.5); desenha(); const c = x[folha]; c.save();
      if (pag === 3) { c.translate(w, h); c.rotate(Math.PI); }                            // a contracapa fica de cabeça para baixo, para dar certo depois de dobrar
      c.drawImage(canvas, 0, y, w, h); c.restore();
    });
  } finally { Object.assign(V, guarda); [lx, ly] = luz; [ang, angS] = rolo; vincos.forEach(v => { v.visible = true; }); renderer.setPixelRatio(pr); mede(); desenha(); }
  const jpg = []; for (const c of f) { jpg.push(await emBlob(c)); c.width = c.height = 0; }
  const im = jpg.map(b => { const i = new Image(); i.alt = ''; i.src = URL.createObjectURL(b); return i; }); await Promise.all(im.map(i => i.decode())); $('folhas').replaceChildren(...im);
  return await montaPDF(jpg, w, 2 * h);
}
async function montaPDF(jpg, w, h) {         // PDF de duas páginas A4 que já pede à impressora escala 100% e frente e verso na borda curta
  const partes = [], pos = [], txt = t => new TextEncoder().encode(t); let n = 0; const poe = p => { partes.push(p); n += p.byteLength ?? p.size; }, obj = (i, t) => { pos[i] = n; poe(txt(`${i} 0 obj\n${t}\nendobj\n`)); };
  const utf = t => '<FEFF' + [...t].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('') + '>', LG = 595.276, AL = 841.89;
  poe(txt('%PDF-1.7\n')); poe(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, '<</Type/Catalog/Pages 2 0 R/Lang(pt-BR)/ViewerPreferences<</PrintScaling/None/Duplex/DuplexFlipShortEdge/PickTrayByPDFSize true/DisplayDocTitle true>>>>');
  obj(2, `<</Type/Pages/Count ${jpg.length}/Kids[${jpg.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
  jpg.forEach((b, i) => {
    const a = 3 + i * 3, d = `q ${LG} 0 0 ${AL} 0 0 cm /I Do Q`;
    obj(a, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${LG} ${AL}]/Resources<</XObject<</I ${a + 2} 0 R>>>>/Contents ${a + 1} 0 R>>`); obj(a + 1, `<</Length ${d.length}>>\nstream\n${d}\nendstream`);
    pos[a + 2] = n; poe(txt(`${a + 2} 0 obj\n<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${b.size}>>\nstream\n`)); poe(b); poe(txt('\nendstream\nendobj\n'));
  });
  const u = 3 + jpg.length * 3; obj(u, `<</Title${utf('Convite de formatura do Ricardo')}>>`); const x = n;
  poe(txt(`xref\n0 ${u + 1}\n0000000000 65535 f \n${pos.slice(1).map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${u + 1}/Root 1 0 R/Info ${u} 0 R>>\nstartxref\n${x}\n%%EOF\n`));
  return new Blob(partes, { type: 'application/pdf' });
}
const botoesPapel = v => { $('pimprime').disabled = $('psalva').disabled = !v; };
$('imprimir').onclick = () => {
  if (!V.on) return; $('papel').showModal(); if (folhasA4) return;
  botoesPapel(false); setTimeout(() => { folhasA4 = preparaFolhas(); folhasA4.then(p => { pdfPronto = p; botoesPapel(true); }, () => { folhasA4 = null; botoesPapel(true); $('papel').close(); avisa('Não deu para preparar as folhas. Tente de novo.'); }); }, 60);
};
$('pfecha').onclick = () => $('papel').close();
$('papel').addEventListener('click', e => { if (e.target === $('papel')) $('papel').close(); });
$('dicaios').hidden = !iOS;
$('pimprime').onclick = () => {               // o menu continua aberto depois, para salvar o PDF
  if (iOS && pdfPronto) {                    // o Safari do iPhone põe margem e rodapé na página; o PDF sai inteiro
    const arq = new File([pdfPronto], NOMEPDF, { type: 'application/pdf' });
    if (navigator.canShare?.({ files: [arq] })) { navigator.share({ files: [arq] }).catch(() => {}); return; }
  }
  let abriu = false; addEventListener('beforeprint', () => { abriu = true; }, { once: true });
  try { window.print(); } catch (e) { /* bloqueado pela página que hospeda */ }
  setTimeout(() => { if (!abriu) { $('papel').close(); avisa('A impressão está bloqueada aqui. Salve o PDF e imprima por ele.'); } }, 1200);
};
$('psalva').onclick = async () => {
  const pdf = await folhasA4, nome = NOMEPDF; if (!pdf) return;
  const baixa = await window.claude?.use?.('downloads').catch(() => null);
  if (baixa) { try { await baixa.save({ filename: nome, data: pdf }); } catch (e) { /* a pessoa desistiu */ } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(pdf); a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) telaCheia(false); });

/* ---------- estado e gestos ---------- */
const REPOUSO = { giro: -0.3, inc: 0.14 }, LEITURA = { giro: -0.12, inc: -0.1 };
let giro = calmo ? REPOUSO.giro : -1.25, inc = REPOUSO.inc, vG = 0, vI = 0, alvo = { ...REPOUSO };
let aberto = 0, vA = 0, alvoA = 0, segurando = false;
let fora = 0, alvoF = 0;                    // 0 = guardado no envelope, 1 = cartão na mão
let zoom = 1, zAlvo = 1, px = 0, py = 0, pxA = 0, pyA = 0;
let lx = 0, ly = 0, lxA = 0, lyA = 0;       // posição da luz, segue o cursor
let ang = 0, vAng = 0, angS = 0, vAngS = 0; // pingente e franja
let acordado = 0, meiaAlt = 10, meiaLarg = 10;
const acorda = (s = 2.5) => { acordado = Math.max(acordado, performance.now() + s * 1000); };
const usado = () => document.body.classList.add('usado');
const naFrente = () => Math.cos(giro) > 0;

function semZoom() { zAlvo = 1; pxA = pyA = 0; }
function rotulo() {
  $('abrir').textContent = !alvoF ? 'Abrir envelope' : alvoA > 0.5 ? 'Fechar cartão' : 'Abrir cartão';
  $('guardar').hidden = $('info').hidden = $('tela').hidden = !alvoF;
}
function envelopa(v) {                       // tira ou guarda o cartão
  alvoF = v ? 1 : 0; alvoA = 0; const volta = Math.round(giro / (2 * Math.PI)) * 2 * Math.PI;
  alvo = { giro: volta + (v ? -0.16 : REPOUSO.giro), inc: 0.06 }; semZoom(); rotulo(); usado(); acorda(6);
}
function alterna(v = alvoA < 0.5) {
  if (!alvoF) return envelopa(true);
  alvoA = v ? 1 : 0; const volta = Math.round(giro / (2 * Math.PI)) * 2 * Math.PI;
  const p = v ? LEITURA : REPOUSO; alvo = { giro: volta + p.giro, inc: p.inc };
  semZoom(); rotulo(); usado(); acorda(4);
}
function vira() {
  const k = Math.round((giro - REPOUSO.giro) / Math.PI) + 1;
  alvo = { giro: k * Math.PI + (alvoA ? LEITURA.giro : REPOUSO.giro), inc: 0.06 };
  semZoom(); usado(); acorda(4);
}
$('abrir').onclick = () => alterna();
$('virar').onclick = vira;
$('guardar').onclick = () => { envelopa(false); $('abrir').focus({ preventScroll: true }); };

const raio = new THREE.Raycaster(), v2 = new THREE.Vector2();
const ndc = e => v2.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
const acerta = e => { raio.setFromCamera(ndc(e), camera); return raio.intersectObjects([livro, envelope], true)[0]; };
function zoomEm(x, y, f) {                  // aproxima mantendo o ponto sob o dedo
  const z = clamp(zAlvo * f, 1, 5), wx = pxA + x * meiaLarg / zAlvo, wy = pyA + y * meiaAlt / zAlvo;
  pxA = wx - x * meiaLarg / z; pyA = wy - y * meiaAlt / z; zAlvo = z; limita(); usado(); acorda();
}
function limita() {
  const h = A * (0.5 + aberto / 2) + 1;
  pxA = zAlvo <= 1.001 ? 0 : clamp(pxA, -L / 2, L / 2); pyA = zAlvo <= 1.001 ? 0 : clamp(pyA, -h, h);
}

const dedos = new Map(); let modo = null, andou = 0, pinca = 0, naCapa = false;
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId); dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
  acorda();
  if (V.on) { andou = dedos.size > 1 ? 99 : 0; pinca = 0; V.vx = V.vy = 0; return; }
  if (dedos.size === 2) { modo = 'pinca'; pinca = 0; segurando = false; return; }
  andou = 0; const h = acerta(e); naCapa = !!h;
  // a borda solta da capa abre com a mão; o resto do cartão gira
  const noLivro = h && livro.worldToLocal(h.point.clone());
  const borda = h && fora > 0.95 && noLivro.z > -1.5 && naFrente() && zAlvo < 1.2 && (aberto < 0.5 ? noLivro.y < -A * 0.76 : noLivro.y > A * 0.78);
  modo = borda ? 'folha' : zAlvo > 1.2 ? 'mover' : 'girar';
  if (modo === 'folha') segurando = true;
  vG = vI = 0;
});
canvas.addEventListener('pointermove', e => {
  if (!inclinado) { lxA = e.clientX / innerWidth * 2 - 1; lyA = 1 - e.clientY / innerHeight * 2; } acorda();
  const d = dedos.get(e.pointerId); if (!d) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
  andou += Math.hypot(dx, dy);
  if (V.on) {
    if (dedos.size === 2) {
      const [a, b] = [...dedos.values()], dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinca) zoomTela((a.x + b.x) / innerWidth - 1, 1 - (a.y + b.y) / innerHeight, dist / pinca);
      pinca = dist; rola(-dx / 2, -dy / 2);
    } else if (andou >= 6) { const k = 0.35, dtm = Math.max(4, e.timeStamp - (V.te ?? 0)); rola(-dx, -dy); V.vx += (-dx / dtm * 1000 - V.vx) * k; V.vy += (-dy / dtm * 1000 - V.vy) * k; }
    V.te = e.timeStamp; return;
  }
  if (modo === 'pinca' && dedos.size === 2) {
    const [a, b] = [...dedos.values()], dist = Math.hypot(a.x - b.x, a.y - b.y);
    const mx = (a.x + b.x) / innerWidth - 1, my = 1 - (a.y + b.y) / innerHeight;
    if (pinca) zoomEm(mx, my, dist / pinca);
    pinca = dist; pxA -= dx / innerWidth * meiaLarg / zAlvo; pyA += dy / innerHeight * meiaAlt / zAlvo; limita(); return;
  }
  if (andou < 6) return;
  usado();
  if (modo === 'folha') { alvoA = clamp(alvoA - dy / innerHeight * meiaAlt / A * 0.95, 0, 1); }
  else if (modo === 'mover') { pxA -= dx / innerWidth * 2 * meiaLarg / zAlvo; pyA += dy / innerHeight * 2 * meiaAlt / zAlvo; limita(); }
  else if (modo === 'girar') {
    const k = 3.6 / Math.min(innerWidth, 900);
    alvo.giro += dx * k; alvo.inc = clamp(alvo.inc + dy * k, -1.25, 1.25);
  }
});
function solta(e) {
  if (!dedos.delete(e.pointerId)) return;
  if (V.on) {
    pinca = 0; if (dedos.size || andou >= 6 && e.timeStamp - V.te > 60) V.vx = V.vy = 0;
    if (e.type === 'pointerup' && andou < 6) {   // dois toques aproximam ou afastam
      document.body.classList.remove('lendo');
      if (e.timeStamp - V.toque < 330) { zoomTela(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2, V.zA > 1.3 ? 1 / V.zA : 2.4); V.toque = 0; } else V.toque = e.timeStamp;
    }
    acorda(2); return;
  }
  if (dedos.size) { modo = null; return; }
  if (segurando) {
    segurando = false;
    if (andou >= 6) { const v = alvoA + vA * 0.12 > 0.5; alterna(v); }
  }
  if (e.type === 'pointerup' && andou < 6 && naCapa && modo !== 'pinca' && modo !== null) alterna();
  modo = null; acorda(3);
}
canvas.addEventListener('pointerup', solta); canvas.addEventListener('pointercancel', solta);
addEventListener('wheel', e => {               // na janela toda: os botões não travam a rolagem
  if (document.querySelector('dialog[open]')) return;
  e.preventDefault(); const n = ndc(e);
  if (V.on) { V.vx = V.vy = 0; const u = e.deltaMode ? 30 : 1; return e.ctrlKey || e.metaKey ? zoomTela(n.x, n.y, Math.exp(-e.deltaY * u * 0.01)) : rola(e.deltaX * u, e.deltaY * u); }
  zoomEm(n.x, n.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022)));
}, { passive: false });
canvas.addEventListener('keydown', e => {
  if (V.on) {
    const p = innerHeight * 0.8, r = { ArrowDown: [0, 90], ArrowUp: [0, -90], ArrowLeft: [-90, 0], ArrowRight: [90, 0], PageDown: [0, p], ' ': [0, p], PageUp: [0, -p], Home: [0, -1e5], End: [0, 1e5] }[e.key];
    if (r) rola(...r); else if (/^[+=-]$/.test(e.key)) zoomTela(0, 0, e.key === '-' ? 0.8 : 1.25); else return;
    return e.preventDefault();
  }
  const k = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.2], ArrowDown: [0, 0.2] }[e.key];
  if (k) { alvo.giro += k[0]; alvo.inc = clamp(alvo.inc + k[1], -1.25, 1.25); usado(); }
  else if (e.key === 'Enter' || e.key === ' ') alterna();
  else if (e.key === '+' || e.key === '=') zoomEm(0, 0, 1.25);
  else if (e.key === '-') zoomEm(0, 0, 0.8);
  else return;
  e.preventDefault(); acorda(3);
});
addEventListener('keydown', e => { if (e.key === 'Escape' && V.on && !document.querySelector('dialog[open]')) telaCheia(false); });
// inclinação do aparelho: a luz corre pelo ouro e pelo brilho das fotos conforme a mão
let inclinado = false, b0 = null, g0 = null;
function inclinacao(e) {
  if (e.gamma == null || e.beta == null || calmo) return;
  const a = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180, dif = (x, y) => ((x - y + 540) % 360) - 180;
  if (Math.abs(e.beta) > 80 && b0 !== null) { g0 = e.gamma; }               // aparelho em pé: gama salta, então recomeça dali
  b0 ??= e.beta; g0 ??= e.gamma; const b = dif(e.beta, b0), g = dif(e.gamma, g0);
  const forte = V.on, vol = forte ? 0.002 : 0.004, div = forte ? 11 : 22, max = forte ? 1.9 : 1.6;   // resposta forte só em tela cheia
  b0 += b * vol; g0 += g * vol;                                        // volta devagar ao centro na posição em que a pessoa segura
  inclinado = true; lxA = clamp((g * Math.cos(a) + b * Math.sin(a)) / div, -max, max); lyA = clamp((b * Math.cos(a) - g * Math.sin(a)) / div, -max, max); acorda(0.5);
}
addEventListener('deviceorientation', inclinacao);
addEventListener('click', async () => {      // o iPhone (e a página do Claude) pedem licença no primeiro toque
  if (calmo || !toque) return;
  try { await window.DeviceOrientationEvent?.requestPermission?.(); } catch { /* sem licença, a luz segue o dedo */ }
  try { if (window.claude?.use) await (await window.claude.use('permissions'))?.request(['motion']); } catch { /* idem */ }
}, { once: true });

/* ---------- botões de vidro: a borda curva desvia a imagem de trás, como uma lente ---------- */
function lente(el) {                         // mapa de desvio do tamanho exato do botão ou do pop-up
  const folha = el.tagName === 'DIALOG', w = el.offsetWidth, h = el.offsetHeight, id = 'lente-' + (el.id || 'grupo'); if (!w || el.dataset.lente === w + 'x' + h) return;
  el.dataset.lente = w + 'x' + h;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h), r = Math.min(h / 2, folha ? 38 : 32), faixa = folha ? 30 : Math.min(r, 17);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) {
    const px = i + 0.5 - w / 2, py = j + 0.5 - h / 2, qx = Math.max(0, Math.abs(px) - w / 2 + r), qy = Math.max(0, Math.abs(py) - h / 2 + r), d = Math.hypot(qx, qy) || 1;
    const f = clamp(1 - (r - d) / faixa, 0, 1) ** 2.2;
    im.data[k] = 128 - 127 * f * Math.sign(px) * qx / d; im.data[k + 1] = 128 - 127 * f * Math.sign(py) * qy / d; im.data[k + 2] = 128; im.data[k + 3] = 255;
  }
  x.putImageData(im, 0, 0); document.getElementById(id)?.remove();
  $('lentes').insertAdjacentHTML('beforeend', `<filter id="${id}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}" color-interpolation-filters="sRGB"><feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" result="m"/><feGaussianBlur in="SourceGraphic" stdDeviation="${folha ? 9 : 3.2}" result="b"/><feDisplacementMap in="b" in2="m" scale="${folha ? 110 : 46}" xChannelSelector="R" yChannelSelector="G"/></filter>`);
  el.style.backdropFilter = `url(#${id}) ${folha ? 'contrast(.5) brightness(1.32) saturate(1.5)' : 'saturate(1.7) brightness(1.06)'}`;
}
if (navigator.userAgentData?.brands.some(b => /Chromium/.test(b.brand))) {   // só o Chrome e parentes refratam; os outros ficam com o vidro fosco
  const ro = new ResizeObserver(es => es.forEach(e => lente(e.target))); document.querySelectorAll('.barra .vidro, #tela, #imprimir, dialog').forEach(e => ro.observe(e));
}

/* ---------- presença e endereço ---------- */
let sumiu;
function avisa(t) { const a = $('aviso'); a.textContent = t; a.classList.add('ver'); clearTimeout(sumiu); sumiu = setTimeout(() => a.classList.remove('ver'), 3200); }
async function copia(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch {
    const c = document.createElement('textarea'); c.value = t; c.style.cssText = 'position:fixed;opacity:0'; document.body.append(c); c.select();
    const ok = document.execCommand('copy'); c.remove(); return ok;
  }
}
$('endereco').hidden = !ENDERECO;
if (ENDERECO) {
  const [nome] = ENDERECO.split(','), rua = ENDERECO.slice(nome.length + 2), [lat, lon] = PONTO.split(','), e = encodeURIComponent;
  $('lnome').textContent = nome; $('lrua').textContent = rua;
  $('gmaps').href = `https://www.google.com/maps/search/?api=1&query=${e(ENDERECO)}`;
  $('waze').href = `https://waze.com/ul?ll=${lat},${lon}&navigate=yes`;
  $('apple').href = `https://maps.apple.com/?ll=${lat},${lon}&q=${e(nome)}`;
  $('uber').href = `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=${lat}&dropoff[longitude]=${lon}&dropoff[nickname]=${e(nome)}&dropoff[formatted_address]=${e(rua)}`;
}
$('endereco').onclick = () => $('lugar').showModal();
$('lfecha').onclick = () => $('lugar').close();
$('lugar').addEventListener('click', e => { if (e.target === $('lugar') || e.target.closest('a')) $('lugar').close(); });
$('copiar').onclick = async () => { const ok = await copia(ENDERECO); $('lugar').close(); avisa(ok ? 'Endereço copiado' : ENDERECO); };
const ficha = $('ficha');
$('confirmar').onclick = () => { $('pronto').hidden = true; $('presenca').showModal(); };
document.querySelectorAll('.rola').forEach(e => e.addEventListener('scroll', () => e.classList.toggle('desceu', e.scrollTop > 6), { passive: true }));   // o conteúdo se dissolve antes de chegar ao X
$('cancelar').onclick = () => $('presenca').close();
$('presenca').addEventListener('click', e => { if (e.target === $('presenca')) $('presenca').close(); });
// um campo de nome completo para cada pessoa que vai junto; o que já foi escrito fica guardado ao mudar a quantidade
const camposNome = [];
function acompanhantes() {
  const vai = ficha.vai.value === 'sim', n = vai ? +ficha.pessoas.value - 1 : 0, lugar = $('juntos'); $('quantos').hidden = !vai;
  while (camposNome.length < n) {
    const i = camposNome.length + 2, d = document.createElement('div'), l = document.createElement('label'), c = document.createElement('input');
    l.htmlFor = c.id = c.name = `nome${i}`; l.textContent = `Nome completo da ${i}ª pessoa`; c.type = 'text'; c.maxLength = 80; c.autocomplete = 'off'; c.setAttribute('autocapitalize', 'words');
    d.append(l, c); lugar.append(d); camposNome.push(c);
  }
  camposNome.forEach((c, i) => { c.disabled = i >= n; c.required = i < n; c.parentNode.hidden = i >= n; }); lugar.hidden = !n;
}
ficha.addEventListener('change', acompanhantes);
// toda palavra do nome começa com maiúscula, sem atrapalhar o teclado nem mover o cursor
const maiusculas = t => t.replace(/(^|[\s'’-])(\p{Ll})/gu, (_, a, b) => a + b.toLocaleUpperCase('pt-BR'));
const ajeita = c => { const v = maiusculas(c.value); if (v === c.value) return; const [i, f] = [c.selectionStart, c.selectionEnd]; c.value = v; if (document.activeElement === c) c.setSelectionRange(i, f); };
const ehNome = c => c === ficha.nome || camposNome.includes(c);
ficha.addEventListener('input', e => { e.target.setCustomValidity?.(''); if (ehNome(e.target) && !e.isComposing) ajeita(e.target); });
for (const t of ['compositionend', 'focusout']) ficha.addEventListener(t, e => { if (ehNome(e.target)) ajeita(e.target); });
const limpo = c => maiusculas(c.value.trim().replace(/\s+/g, ' '));
const completo = c => { const ok = limpo(c).split(' ').filter(p => /\p{L}{2}/u.test(p)).length > 1; c.setCustomValidity(ok ? '' : 'Escreva o nome e o sobrenome.'); if (!ok) c.reportValidity(); return ok; };
// além do WhatsApp, a resposta entra na lista do Ricardo. Só o link dos convidados grava; sem internet, tenta de novo quando a página voltar
const LISTA = 'https://mmnemhazydtdqnudiyjz.supabase.co/rest/v1/rpc/confirmar', CHAVE = 'sb_publishable_4y7EYuOWOgv2DfMn5wt2Fg_54gFai8Q';   // chave pública: só envia, não lê
const gaveta = { le: k => { try { return localStorage.getItem(k); } catch { return null; } }, poe: (k, v) => { try { localStorage.setItem(k, v); } catch { /* navegação privada */ } } };
let fila = {}, mandando = false; try { fila = JSON.parse(gaveta.le('convite-fila')) || {}; } catch { /* começa vazia */ }
async function mandaLista() {
  if (mandando) return; mandando = true;
  for (const k of Object.keys(fila)) {
    const corpo = JSON.stringify(fila[k]);
    try {
      const r = await fetch(LISTA, { method: 'POST', keepalive: true, headers: { apikey: CHAVE, 'Content-Type': 'application/json' }, body: corpo });
      if ((r.ok || r.status === 400) && JSON.stringify(fila[k]) === corpo) { delete fila[k]; gaveta.poe('convite-fila', JSON.stringify(fila)); }
    } catch { break; }
  }
  mandando = false;
}
function guardaLista(nome, vai, acompanhantes, recado) {
  if (!location.hostname.endsWith('.github.io')) return;
  let id = gaveta.le('convite-id'); if (!id) gaveta.poe('convite-id', id = crypto.randomUUID());
  fila[nome.toLowerCase()] = { p_aparelho: id, p_nome: nome, p_vai: vai, p_acompanhantes: acompanhantes, p_recado: recado }; gaveta.poe('convite-fila', JSON.stringify(fila)); mandaLista();
}
if (Object.keys(fila).length) mandaLista();
for (const t of ['online', 'pageshow', 'visibilitychange']) (t === 'visibilitychange' ? document : window).addEventListener(t, () => { if (!document.hidden && Object.keys(fila).length) mandaLista(); });
ficha.addEventListener('submit', e => {
  e.preventDefault(); const vai = ficha.vai.value === 'sim', rec = ficha.recado.value.trim(), nome = limpo(ficha.nome), junto = camposNome.filter(c => !c.disabled);
  if (![ficha.nome, ...junto].every(completo)) return;
  // *negrito*, _itálico_ e > citação são a formatação do próprio WhatsApp; a primeira linha já conta tudo na notificação
  const puro = t => t.replace(/[*_~`]/g, ''), gente = [nome, ...junto.map(limpo)].map(puro), n = gente.length;
  const m = [
    vai ? `🎓 *Presença confirmada: ${n} ${n > 1 ? 'pessoas' : 'pessoa'}*` : '🎓 *Não vou poder ir*',
    `Oi, Ricardo! Aqui é *${gente[0]}*.\n${vai ? 'Confirmo minha presença na sua colação de grau.' : 'Infelizmente, não vou conseguir ir à sua colação de grau, em 17 de março de 2027.'}`,
    vai && `📅 17 de março de 2027, às 19h\n📍 ${ENDERECO.split(',')[0]}`,
    n > 1 && `*Quem vai*\n${gente.map((p, k) => `${k + 1}. ${p}`).join('\n')}`,
    rec && `💌 *Recado*\n${rec.split('\n').map(l => l.trim()).filter(Boolean).map(l => `> ${l}`).join('\n')}`
  ].filter(Boolean).join('\n\n');
  guardaLista(nome, vai, vai ? junto.map(limpo) : [], rec);
  const url = `https://wa.me/${ZAP}?text=${encodeURIComponent(m)}`;
  $('pronto').hidden = false; $('pronto').firstChild.data = ZAP ? 'Agora toque em enviar no WhatsApp para o Ricardo receber. ' : 'Escolha o Ricardo nos seus contatos e toque em enviar. ';
  $('denovo').href = url; window.open(url, '_blank', 'noopener');
});

function mede() {
  renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; if (V.on) { if (V.mexeu) prende(); else primeira(); } acorda();
}
addEventListener('resize', mede);

/* ---------- movimento ---------- */
// sombra suave do cartão sobre o envelope: o estêncil garante que ela só caia no papel do envelope, nunca na paisagem nem no cartão
const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false, toneMapped: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, uniforms: { tam: { value: new THREE.Vector2(1, 1) }, f: { value: 0 } },
  vertexShader: 'varying vec2 v; void main(){ v=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'varying vec2 v; uniform vec2 tam; uniform float f; void main(){ vec2 d=abs(v)*(tam+12.)-tam*.5+1.5; float r=length(max(d,0.)); gl_FragColor=vec4(.05,.05,.02,f*pow(1.-clamp(r/6.5,0.,1.),1.7)); }' }));
halo.renderOrder = 50; halo.raycast = () => {}; const doHalo = new THREE.Vector3();
function ligaHalo() {
  const marca = (g, ref) => g.traverse(o => [].concat(o.material ?? []).forEach(m => Object.assign(m, { stencilWrite: true, stencilRef: ref, stencilZPass: THREE.ReplaceStencilOp })));
  marca(envelope, 1); marca(cartao, 0); envelope.add(halo);
}
const descansoP = new THREE.Vector3(), descansoQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.05, 0.1, 0.085));   // o envelope aberto fica atrás do cartão
const q = new THREE.Quaternion(), grav = new THREE.Vector3(), pivo = new THREE.Vector3(), pAnt = new THREE.Vector3(), vAnt = new THREE.Vector3(), acel = new THREE.Vector3();
function passo(dt) {
  // molas do giro
  const mola = (x, v, a, k, c) => v + ((a - x) * k - v * c) * dt;
  vG = mola(giro, vG, alvo.giro, 70, 13); giro += vG * dt;
  vI = mola(inc, vI, alvo.inc, 70, 13); inc += vI * dt;
  // abertura da capa
  const kA = segurando ? 160 : 17, cA = segurando ? 24 : 7.4;
  vA = mola(aberto, vA, fora > 0.86 ? alvoA : 0, kA, cA); aberto += vA * dt;
  if (aberto < 0) { aberto = 0; vA = Math.max(0, vA); } if (aberto > 1) { aberto = 1; vA = Math.min(0, vA); }
  flex += (clamp(-vA * 1.5, -2.2, 2.2) * Math.sin(Math.PI * aberto) - flex) * Math.min(1, dt * 9);
  const s = Math.min(1, dt * (inclinado && V.on ? 12 : 8));
  lx += (lxA - lx) * s; ly += (lyA - ly) * s; zoom += (zAlvo - zoom) * s * 1.3; px += (pxA - px) * s * 1.3; py += (pyA - py) * s * 1.3;

  cartao.rotation.set(inc + ly * -0.05, giro + lx * 0.07, 0, 'XYZ');
  livro.position.y = A / 2 * (1 - aberto);
  // envelope: a aba abre, o cartão sobe, vem para a frente e o envelope recua
  if (alvoF || aberto < 0.02) fora += clamp(alvoF - fora, -dt / 3, dt / 3.4);
  const tr = (a, b) => suave(clamp((fora - a) / (b - a), 0, 1)), sobe = tr(0.24, 0.62), vem = tr(0.56, 1), abre = tr(0, 0.3);
  livre.value = vem;
  aba.rotation.x = -Math.PI * 1.02 * abre; aba.position.z = EIXO + (COSTAS + 0.004 - EIXO) * abre;
  sombraAba.material.opacity = 0.55 * clamp(1 - abre * 9, 0, 1); sombraAba.visible = sombraAba.material.opacity > 0;
  const topo = Math.max(COSTAS + 0.008, aba.position.z); lombo.position.z = (COSTAS + topo) / 2; lombo.scale.z = (topo - COSTAS) / 2;
  cartao.position.set(0, 9.6 * sobe, 0).applyEuler(cartao.rotation).multiplyScalar(1 - vem); cartao.position.z += Math.sin(Math.PI * vem) * 5;
  const ab = suave(clamp(aberto, 0, 1)), largo = clamp((camera.aspect - 1) / 0.6, 0, 1); descansoP.set(-0.6 - 7.5 * largo * ab, -3.4 - 7.4 * ab - largo * (4.1 - 6.5 * ab), -17);
  envelope.quaternion.setFromEuler(cartao.rotation).slerp(descansoQ, vem); tamEnv = 1 + (0.17 - 0.11 * largo) * vem;
  envelope.position.set(0, -9 * sobe, 0).applyEuler(cartao.rotation).lerp(descansoP, vem); envelope.visible = !V.on;   // em tela cheia, só o convite
  halo.visible = vem > 0.01; halo.material.uniforms.f.value = 0.5 * vem; halo.material.uniforms.tam.value.set(L * Math.max(0.15, Math.abs(Math.cos(giro))), A * (1 + ab) * Math.max(0.15, Math.abs(Math.cos(inc))));
  envelope.updateWorldMatrix(true, false); halo.position.copy(envelope.worldToLocal(doHalo.set(cartao.position.x + 0.9, cartao.position.y - 1.5, envelope.position.z))); halo.quaternion.copy(envelope.quaternion).invert(); halo.scale.set(halo.material.uniforms.tam.value.x + 12, halo.material.uniforms.tam.value.y + 12, 1);
  capa.rotation.x = -Math.PI * 0.968 * aberto;
  livro.updateWorldMatrix(true, true);

  // tela cheia: rolagem com inércia
  if (V.on) {
    if (!dedos.size && Math.abs(V.vx) + Math.abs(V.vy) > 8) { const [w, h] = meiaTela(V.zA); V.xA += V.vx * dt * 2 * w / innerWidth; V.yA -= V.vy * dt * 2 * h / innerHeight; const y = V.yA; prende(); if (y !== V.yA) V.vy = 0; const f = Math.exp(-dt * 2.6); V.vx *= f; V.vy *= f; acorda(0.4); }
    const k = Math.min(1, dt * (dedos.size ? 40 : 14)); V.x += (V.xA - V.x) * k; V.y += (V.yA - V.y) * k; V.z += (V.zA - V.z) * k; [V.x, V.y] = seguraTela(V.x, V.y, V.z);
  }

  // pingente: pêndulo no plano do papel, puxado pela gravidade e pelo movimento da mão
  pingente.parent.getWorldQuaternion(q).invert(); pingente.getWorldPosition(pivo);
  const vx = pivo.clone().sub(pAnt).divideScalar(dt); acel.copy(vx).sub(vAnt).divideScalar(dt).clampLength(0, 900);
  pAnt.copy(pivo); vAnt.copy(vx);
  const rolo = inclinado ? lx * 0.4 : 0; grav.set(260 * Math.sin(rolo), -260 * Math.cos(rolo), 0).addScaledVector(acel, -0.55).applyQuaternion(q);
  const solto = V.on ? 1 : suave(clamp((aberto - 0.45) / 0.4, 0, 1)); grav.multiplyScalar(solto);
  vAng += ((grav.x * Math.cos(ang) + grav.y * Math.sin(ang)) / 2.6 - ang * 160 * (1 - solto) - vAng * 1.5) * dt;
  ang += vAng * dt; if (Math.abs(ang) > 1.35) { ang = Math.sign(ang) * 1.35; vAng *= -0.25; }
  vAngS += ((ang - angS) * 190 - vAngS * 9) * dt; angS += vAngS * dt;
}
let tamEnv = 1, ant = 0, intro = false, par = 0, montado = false, nasce = calmo ? 1 : 0;
function quadro(t) {
  requestAnimationFrame(quadro);
  if (fundo.uniforms.mv.value < 1 && filme) { fundo.uniforms.mv.value = Math.min(1, fundo.uniforms.mv.value + 0.02); }
  if (!montado) {                                                        // carregando: só o campo ao vento, a meia taxa
    if (par++ % 2 || (calmo && par > 2)) return; ceu(); renderer.render(cenaFundo, camFundo); pintaBordas(t); $('espera')?.classList.add('campo'); return;
  }
  if (t > acordado && V.on && tampa()) { ant = t; return; }              // páginas cobrem o campo: nada muda
  if (t > acordado && intro && (calmo || par++ % 2)) { if (calmo) ant = t; return; }   // parado: só o vento, a meia taxa
  intro = true;
  let dt = Math.min(0.05, (t - ant) / 1000 || 0.016); ant = t;
  const n = Math.ceil(dt / 0.008); for (let i = 0; i < n; i++) passo(dt / n);
  if (Math.abs(vAng) + Math.abs(vG) + Math.abs(vA) > 0.02) acorda(0.6);
  if (nasce < 1) { nasce = Math.min(1, nasce + dt / 1.2); const e = nasce < 1 ? Math.max(0.001, 1 - (1 - nasce) ** 3) : 1; cartao.scale.setScalar(e); acorda(0.3); }   // o envelope nasce de dentro do anel
  envelope.scale.setScalar(tamEnv * cartao.scale.x);
  desenha(); pintaBordas(t);
}
let luzAnt = -45;
const tampa = () => { const h = meiaTela(V.z)[1]; return V.z >= 0.999 && V.y + h < 0 && V.y - h > -4 * A; };
// no celular, as barras do Safari acompanham a cor das bordas da imagem
const conta = document.createElement('canvas'); conta.width = 48; conta.height = 2; const gota = conta.getContext('2d', { willReadFrequently: true }); let vezCor = 0, corAnt = [];
function pintaBordas(t) {
  if (!toque || t < vezCor) return; vezCor = t + 160; const w = canvas.width, h = canvas.height, f = Math.max(2, h >> 7);
  gota.drawImage(canvas, 0, 0, w, f, 0, 0, 48, 1); gota.drawImage(canvas, 0, h - f, w, f, 0, 1, 48, 1); const d = gota.getImageData(0, 0, 48, 2).data;
  ['topo', 'pe'].forEach((id, i) => { const c = [0, 1, 2].map(k => Array.from({ length: 48 }, (_, x) => d[(i * 48 + x) * 4 + k]).sort((a, b) => a - b)[24]); if (corAnt[i] && c.every((v, k) => Math.abs(v - corAnt[i][k]) < 5)) return; corAnt[i] = c; $(id).style.backgroundColor = `rgb(${c.join()})`; });
}
function ceu() {
  fundo.uniforms.t.value = calmo ? 0 : performance.now() / 1000; fundo.uniforms.rato.value.set(clamp(lx, -1.6, 1.6), clamp(ly, -1.6, 1.6)); fundo.uniforms.zoom.value = 1.07 + (zoom - 1) * 0.12;
  const af = T.campo.image.width / T.campo.image.height; fundo.uniforms.esc.value.set(Math.min(1, camera.aspect / af), Math.min(1, af / camera.aspect)); fundo.uniforms.foco.value = 0.5 - 0.2 * clamp((1.2 - camera.aspect) / 0.6, 0, 1);
}
function desenha() {
  dobraPapel();
  const ab = V.on ? 1 : suave(clamp((aberto - 0.3) / 0.7, 0, 1));
  pingente.rotation.z = ang; saia.rotation.z = angS - ang;
  pingente.scale.z = 0.12 + 0.75 * ab; pingente.position.z = 0.03 + 0.13 * ab - (V.on ? 0 : flex) * (0.5 + pingente.position.y / A) ** 2;
  pingente.visible = V.on || aberto > 0.04;
  pessoas.position.z = 0.012 + 0.42 * ab;
  T.sombra.offset.set(-0.009 * ab, 0.016 * ab); sombraP.material.opacity = 0.42 * ab;

  // enquadramento: cabe fechado e aberto em qualquer tela
  const mix = THREE.MathUtils.lerp, faixa = (a, b) => suave(clamp((fora - a) / (b - a), 0, 1)), baixo = innerHeight < 520;
  const envAlt = mix(EA / 2 * (baixo ? 1.2 : 1.55), 19, faixa(0.12, 0.45)), cartAlt = A * (1 + aberto) / 2 * (baixo ? 1.1 : 1.2) + 1.4 + 2.7 * clamp((camera.aspect - 1) / 0.6, 0, 1) * (1 - clamp(aberto, 0, 1)), v = faixa(0.6, 1);   // em tela larga, o cartão fechado deixa espaço para a aba do envelope
  meiaAlt = Math.max(mix(envAlt, cartAlt, v), mix(EL / 2 * 1.12, L / 2 * 1.13, v) / camera.aspect); meiaLarg = meiaAlt * camera.aspect;
  const dist = meiaAlt / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(px, py - (baixo ? 1 : meiaAlt * 0.09) / Math.max(1, zoom), dist / zoom + 1); camera.lookAt(camera.position.x, camera.position.y, 0);
  if (V.on) { const h = meiaTela(V.z)[1]; camera.position.set(V.x, V.y, h / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))); camera.lookAt(V.x, V.y, 0); }
  camera.updateProjectionMatrix();

  sol.position.set(-16 + lx * 20, 24 + ly * 12, 36); 
  const luz = Math.round(-45 + lx * 75 + ly * 25); if (luz !== luzAnt) document.documentElement.style.setProperty('--luz', (luzAnt = luz) + 'deg');
  const refl = !inclinado ? 1 : V.on ? 2.2 : 1.7; cena.environmentRotation.set(ly * 0.3 * refl, -lx * 0.55 * refl, 0);
  ceu();
  renderer.render(cenaFundo, camFundo); renderer.clear(false, true, true); renderer.render(cena, camera);
}

try {
  await Promise.all(['campo', 'campo-prof'].map(carrega));                 // o campo vem primeiro: a grama já se mexe enquanto o resto chega
  T['campo-prof'].generateMipmaps = true; fundo.uniforms.foto.value = T.campo; fundo.uniforms.prof.value = T['campo-prof'];
  mede(); requestAnimationFrame(quadro); vento();
  await Promise.all(nomes.filter(n => !n.startsWith('campo')).map(carrega));
  montaEnvelope(); monta(); ligaHalo(); mede(); rotulo();
  for (const n of nomes) { renderer.initTexture(T[n]); await pausa(0); }   // manda as imagens para a placa aos poucos, sem travar a grama
  envelope.scale.setScalar(calmo ? 1 : 0.001); cartao.scale.copy(envelope.scale); renderer.compile(cena, camera);
  const e = $('espera'), falta = 1400 - (performance.now() - (+e.dataset.desde || performance.now())); if (falta > 0) await pausa(falta);   // não pisca quando carrega rápido
  document.body.dataset.pronto = '1'; montado = true; ant = performance.now();
  e.classList.add('sai'); setTimeout(() => e.remove(), 900); acorda(5);
} catch (e) {
  console.error(e); document.body.classList.add('sem3d');
}
