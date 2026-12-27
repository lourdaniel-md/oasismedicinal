/* Inferência local. Entrada: Float32Array 1×1×224×224 em [-1024, 1024]. */
importScripts('vendor/ort.wasm.min.js');
ort.env.wasm.numThreads = 1; // vários fios exigem cabeçalhos COOP/COEP, que o GitHub Pages não envia
ort.env.wasm.wasmPaths = new URL('vendor/', self.location.href).href;

let sessao;
async function carregar() {
  const r = await fetch('modelo/torax.onnx');
  if (!r.ok) throw new Error('modelo: HTTP ' + r.status);
  const total = 14203552, leitor = r.body.getReader(), partes = [];
  let n = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    partes.push(value); n += value.length;
    postMessage({ tipo: 'progresso', valor: Math.min(1, n / total) });
  }
  const dados = new Uint8Array(await new Blob(partes).arrayBuffer());
  return ort.InferenceSession.create(dados, { executionProviders: ['wasm'] });
}
function obterSessao() {
  // se falhar (por exemplo, sem rede), a próxima tentativa recomeça do zero
  return sessao ??= carregar().catch(e => { sessao = undefined; throw e; });
}
/* O modelo é sensível a deslocamentos de poucos píxeis. A média destas variantes [dx, dy, zoom] reduz essa oscilação. */
const VARIANTES = [[0, 0, 1], [4, 0, 1], [-4, 0, 1], [0, 4, 1], [0, -4, 1], [3, 3, 1.04], [-3, -3, 1.04], [3, -3, 0.96], [-3, 3, 0.96]];
function deslocar(x, dx, dy, z) {
  const L = 224, c = (L - 1) / 2, out = new Float32Array(L * L), lim = v => Math.min(L - 1, Math.max(0, v));
  for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) {
    const X = lim((i - c - dx) / z + c), Y = lim((j - c - dy) / z + c), a = X | 0, b = Y | 0, a1 = Math.min(L - 1, a + 1), b1 = Math.min(L - 1, b + 1), fx = X - a, fy = Y - b;
    out[j * L + i] = (x[b * L + a] * (1 - fx) + x[b * L + a1] * fx) * (1 - fy) + (x[b1 * L + a] * (1 - fx) + x[b1 * L + a1] * fx) * fy;
  }
  return out;
}
onmessage = async ({ data }) => {
  try {
    const s = await obterSessao();
    if (!data.x) return;
    const logits = new Float32Array(18), cam = new Float32Array(18 * 49);
    for (const [n, v] of VARIANTES.entries()) {
      postMessage({ tipo: 'analisar', id: data.id, valor: n / VARIANTES.length });
      const r = await s.run({ x: new ort.Tensor('float32', deslocar(data.x, ...v), [1, 1, 224, 224]) });
      r.logits.data.forEach((x, i) => { logits[i] += x / VARIANTES.length; });
      r.cam.data.forEach((x, i) => { cam[i] += x / VARIANTES.length; });
    }
    postMessage({ tipo: 'resultado', id: data.id, logits, cam });
  } catch (e) {
    console.error(e);
    if (data.x) postMessage({ tipo: 'erro', id: data.id });
  }
};
