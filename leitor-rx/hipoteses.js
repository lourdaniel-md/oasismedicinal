'use strict';
/* Hipóteses diagnósticas por regras explícitas: achados do modelo + dados clínicos + sinais vistos pelo clínico.
   Uma hipótese só aparece com um achado forte (índice >= 60), ou com um achado fraco (50 a 59)
   apoiado por um dado clínico específico, ou com um sinal clássico assinalado pelo clínico. A tuberculose é a excepção: baseia-se só nos sintomas. */
const CLINICA = [
  ['febre', 'Febre'], ['tosse', 'Tosse'], ['tosse2', 'Tosse há 2 semanas ou mais'], ['hemoptise', 'Expectoração com sangue'],
  ['peso', 'Perda de peso'], ['suores', 'Suores nocturnos'], ['dispneia', 'Falta de ar'], ['ortopneia', 'Ortopneia ou edemas'],
  ['dorsubita', 'Dor torácica súbita'], ['trauma', 'Traumatismo torácico'], ['tabaco', 'Tabagismo'], ['vih', 'VIH'], ['tbprevia', 'Tuberculose anterior'],
];
/* Sinais clássicos que o clínico reconhece na radiografia frontal; o modelo não os detecta.
   Resumidos de: Kumaresh A et al., J Clin Imaging Sci 2015;5:43 (doi 10.4103/2156-7514.161977)
   e Algın O et al., Diagn Interv Radiol 2011;17:18-29 (doi 10.4261/1305-3825.DIR.2901-09.1).
   O quarto elemento existe nos sinais que só localizam a lesão e, por isso, não geram hipótese. */
const SINAIS = [
  ['s_bronco', 'Broncograma aéreo', 'Brônquios com ar, ramificados, visíveis dentro de uma opacidade.'],
  ['s_cissura', 'Cissura abaulada', 'Lobo opaco e expandido que empurra a cissura, em geral o superior direito.'],
  ['s_linha', 'Linha pleural visceral', 'Linha branca fina, separada da parede. Uma prega cutânea continua para fora do pulmão.'],
  ['s_sulco', 'Sulco profundo', 'Em decúbito: ângulo costofrénico lateral mais fundo e transparente do que o outro.'],
  ['s_diafragma', 'Diafragma contínuo', 'O diafragma vê-se inteiro, também por baixo do coração.'],
  ['s_naclerio', 'V de Naclerio', 'Ar em forma de V entre o mediastino inferior e o hemidiafragma esquerdo.'],
  ['s_crescente', 'Crescente aéreo', 'Meia-lua de ar à volta de uma massa, dentro de uma cavidade.'],
  ['s_golden', 'S de Golden', 'Lobo superior direito colapsado, com a cissura em S invertido à volta de uma massa hilar.'],
  ['s_luft', 'Luftsichel', 'Meia-lua de ar à volta do arco aórtico, com perda de volume à esquerda.'],
  ['s_pico', 'Pico justafrénico', 'Pequeno triângulo que sobe da parte medial do diafragma.'],
  ['s_duplo', 'Duplo contorno cardíaco', 'Segundo bordo curvo atrás do lado direito do coração.'],
  ['s_hampton', 'Bossa de Hampton', 'Opacidade em cunha encostada à pleura, com o vértice arredondado para o hilo.'],
  ['s_westermark', 'Sinal de Westermark', 'Zona do pulmão mais transparente, com poucos vasos.'],
  ['s_fleischner', 'Sinal de Fleischner', 'Artéria pulmonar central dilatada.'],
  ['s_luva', 'Dedo de luva', 'Opacidades tubulares ramificadas, do hilo para a periferia.'],
  ['s_cimitarra', 'Sinal da cimitarra', 'Opacidade tubular curva ao lado do coração direito, em direcção ao diafragma.'],
  ['s_silhueta', 'Sinal da silhueta', 'Um bordo do coração, da aorta ou do diafragma deixa de se ver.',
    'a lesão toca na estrutura cujo bordo se perdeu. Coração direito: lobo médio. Coração esquerdo: língula. Diafragma: lobo inferior. Botão aórtico: lobo superior esquerdo.'],
  ['s_hilo', 'Vasos do hilo visíveis através da massa', 'Os vasos distinguem-se dentro da opacidade.',
    'a massa está à frente ou atrás do hilo, e não no próprio hilo.'],
  ['s_cervico', 'Massa nítida acima da clavícula', 'O bordo superior da massa mediastínica vê-se bem acima da clavícula.',
    'a massa é do mediastino posterior. Se o bordo se perder ao nível da clavícula, é provavelmente anterior.'],
];
const REGRAS = [
  { nome: 'Pneumotórax', achados: ['Pneumotórax'], sinais: ['s_linha', 's_sulco'], clinica: ['dorsubita', 'trauma'], urgente: true,
    confirmar: 'Procure a linha pleural nos ápices; a ecografia ajuda. Se houver instabilidade hemodinâmica, trate como hipertensivo sem esperar por imagem.' },
  { nome: 'Alargamento do mediastino, a esclarecer', achados: ['Alargamento do mediastino'], clinica: ['dorsubita', 'trauma'], urgenteCom: ['dorsubita', 'trauma'],
    diferencial: 'dissecção ou rotura da aorta, massa mediastínica, adenopatias, efeito da incidência AP',
    confirmar: 'Com dor súbita ou traumatismo, peça angio-TC urgente. Sem eles, repita em PA com boa inspiração.' },
  { nome: 'Insuficiência cardíaca com congestão pulmonar', achados: ['Edema pulmonar'], clinica: ['ortopneia'],
    tambem: (forte, sinal) => forte('Cardiomegalia') && (sinal('Edema pulmonar') || sinal('Derrame pleural')),
    diferencial: 'sobrecarga de volume, insuficiência renal, SDRA, pneumonia bilateral',
    confirmar: 'Exame clínico, ECG, ecocardiograma e BNP, se disponível.' },
  { nome: 'Pneumonia', achados: ['Pneumonia', 'Consolidação', 'Opacidade pulmonar', 'Infiltrado'], sinais: ['s_bronco', 's_cissura'], clinica: ['febre'],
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
  { nome: 'Atelectasia', achados: ['Atelectasia'], sinais: ['s_luft', 's_pico'], excluiCom: 'Atelectasia por provável massa central', clinica: [],
    diferencial: 'rolhão de secreções, corpo estranho, obstrução tumoral, inspiração insuficiente',
    confirmar: 'Procure sinais de perda de volume. Se persistir, investigue obstrução brônquica.' },
  { nome: 'Hérnia do hiato', achados: ['Hérnia do hiato'], clinica: [], confirmar: 'Incidência lateral ou estudo contrastado.' },
  // Só a partir de sinais vistos pelo clínico: o modelo não avalia estas situações
  { nome: 'Tromboembolismo pulmonar', achados: [], sinais: ['s_hampton', 's_westermark', 's_fleischner'], clinica: ['dorsubita', 'dispneia', 'hemoptise'], urgente: true,
    diferencial: 'pneumonia, enfisema, hipertensão pulmonar',
    confirmar: 'Avalie a probabilidade clínica (Wells) e peça D-dímeros ou angio-TC conforme o resultado. Uma radiografia normal não exclui.' },
  { nome: 'Pneumomediastino', achados: [], sinais: ['s_diafragma', 's_naclerio'], clinica: ['dorsubita', 'trauma'], urgente: true,
    diferencial: 'rotura do esófago, rotura traqueobrônquica, pneumopericárdio',
    confirmar: 'Pergunte por vómitos, traumatismo ou endoscopia recentes e procure enfisema subcutâneo. Peça TC do tórax; se suspeitar de rotura do esófago, estudo contrastado.' },
  { nome: 'Atelectasia por provável massa central', achados: [], sinais: ['s_golden'], clinica: ['hemoptise', 'peso', 'tabaco'],
    diferencial: 'neoplasia do pulmão, adenopatias, tumor benigno', confirmar: 'TC do tórax e broncoscopia.' },
  { nome: 'Lesão cavitada com conteúdo', achados: [], sinais: ['s_crescente'], clinica: ['hemoptise', 'tbprevia'],
    diferencial: 'aspergiloma em cavidade antiga, aspergilose invasiva se houver imunossupressão, tuberculose, quisto hidático, abcesso, neoplasia cavitada',
    confirmar: 'TC do tórax e exame da expectoração, incluindo pesquisa de tuberculose.' },
  { nome: 'Aumento da aurícula esquerda', achados: [], sinais: ['s_duplo'], clinica: ['dispneia', 'ortopneia'],
    diferencial: 'doença da válvula mitral', confirmar: 'Auscultação, ECG e ecocardiograma.' },
  { nome: 'Impactação mucoide dos brônquios', achados: [], sinais: ['s_luva'], clinica: [],
    diferencial: 'aspergilose broncopulmonar alérgica, asma, fibrose quística, obstrução por tumor ou corpo estranho', confirmar: 'TC do tórax.' },
  { nome: 'Drenagem venosa pulmonar anómala', achados: [], sinais: ['s_cimitarra'], clinica: [],
    confirmar: 'Ecocardiograma e angio-TC.' },
];

/* indices: { nome do achado: 0 a 100 }; clinica: Set de chaves de CLINICA e de SINAIS */
function formularHipoteses(indices, clinica) {
  const forte = n => Math.floor(indices[n]) >= 60, sinal = n => indices[n] >= 50;
  const rotulo = k => CLINICA.find(c => c[0] === k)[1].toLowerCase().replace('vih', 'VIH');
  let lista = [];
  for (const r of REGRAS) {
    const fortes = r.achados.filter(forte), sinais = r.achados.filter(sinal), apoio = r.clinica.filter(k => clinica.has(k));
    const vistos = (r.sinais || []).filter(k => clinica.has(k)).map(k => SINAIS.find(s => s[0] === k)[1]);
    const extra = !!r.tambem && r.tambem(forte, sinal);
    if (!vistos.length && !fortes.length && !extra && !(sinais.length && apoio.length)) continue;
    const base = extra ? ['Cardiomegalia', ...['Edema pulmonar', 'Derrame pleural'].filter(sinal)] : sinais;
    const nivel = vistos.length ? 4 : fortes.length || extra ? (apoio.length ? 3 : 2) : 1;
    lista.push({
      nome: r.nome, nivel, urgente: !!r.urgente || (r.urgenteCom || []).some(k => clinica.has(k)), exclui: r.excluiCom,
      indice: Math.max(0, ...base.map(n => indices[n])), diferencial: r.diferencial, confirmar: r.confirmar,
      apoio: vistos.concat(base.map(n => `${n.toLowerCase()} (${Math.floor(indices[n])})`), apoio.map(rotulo)),
    });
  }
  lista = lista.filter(h => !h.exclui || !lista.some(o => o.nome === h.exclui));
  lista.sort((a, b) => b.nivel - a.nivel || b.urgente - a.urgente || b.indice - a.indice);

  // Rastreio por sintomas: tosse prolongada ou hemoptise; dois sintomas gerais; ou qualquer dos quatro sintomas numa pessoa com VIH
  const sintomas = ['tosse2', 'hemoptise', 'tosse', 'febre', 'peso', 'suores'].filter(k => clinica.has(k) && !(k === 'tosse' && clinica.has('tosse2')));
  const gerais = ['tosse', 'febre', 'peso', 'suores'].filter(k => clinica.has(k));
  const tb = clinica.has('tosse2') || clinica.has('hemoptise') || (gerais.length >= 2 && (clinica.has('peso') || clinica.has('suores'))) || (clinica.has('vih') && sintomas.length > 0);
  const localizacao = SINAIS.filter(s => s[3] && clinica.has(s[0])).map(s => `${s[1]}: ${s[3]}`);
  return { lista, localizacao, tuberculose: tb ? sintomas.concat(clinica.has('vih') ? ['vih'] : [], clinica.has('tbprevia') ? ['tbprevia'] : []).map(rotulo) : null };
}
if (typeof module !== 'undefined') module.exports = { formularHipoteses, REGRAS, CLINICA, SINAIS };
