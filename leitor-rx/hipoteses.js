'use strict';
/* Hipóteses diagnósticas por regras explícitas: achados do modelo + dados clínicos.
   Uma hipótese só aparece com um achado forte (índice >= 60), ou com um achado fraco (50 a 59)
   apoiado por um dado clínico específico. A tuberculose é a excepção: baseia-se só nos sintomas. */
const CLINICA = [
  ['febre', 'Febre'], ['tosse', 'Tosse'], ['tosse2', 'Tosse há 2 semanas ou mais'], ['hemoptise', 'Expectoração com sangue'],
  ['peso', 'Perda de peso'], ['suores', 'Suores nocturnos'], ['dispneia', 'Falta de ar'], ['ortopneia', 'Ortopneia ou edemas'],
  ['dorsubita', 'Dor torácica súbita'], ['trauma', 'Traumatismo torácico'], ['tabaco', 'Tabagismo'], ['vih', 'VIH'], ['tbprevia', 'Tuberculose anterior'],
];
const REGRAS = [
  { nome: 'Pneumotórax', achados: ['Pneumotórax'], clinica: ['dorsubita', 'trauma'], urgente: true,
    confirmar: 'Procure a linha pleural nos ápices; a ecografia ajuda. Se houver instabilidade hemodinâmica, trate como hipertensivo sem esperar por imagem.' },
  { nome: 'Alargamento do mediastino, a esclarecer', achados: ['Alargamento do mediastino'], clinica: ['dorsubita', 'trauma'], urgenteCom: ['dorsubita', 'trauma'],
    diferencial: 'dissecção ou rotura da aorta, massa mediastínica, adenopatias, efeito da incidência AP',
    confirmar: 'Com dor súbita ou traumatismo, peça angio-TC urgente. Sem eles, repita em PA com boa inspiração.' },
  { nome: 'Insuficiência cardíaca com congestão pulmonar', achados: ['Edema pulmonar'], clinica: ['ortopneia'],
    tambem: (forte, sinal) => forte('Cardiomegalia') && (sinal('Edema pulmonar') || sinal('Derrame pleural')),
    diferencial: 'sobrecarga de volume, insuficiência renal, SDRA, pneumonia bilateral',
    confirmar: 'Exame clínico, ECG, ecocardiograma e BNP, se disponível.' },
  { nome: 'Pneumonia', achados: ['Pneumonia', 'Consolidação', 'Opacidade pulmonar', 'Infiltrado'], clinica: ['febre'],
    diferencial: 'tuberculose, atelectasia, edema, hemorragia, neoplasia',
    confirmar: 'Correlacione com a auscultação, a saturação e a gravidade clínica. Se não melhorar com o tratamento, reavalie e investigue tuberculose.' },
  { nome: 'Derrame pleural', achados: ['Derrame pleural'], clinica: ['dispneia', 'ortopneia'],
    diferencial: 'tuberculose pleural, derrame parapneumónico ou empiema, insuficiência cardíaca, neoplasia',
    confirmar: 'Ecografia pleural. Pondere toracocentese diagnóstica se for unilateral ou houver febre.' },
  { nome: 'Lesão pulmonar focal, a esclarecer', achados: ['Massa', 'Nódulo', 'Lesão pulmonar'], clinica: ['hemoptise', 'peso', 'tabaco'],
    diferencial: 'neoplasia, tuberculoma, granuloma, abcesso, metástase',
    confirmar: 'Compare com exames anteriores e peça TC do tórax.' },
  { nome: 'Fractura costal', achados: ['Fractura'], clinica: ['trauma'],
    confirmar: 'Palpação dirigida. Exclua pneumotórax e hemotórax associados.' },
  { nome: 'Cardiomegalia, a esclarecer', achados: ['Cardiomegalia'], clinica: ['ortopneia'], excluiCom: 'Insuficiência cardíaca com congestão pulmonar',
    diferencial: 'cardiopatia hipertensiva, miocardiopatia, valvulopatia, derrame pericárdico, efeito da incidência AP',
    confirmar: 'Meça o índice cardiotorácico em PA e peça ecocardiograma.' },
  { nome: 'Enfisema ou DPOC', achados: ['Enfisema'], clinica: ['tabaco'], confirmar: 'Espirometria com broncodilatador.' },
  { nome: 'Alterações fibróticas ou sequelas', achados: ['Fibrose', 'Espessamento pleural'], clinica: ['tbprevia'],
    diferencial: 'sequelas de tuberculose, doença intersticial, pneumoconiose',
    confirmar: 'Compare com exames anteriores. As sequelas não excluem tuberculose activa.' },
  { nome: 'Atelectasia', achados: ['Atelectasia'], clinica: [],
    diferencial: 'rolhão de secreções, corpo estranho, obstrução tumoral, inspiração insuficiente',
    confirmar: 'Procure sinais de perda de volume. Se persistir, investigue obstrução brônquica.' },
  { nome: 'Hérnia do hiato', achados: ['Hérnia do hiato'], clinica: [], confirmar: 'Incidência lateral ou estudo contrastado.' },
];

/* indices: { nome do achado: 0 a 100 }; clinica: Set de chaves de CLINICA */
function formularHipoteses(indices, clinica) {
  const forte = n => Math.floor(indices[n]) >= 60, sinal = n => indices[n] >= 50;
  const rotulo = k => CLINICA.find(c => c[0] === k)[1].toLowerCase().replace('vih', 'VIH');
  let lista = [];
  for (const r of REGRAS) {
    const fortes = r.achados.filter(forte), sinais = r.achados.filter(sinal), apoio = r.clinica.filter(k => clinica.has(k));
    const extra = !!r.tambem && r.tambem(forte, sinal);
    if (!fortes.length && !extra && !(sinais.length && apoio.length)) continue;
    const base = extra ? ['Cardiomegalia', ...['Edema pulmonar', 'Derrame pleural'].filter(sinal)] : sinais;
    const nivel = fortes.length || extra ? (apoio.length ? 3 : 2) : 1;
    lista.push({
      nome: r.nome, nivel, urgente: !!r.urgente || (r.urgenteCom || []).some(k => clinica.has(k)), exclui: r.excluiCom,
      indice: Math.max(...base.map(n => indices[n])), diferencial: r.diferencial, confirmar: r.confirmar,
      apoio: base.map(n => `${n.toLowerCase()} (${Math.floor(indices[n])})`).concat(apoio.map(rotulo)),
    });
  }
  lista = lista.filter(h => !h.exclui || !lista.some(o => o.nome === h.exclui));
  lista.sort((a, b) => b.nivel - a.nivel || b.urgente - a.urgente || b.indice - a.indice);

  // Rastreio por sintomas: tosse prolongada ou hemoptise; dois sintomas gerais; ou qualquer dos quatro sintomas numa pessoa com VIH
  const sintomas = ['tosse2', 'hemoptise', 'tosse', 'febre', 'peso', 'suores'].filter(k => clinica.has(k) && !(k === 'tosse' && clinica.has('tosse2')));
  const gerais = ['tosse', 'febre', 'peso', 'suores'].filter(k => clinica.has(k));
  const tb = clinica.has('tosse2') || clinica.has('hemoptise') || (gerais.length >= 2 && (clinica.has('peso') || clinica.has('suores'))) || (clinica.has('vih') && sintomas.length > 0);
  return { lista, tuberculose: tb ? sintomas.concat(clinica.has('vih') ? ['vih'] : [], clinica.has('tbprevia') ? ['tbprevia'] : []).map(rotulo) : null };
}
if (typeof module !== 'undefined') module.exports = { formularHipoteses, REGRAS, CLINICA };
