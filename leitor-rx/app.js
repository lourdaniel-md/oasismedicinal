'use strict';
const $ = s => document.querySelector(s);

/* Ordem das saídas do modelo: [nome, limiar de operação, o que verificar, termo de pesquisa] */
const ACHADOS = [
  ['Atelectasia', 0.07422872, 'Procure perda de volume: desvio das cissuras, do mediastino ou elevação da cúpula.', 'atelectasis'],
  ['Consolidação', 0.038290843, 'Procure broncograma aéreo e o sinal da silhueta.', 'consolidation'],
  ['Infiltrado', 0.09814756, 'Termo inespecífico. Descreva o padrão e a distribuição.', 'airspace opacification'],
  ['Pneumotórax', 0.0098118475, 'Reveja já os ápices e a linha pleural, e correlacione com o estado do doente.', 'pneumothorax'],
  ['Edema pulmonar', 0.023601074, 'Procure redistribuição vascular, linhas de Kerley e derrame associado.', 'pulmonary edema'],
  ['Enfisema', 0.0022490358, 'Procure hiperinsuflação e cúpulas aplanadas.', 'pulmonary emphysema'],
  ['Fibrose', 0.010060724, 'Procure padrão reticular e perda de volume. Compare com exames anteriores.', 'pulmonary fibrosis'],
  ['Derrame pleural', 0.103246614, 'Reveja os seios costofrénicos. Considere ecografia.', 'pleural effusion'],
  ['Pneumonia', 0.056810737, 'O diagnóstico é clínico e radiológico. Correlacione com a febre, a tosse e a auscultação.', 'pneumonia'],
  ['Espessamento pleural', 0.026791653, 'Distinga de derrame loculado e de sobreposição de partes moles.', 'pleural thickening'],
  ['Cardiomegalia', 0.050318155, 'Meça o índice cardiotorácico. Em AP o coração parece maior.', 'cardiomegaly'],
  ['Nódulo', 0.023985857, 'Exclua mamilo, costela e artefacto. Compare com exames anteriores.', 'pulmonary nodule'],
  ['Massa', 0.01939503, 'Confirme a localização. Considere TC se persistir.', 'pulmonary mass'],
  ['Hérnia do hiato', 0.042889766, 'Procure imagem retrocardíaca com nível hidroaéreo.', 'hiatus hernia'],
  ['Lesão pulmonar', 0.053369623, 'Categoria ampla do modelo (nódulo, massa ou outra lesão focal).', 'focal lung lesion'],
  ['Fractura', 0.035975814, 'Percorra cada costela, as clavículas e as omoplatas.', 'rib fracture'],
  ['Opacidade pulmonar', 0.20204692, 'Categoria ampla. Caracterize a densidade, os limites e a localização.', 'lung opacity'],
  ['Alargamento do mediastino', 0.05015312, 'Confirme se a incidência é AP, se há rotação e se a inspiração é suficiente.', 'widened mediastinum'],
];
const LEITURA = [
  ['Qualidade técnica', 'Completa, sem rotação, nítida, bem penetrada, 10 arcos costais posteriores visíveis e identificada.'],
  ['Via aérea e mediastino', 'Traqueia centrada, brônquios, linhas do mediastino e hilos. O hilo esquerdo é normalmente mais alto do que o direito.'],
  ['Pulmões e pleura', 'Compare os dois lados, zona a zona. Reveja ápices, cissuras, região retrocardíaca e seios costofrénicos.'],
  ['Coração', 'Largura inferior a metade da do tórax em PA, contornos e aorta.'],
  ['Diafragma e abdómen superior', 'Cúpulas, ar livre subdiafragmático e bolha gástrica.'],
  ['Osso, partes moles e dispositivos', 'Pescoço, axilas, mamas, costelas, clavículas, escápulas, úmeros e coluna. Enfisema subcutâneo, tubos e cateteres.'],
];
const LADO = 224, VISOR = 896;

let fonte = null;      // canvas com a imagem original (rodada, espelhada)
let invertida = false;
let deFoto = false;
let cantos = [];       // 4 pontos normalizados [x, y]: SE, SD, ID, IE
let quadrado = null;   // canvas quadrado mostrado no visor
let resultado = null;  // { indices, cam }
let activo = -1, worker = null, pedido = 0;

/* ---------- navegação ---------- */
function mostrar(id) {
  for (const p of ['p-obter', 'p-ajustar', 'p-espera', 'p-resultado']) $('#' + p).hidden = p !== id;
  $('#recomecar').hidden = id === 'p-obter';
  scrollTo(0, 0);
}
function erro(msg) { $('#erro').textContent = msg || ''; $('#erro').hidden = !msg; if (msg) scrollTo(0, 0); }
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const ctx2d = c => c.getContext('2d', { willReadFrequently: true });

/* ---------- 1. obter ---------- */
async function abrir(f, foto) {
  if (!f) return;
  erro();
  const url = URL.createObjectURL(f), img = new Image();
  img.src = url;
  try { await img.decode(); } catch {
    erro('Não foi possível abrir este ficheiro. Use uma imagem JPG, PNG ou WebP. Os ficheiros DICOM têm de ser exportados primeiro como imagem.');
    return;
  } finally { URL.revokeObjectURL(url); }
  if (Math.min(img.naturalWidth, img.naturalHeight) < LADO) {
    erro(`A imagem é demasiado pequena (${img.naturalWidth} × ${img.naturalHeight}). São precisos pelo menos ${LADO} píxeis de cada lado.`);
    return;
  }
  const k = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
  fonte = canvas(img.naturalWidth * k, img.naturalHeight * k);
  ctx2d(fonte).drawImage(img, 0, 0, fonte.width, fonte.height);
  invertida = false; deFoto = foto;
  const m = foto ? 0.07 : 0;
  cantos = [[m, m], [1 - m, m], [1 - m, 1 - m], [m, 1 - m]];
  $('#frontal').checked = false; $('#analisar').disabled = true;
  mostrar('p-ajustar'); desenharAjuste(); $('#t-ajustar').focus();
  iniciarWorker().postMessage({}); // começa já a descarregar o modelo
}
for (const id of ['camara', 'ficheiro'])
  $('#' + id).addEventListener('change', e => { abrir(e.target.files[0], id === 'camara'); e.target.value = ''; });
const zona = $('#zona');
addEventListener('dragover', e => { e.preventDefault(); zona.classList.add('sobre'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) zona.classList.remove('sobre'); });
addEventListener('drop', e => { e.preventDefault(); zona.classList.remove('sobre'); if (!$('#p-obter').hidden) abrir(e.dataTransfer.files[0], false); });
$('#recomecar').addEventListener('click', () => {
  const comNotas = !$('#p-resultado').hidden && [...document.querySelectorAll('#p-resultado textarea')].some(t => t.value.trim());
  if (comNotas && !confirm('A leitura que escreveu será apagada. Continuar?')) return;
  pedido++; fonte = quadrado = resultado = null; erro(); mostrar('p-obter');
});

/* ---------- 2. ajustar ---------- */
const botoes = [...document.querySelectorAll('.canto')];
function desenharAjuste() {
  const c = $('#c-ajuste');
  c.width = fonte.width; c.height = fonte.height;
  c.getContext('2d').drawImage(fonte, 0, 0);
  c.style.filter = invertida ? 'invert(1)' : '';
  $('#inverter').setAttribute('aria-pressed', invertida);
  desenharCantos();
}
function desenharCantos() {
  const r = $('#c-ajuste').getBoundingClientRect();
  $('#linhas').setAttribute('viewBox', `0 0 ${r.width || 1} ${r.height || 1}`);
  $('#linhas polygon').setAttribute('points', cantos.map(([x, y]) => `${x * r.width},${y * r.height}`).join(' '));
  botoes.forEach((b, i) => { b.style.left = cantos[i][0] * 100 + '%'; b.style.top = cantos[i][1] * 100 + '%'; });
}
addEventListener('resize', () => { if (fonte) desenharCantos(); });
const prender = v => Math.min(1, Math.max(0, v));
botoes.forEach((b, i) => {
  let desvio = null;
  b.addEventListener('pointerdown', e => {
    b.setPointerCapture(e.pointerId);
    const r = $('#c-ajuste').getBoundingClientRect();
    desvio = [cantos[i][0] - (e.clientX - r.left) / r.width, cantos[i][1] - (e.clientY - r.top) / r.height];
  });
  b.addEventListener('pointermove', e => {
    if (!desvio) return;
    const r = $('#c-ajuste').getBoundingClientRect();
    cantos[i] = [prender((e.clientX - r.left) / r.width + desvio[0]), prender((e.clientY - r.top) / r.height + desvio[1])];
    desenharCantos();
  });
  for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { desvio = null; });
  b.addEventListener('keydown', e => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    cantos[i] = cantos[i].map((v, j) => prender(v + d[j] * (e.shiftKey ? 0.05 : 0.01)));
    desenharCantos();
  });
});
$('#rodar').addEventListener('click', () => {
  const c = canvas(fonte.height, fonte.width), g = ctx2d(c);
  g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(fonte, 0, 0);
  fonte = c;
  const p = cantos.map(([x, y]) => [1 - y, x]);
  cantos = [p[3], p[0], p[1], p[2]];
  desenharAjuste();
});
$('#espelhar').addEventListener('click', () => {
  const c = canvas(fonte.width, fonte.height), g = ctx2d(c);
  g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(fonte, 0, 0);
  fonte = c;
  const p = cantos.map(([x, y]) => [1 - x, y]);
  cantos = [p[1], p[0], p[3], p[2]];
  desenharAjuste();
});
$('#inverter').addEventListener('click', () => { invertida = !invertida; desenharAjuste(); });
$('#frontal').addEventListener('change', e => { $('#analisar').disabled = !e.target.checked; });

/* ---------- processamento ---------- */
function convexo(p) {
  return p.every((a, i) => {
    const b = p[(i + 1) % 4], c = p[(i + 2) % 4];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0;
  });
}
/* Homografia do quadrado unitário para o quadrilátero p (Heckbert, 1989) */
function homografia([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const d = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / d, h = (dx1 * sy - sx * dy1) / d;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h];
}
/* Recorta, corrige a perspectiva e devolve o quadrado central em cinzentos, como no treino do modelo. */
function extrair() {
  const { width: W, height: H } = fonte;
  const p = cantos.map(([x, y]) => [x * W, y * H]);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const w = (dist(p[0], p[1]) + dist(p[3], p[2])) / 2, h = (dist(p[0], p[3]) + dist(p[1], p[2])) / 2;
  if (!convexo(p) || Math.min(w, h) < LADO)
    throw new Error('A área escolhida é demasiado pequena ou os cantos estão cruzados. Volte a ajustá-los.');
  const px = ctx2d(fonte).getImageData(0, 0, W, H).data;
  const cinza = new Float32Array(W * H);
  let cor = 0;
  for (let i = 0, j = 0; i < cinza.length; i++, j += 4) {
    const r = px[j], g = px[j + 1], b = px[j + 2];
    cinza[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    cor += Math.max(r, g, b) - Math.min(r, g, b);
  }
  const lado = Math.min(w, h), n = Math.round(Math.min(lado, VISOR));
  const M = homografia(p), fu = lado / w, fv = lado / h, u0 = (1 - fu) / 2, v0 = (1 - fv) / 2;
  const q = Math.max(1, Math.ceil(lado / n)); // sobreamostragem, para não criar serrilhado ao reduzir
  const s = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let soma = 0;
    for (let a = 0; a < q; a++) for (let b = 0; b < q; b++) {
      const u = u0 + fu * (x + (b + 0.5) / q) / n, v = v0 + fv * (y + (a + 0.5) / q) / n;
      const z = M[6] * u + M[7] * v + 1;
      const X = Math.min(W - 1.001, Math.max(0, (M[0] * u + M[1] * v + M[2]) / z - 0.5));
      const Y = Math.min(H - 1.001, Math.max(0, (M[3] * u + M[4] * v + M[5]) / z - 0.5));
      const i = X | 0, j = Y | 0, fx = X - i, fy = Y - j, k = j * W + i;
      soma += (cinza[k] * (1 - fx) + cinza[k + 1] * fx) * (1 - fy) + (cinza[k + W] * (1 - fx) + cinza[k + W + 1] * fx) * fy;
    }
    s[y * n + x] = invertida ? 255 - soma / (q * q) : soma / (q * q);
  }
  return { s, n, cor: cor / cinza.length, lado };
}
/* Avisos de qualidade. Corrige o contraste só quando a imagem está muito lavada. */
function avaliar({ s, n, cor, lado }) {
  const avisos = [], ord = Float32Array.from(s).sort(), pc = f => ord[Math.floor(f * (ord.length - 1))];
  const lo = pc(0.01), hi = pc(0.99), gama = hi - lo;
  if (gama < 25) throw new Error('A imagem quase não tem contraste. Repita a fotografia com o negatoscópio ligado e sem flash.');
  if (cor > 40) avisos.push('A imagem tem muita cor e pode não ser uma radiografia. O resultado não é fiável se não for.');
  if (lado < 500) avisos.push('A resolução é baixa. Lesões pequenas podem não ser visíveis.');
  const media = pc(0.5);
  if (media < 35 || media > 220) avisos.push('A exposição é extrema. Verifique se os pulmões estão bem visíveis.');
  let v = 0;
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
    const i = y * n + x; v += (4 * s[i] - s[i - 1] - s[i + 1] - s[i - n] - s[i + n]) ** 2;
  }
  if (Math.sqrt(v / (n * n)) / gama < 0.008) avisos.push('A imagem parece desfocada. Se puder, repita a fotografia.');
  if (gama < 150) {
    for (let i = 0; i < s.length; i++) s[i] = Math.min(255, Math.max(0, (s[i] - lo) / gama * 255));
    avisos.push('O contraste era baixo e foi aumentado automaticamente.');
  }
  return avisos;
}
/* Redução para 224 × 224 com filtro gaussiano, igual à do treino (skimage.transform.resize), na escala [-1024, 1024] */
function reduzir(s, n) {
  const f = n / LADO, sigma = Math.max(0, (f - 1) / 2), raio = Math.ceil(4 * sigma);
  const pesos = Array.from({ length: LADO }, (_, i) => {
    const c = (i + 0.5) * f - 0.5, r = [], base = Math.floor(c), t = c - base;
    const g = d => sigma ? Math.exp(-d * d / (2 * sigma * sigma)) : +(d === 0);
    for (let k = base - raio; k <= base + raio + 1; k++) r.push([Math.min(n - 1, Math.max(0, k)), g(k - base) * (1 - t) + g(k - base - 1) * t]);
    const soma = r.reduce((a, x) => a + x[1], 0);
    return r.map(([k, w]) => [k, w / soma]);
  });
  const meio = new Float32Array(n * LADO), out = new Float32Array(LADO * LADO);
  for (let y = 0; y < n; y++) for (let x = 0; x < LADO; x++) { let t = 0; for (const [k, w] of pesos[x]) t += s[y * n + k] * w; meio[y * LADO + x] = t; }
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) { let t = 0; for (const [k, w] of pesos[y]) t += meio[k * LADO + x] * w; out[y * LADO + x] = (t / 255 * 2 - 1) * 1024; }
  return out;
}

/* ---------- análise ---------- */
function iniciarWorker() {
  if (worker) return worker;
  worker = new Worker('worker.js');
  worker.onmessage = ({ data: d }) => {
    if (d.tipo === 'progresso') { $('#barra').value = d.valor; $('#estado').textContent = `A descarregar o modelo: ${Math.round(d.valor * 100)}%`; return; }
    if (d.id !== pedido) return;
    if (d.tipo === 'analisar') { $('#estado').textContent = 'A analisar a imagem…'; $('#barra').value = d.valor; }
    if (d.tipo === 'resultado') { apresentar(d); guardarParaUsoSemRede(); }
    if (d.tipo === 'erro') falhou();
  };
  worker.onerror = () => { worker = null; if (!$('#p-espera').hidden) falhou(); };
  return worker;
}
function falhou() {
  mostrar('p-ajustar');
  erro('A análise falhou. Na primeira utilização é preciso internet para descarregar o modelo. Verifique a ligação e tente de novo.');
}
$('#analisar').addEventListener('click', async () => {
  erro(); mostrar('p-espera');
  $('#estado').textContent = 'A preparar…';
  await new Promise(r => setTimeout(r, 30)); // deixa o ecrã actualizar antes do cálculo
  try {
    const img = extrair(), avisos = avaliar(img), { s, n } = img;
    if (deFoto) avisos.unshift('Numa fotografia, os índices são menos fiáveis do que no ficheiro digital original.');
    quadrado = canvas(n, n);
    const g = ctx2d(quadrado), d = g.createImageData(n, n);
    for (let i = 0; i < s.length; i++) { d.data[4 * i] = d.data[4 * i + 1] = d.data[4 * i + 2] = s[i]; d.data[4 * i + 3] = 255; }
    g.putImageData(d, 0, 0);
    $('#qualidade').replaceChildren(...avisos.map(t => Object.assign(document.createElement('li'), { textContent: t })));
    $('#qualidade').hidden = !avisos.length;
    iniciarWorker().postMessage({ id: ++pedido, x: reduzir(s, n) });
  } catch (e) { mostrar('p-ajustar'); desenharCantos(); erro(e.message); }
});

/* ---------- 3. resultado ---------- */
/* Índice: 50 corresponde ao limiar de operação (a mesma normalização do TorchXRayVision) */
function indice(logit, t) {
  const p = 1 / (1 + Math.exp(-logit));
  return 100 * (p < t ? p / (2 * t) : 1 - (1 - p) / (2 * (1 - t)));
}
function apresentar({ logits, cam }) {
  resultado = { indices: ACHADOS.map(([, t], i) => indice(logits[i], t)), cam };
  const ordem = ACHADOS.map((_, i) => i).sort((a, b) => resultado.indices[b] - resultado.indices[a]);
  // arredonda por baixo, para um valor abaixo do limiar nunca aparecer como 50
  const v = i => Math.floor(resultado.indices[i]);
  const acima = ordem.filter(i => resultado.indices[i] >= 50), fortes = acima.filter(i => v(i) >= 60), fracos = acima.filter(i => v(i) < 60);
  $('#resumo').textContent = !acima.length
    ? 'Nenhum dos 18 achados ultrapassou o limiar. Isto não exclui doença: complete a sua leitura.'
    : fortes.length ? 'Reveja estas zonas na imagem. Toque num achado para ver onde.'
    : 'Nenhum achado com sinal forte. Isto não exclui doença: complete a sua leitura.';
  const botao = i => {
    const forte = v(i) >= 60, b = document.createElement('button');
    b.type = 'button'; b.className = forte ? 'achado' : 'achado fraco'; b.dataset.i = i; b.setAttribute('aria-pressed', 'false');
    const nome = document.createElement('b'), val = document.createElement('span');
    nome.textContent = ACHADOS[i][0]; val.className = 'v'; val.textContent = v(i);
    b.append(nome, val);
    if (forte) b.append(Object.assign(document.createElement('small'), { textContent: ACHADOS[i][2] }));
    b.addEventListener('click', () => seleccionar(activo === i ? -1 : i));
    return b;
  };
  $('#achados').replaceChildren(...fortes.map(botao));
  $('#fracos').replaceChildren(...fracos.map(botao));
  $('#p-fracos').hidden = !fracos.length;
  $('#abaixo').textContent = ordem.filter(i => !acima.includes(i)).map(i => `${ACHADOS[i][0]} ${v(i)}`).join(', ') + '.';
  $('#clinica').reset(); document.querySelectorAll('#clinica details').forEach(d => { d.open = false; }); mostrarHipoteses();
  $('#leitura').reset(); $('#conclusao').value = ''; $('#incluir').checked = false; $('#copiado').textContent = '';
  $('#brilho').value = $('#contraste').value = 100; $('#c-visor').style.filter = '';
  mostrar('p-resultado'); seleccionar(-1); $('#t-resultado').focus({ preventScroll: true });
}
function seleccionar(i) {
  activo = i;
  document.querySelectorAll('.achado').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === i));
  const c = $('#c-visor'), g = c.getContext('2d');
  c.width = c.height = VISOR;
  g.imageSmoothingQuality = 'high';
  g.drawImage(quadrado, 0, 0, VISOR, VISOR);
  $('#legenda').textContent = i < 0 ? 'Área analisada pelo modelo.' : `${ACHADOS[i][0]}: a zona a laranja foi a que mais pesou. É aproximada. ${ACHADOS[i][2]}`;
  $('#consulta').hidden = i < 0;
  if (i >= 0) $('#consulta').href = 'https://radiopaedia.org/search?scope=articles&q=' + encodeURIComponent(ACHADOS[i][3]);
  if (i < 0) return;
  const m = resultado.cam.slice(i * 49, i * 49 + 49), lo = Math.min(...m), hi = Math.max(...m);
  const k = canvas(7, 7), kg = k.getContext('2d'), d = kg.createImageData(7, 7);
  m.forEach((x, j) => { d.data.set([255, 140, 20, 170 * ((x - lo) / (hi - lo || 1)) ** 2], 4 * j); });
  kg.putImageData(d, 0, 0);
  g.drawImage(k, 0, 0, VISOR, VISOR);
}
for (const id of ['brilho', 'contraste']) $('#' + id).addEventListener('input', () => {
  $('#c-visor').style.filter = `brightness(${$('#brilho').value}%) contrast(${$('#contraste').value}%)`;
});

/* ---------- hipóteses ---------- */
$('#sintomas').innerHTML = CLINICA.map(([k, t]) => `<label><input type="checkbox" name="${k}"> ${t}</label>`).join('');
$('#sinais').innerHTML = SINAIS.map(([k, t, d], i) => `${GRUPOS[k] ? `${i ? '</details>' : ''}<details><summary>${GRUPOS[k]}</summary>` : ''}<label><input type="checkbox" name="${k}"><span><strong>${t}</strong><br>${d}</span></label>`).join('') + '</details>';
$('#tecnica').innerHTML = TECNICA.map(([k, t]) => `<label><input type="checkbox" name="${k}"> ${t}</label>`).join('');
$('#clinica').addEventListener('change', mostrarHipoteses);
$('#clinica').addEventListener('submit', e => e.preventDefault());
const APOIO = { 4: 'Apoiada por sinais que identificou', 3: 'Apoiada pela imagem e pelos sintomas', 2: 'Apoiada só pela imagem', 1: 'Sinal fraco na imagem, apoiado pelos sintomas' };
function hipoteses() {
  return formularHipoteses(Object.fromEntries(ACHADOS.map((a, i) => [a[0], resultado.indices[i]])), new Set(new FormData($('#clinica')).keys()));
}
function mostrarHipoteses() {
  if (!resultado) return;
  const { lista, tuberculose, localizacao, cautelas } = hipoteses(), el = (t, c, x) => Object.assign(document.createElement(t), { className: c, textContent: x });
  const cartao = (h, principal) => {
    const d = el('div', principal ? 'hip principal' : 'hip', '');
    d.append(el('h3', '', h.nome));
    if (h.urgente) d.append(el('p', 'urgente', 'Pode ser urgente. Avalie o doente de imediato.'));
    d.append(el('p', 'nota', `${h.nota || APOIO[h.nivel]}: ${h.apoio.join(', ')}.`));
    if (h.diferencial) d.append(el('p', '', `Considere também: ${h.diferencial}.`));
    d.append(el('p', '', `Para confirmar: ${h.confirmar}`));
    const b = el('button', 'btn claro', 'Usar na conclusão'); b.type = 'button';
    b.addEventListener('click', () => {
      const c = $('#conclusao'), t = `Hipótese diagnóstica: ${h.nome}.`;
      if (!c.value.includes(t)) c.value = (c.value.trim() + '\n' + t).trim();
      c.focus();
    });
    d.append(b);
    return d;
  };
  const nos = [];
  if (lista.length) nos.push(cartao(lista[0], true));
  else nos.push(el('p', '', 'A imagem não apoia nenhuma hipótese. Isto não exclui doença: assinale os sintomas e complete a sua leitura.'));
  if (tuberculose) nos.push(cartao({ nome: 'Tuberculose, a excluir', nota: 'Baseada só nos sintomas, não na imagem', apoio: tuberculose,
    confirmar: 'Teste molecular rápido (Xpert MTB/RIF) na expectoração e teste de VIH, segundo o protocolo nacional. Uma radiografia normal não exclui, sobretudo com VIH.' }, false));
  if (lista.length > 1) {
    const d = document.createElement('details');
    d.append(el('summary', '', lista.length === 2 ? 'Outra hipótese' : `Outras ${lista.length - 1} hipóteses`), ...lista.slice(1).map(h => cartao(h, false)));
    d.open = lista.slice(1).some(h => h.urgente);
    nos.push(d);
  }
  if (cautelas.length) {
    const d = el('div', 'alerta', '');
    d.append(el('strong', '', 'Interprete com cautela'), ...cautelas.map(t => el('p', '', t)));
    nos.unshift(d);
  }
  localizacao.forEach(t => nos.push(el('p', 'local', t)));
  $('#hipoteses').replaceChildren(...nos);
}

/* ---------- leitura e relatório ---------- */
$('#leitura').innerHTML = LEITURA.map(([t, d], i) => `<fieldset><legend>${t}</legend><p>${d}</p>
  <div class="opcoes"><label><input type="radio" name="s${i}" value="Sem alterações"> Sem alterações</label><label><input type="radio" name="s${i}" value="Alterado"> Alterado</label></div>
  <textarea name="n${i}" rows="1" aria-label="${t}: notas" placeholder="Notas"></textarea></fieldset>`).join('');
$('#leitura').addEventListener('submit', e => e.preventDefault());

function relatorio() {
  const f = new FormData($('#leitura')), l = ['RADIOGRAFIA DO TÓRAX', new Date().toLocaleDateString('pt-PT'), ''];
  LEITURA.forEach(([t], i) => {
    const partes = [f.get('s' + i), (f.get('n' + i) || '').trim()].filter(Boolean);
    l.push(`${t}: ${partes.join('. ') || 'não avaliado'}`);
  });
  const falhas = TECNICA.filter(q => $(`[name=${q[0]}]`).checked).map(q => q[1]);
  if (falhas.length) l.push('Limitações técnicas: ' + falhas.join(', '));
  const vistos = SINAIS.filter(s => $(`[name=${s[0]}]`).checked).map(s => s[1]);
  if (vistos.length) l.push('Sinais identificados pelo clínico: ' + vistos.join(', '));
  l.push('', 'Conclusão e diagnóstico do clínico: ' + ($('#conclusao').value.trim() || 'por preencher'));
  if ($('#incluir').checked) {
    const a = ACHADOS.map((x, i) => [x[0], Math.floor(resultado.indices[i]), resultado.indices[i]]).filter(x => x[2] >= 50).sort((x, y) => y[2] - x[2]);
    const { lista, tuberculose } = hipoteses();
    l.push('', 'Hipóteses automáticas, a confirmar pelo clínico: ' + (lista.map(h => h.nome + (h.nivel === 1 ? ' (sinal fraco)' : '')).join('; ') || 'nenhuma apoiada pela imagem') + '.');
    if (tuberculose) l.push('Tuberculose a excluir, pelos sintomas: ' + tuberculose.join(', ') + '.');
    l.push('Achados (modelo não validado localmente; índice de 0 a 100, limiar 50, sinal fraco até 59, não é probabilidade): ' +
      (a.map(x => `${x[0]} ${x[1]}`).join(', ') || 'nenhum achado acima do limiar') + '. Imagem não avaliada para tuberculose.');
  }
  return l.join('\n');
}
$('#copiar').addEventListener('click', async () => {
  const t = relatorio();
  try { await navigator.clipboard.writeText(t); $('#copiado').textContent = 'Relatório copiado.'; }
  catch { $('#copiado').textContent = 'O navegador não deixou copiar. Use Imprimir ou guardar em PDF.'; }
});
addEventListener('beforeprint', () => { $('#relatorio').textContent = resultado ? relatorio() : ''; });
$('#imprimir').addEventListener('click', () => print());

/* Na primeira visita, o modelo é descarregado antes de o service worker controlar a página. Pede-lhe que o guarde. */
function guardarParaUsoSemRede() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.ready.then(r => r.active.postMessage('guardar')).catch(() => {});
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
