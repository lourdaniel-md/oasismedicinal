'use strict';
/* Hipóteses diagnósticas por regras explícitas: achados do modelo + dados clínicos + sinais vistos pelo clínico.
   Uma hipótese só aparece com um achado forte (índice >= 60), ou com um achado fraco (50 a 59)
   apoiado por um dado clínico específico, ou com um sinal clássico assinalado pelo clínico. A tuberculose é a excepção: baseia-se nos sintomas ou nos sinais assinalados, nunca no modelo. */
const CLINICA = [
  ['febre', 'Febre'], ['tosse', 'Tosse'], ['tosse2', 'Tosse há 2 semanas ou mais'], ['hemoptise', 'Expectoração com sangue'],
  ['peso', 'Perda de peso'], ['suores', 'Suores nocturnos'], ['dispneia', 'Falta de ar'], ['ortopneia', 'Ortopneia ou edemas'],
  ['dorsubita', 'Dor torácica súbita'], ['trauma', 'Traumatismo torácico'], ['tabaco', 'Tabagismo'], ['vih', 'VIH'], ['tbprevia', 'Tuberculose anterior'],
  ['hta', 'Hipertensão arterial'], ['sopro', 'Sopro cardíaco ou febre reumática'],
];
/* Imagens básicas e sinais clássicos que o clínico reconhece na radiografia frontal; o modelo não os detecta.
   Sinais clássicos resumidos de: Kumaresh A et al., J Clin Imaging Sci 2015;5:43 (doi 10.4103/2156-7514.161977)
   e Algın O et al., Diagn Interv Radiol 2011;17:18-29 (doi 10.4261/1305-3825.DIR.2901-09.1).
   O quarto elemento existe nos sinais que só localizam a lesão e, por isso, não geram hipótese. */
const SINAIS = [
  // Pulmão, pleura, coração e mediastino: curso c.i.c. e aulas de imagiologia citadas no README
  ['s_infiltrado', 'Infiltrado ou consolidação', 'Aumento de densidade no pulmão, muitas vezes limitado por uma cissura.'],
  ['s_apices', 'Infiltrado ou cavidade nos ápices', 'Alteração na parte superior de um ou dos dois pulmões.'],
  ['s_cavidade', 'Cavidade fora dos ápices', 'Lesão com ar no centro, com ou sem nível líquido.'],
  ['s_nodulo', 'Nódulo (até 3 cm)', 'Lesão arredondada e bem limitada. Meça o maior diâmetro na chapa ou no ficheiro original.'],
  ['s_massa', 'Massa (mais de 3 cm)', 'Lesão que ocupa espaço, com mais de 3 cm de diâmetro.'],
  ['s_volume', 'Perda de volume', 'Densidade aumentada, com cissura, mediastino ou diafragma desviados para esse lado.'],
  ['s_alveolar', 'Padrão alveolar difuso', 'Opacidades algodonosas, que confluem, nos dois pulmões.'],
  ['s_intersticial', 'Padrão intersticial difuso', 'Linhas ou rede fina nos dois pulmões.'],
  ['s_micronodular', 'Padrão nodular difuso', 'Muitos nódulos pequenos espalhados pelos dois pulmões.'],
  ['s_transparente', 'Transparência difusa aumentada', 'Pulmões grandes e escuros, com diafragmas baixos e achatados.'],
  ['s_menisco', 'Menisco no seio costofrénico', 'Líquido que sobe em curva junto à parede, ou diafragma aplanado.'],
  ['s_extra', 'Massa com ângulo aberto para a parede', 'A massa forma com a parede um ângulo obtuso.',
    'sugere origem fora do pulmão, na pleura ou na parede. Um ângulo agudo sugere origem no pulmão.'],
  ['s_ict', 'Índice cardiotorácico acima de 0,5', 'Meça só em PA: largura máxima do coração a dividir pela largura interna do tórax.'],
  ['s_congestao', 'Congestão pulmonar', 'Vasos dilatados nos campos superiores, hilos mal definidos ou linhas B de Kerley.'],
  ['s_mitral', 'Configuração mitral', 'Bordo esquerdo do coração rectificado ou convexo na parte média.'],
  ['s_aortica', 'Configuração aórtica', 'Cintura do coração marcada, com a ponta desviada para baixo e para fora.'],
  ['s_globoso', 'Coração globoso', 'Sombra cardíaca grande e arredondada dos dois lados, em forma de garrafa.'],
  ['s_aorta', 'Aorta alargada', 'Botão aórtico, aorta ascendente ou descendente mais largos do que o esperado.'],
  ['s_hilar', 'Aumento do hilo ou do mediastino', 'Hilo grande ou deformado, ou contorno do mediastino com efeito de massa.'],
  // Sinais clássicos (os dois artigos)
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
/* Título de cada grupo e o seu primeiro sinal, pela ordem de SINAIS */
const GRUPOS = { s_infiltrado: 'Pulmão', s_menisco: 'Pleura', s_ict: 'Coração e mediastino', s_bronco: 'Sinais clássicos' };
/* Falhas técnicas que o clínico assinala e o que podem falsear */
const TECNICA = [
  ['q_ap', 'AP ou em decúbito', 'o coração e o mediastino parecem maiores, e um derrame ou um pneumotórax pode passar despercebido.'],
  ['q_rodada', 'Rodada', 'as apófises espinhosas não estão a meio das clavículas. O mediastino e os hilos podem parecer alargados, e um pulmão mais escuro do que o outro.'],
  ['q_inspiracao', 'Pouco inspirada', 'vêem-se menos de 10 arcos costais posteriores. O coração parece maior e as bases mais densas, o que pode imitar pneumonia ou edema.'],
  ['q_branca', 'Pouco penetrada (branca)', 'não se vê nada através do coração. Podem surgir falsos infiltrados e perder-se lesões atrás do coração.'],
  ['q_preta', 'Muito penetrada (preta)', 'não se vêem os vasos nos campos pulmonares. Podem perder-se nódulos, infiltrados e um pneumotórax.'],
  ['q_mexida', 'Mexida ou desfocada', 'perdem-se lesões pequenas e linhas finas, como a do pneumotórax.'],
  ['q_incompleta', 'Incompleta', 'faltam os ápices, os seios costofrénicos ou parte da parede. O que ficou de fora não foi avaliado.'],
];
const REGRAS = [
  { nome: 'Pneumotórax', achados: ['Pneumotórax'], sinais: ['s_linha', 's_sulco'], clinica: ['dorsubita', 'trauma'], urgente: true,
    confirmar: 'Procure a linha pleural nos ápices; a ecografia ajuda. Se houver instabilidade hemodinâmica, trate como hipertensivo sem esperar por imagem.' },
  { nome: 'Alargamento do mediastino, a esclarecer', achados: ['Alargamento do mediastino'], sinais: ['s_aorta'], clinica: ['dorsubita', 'trauma'], urgenteCom: ['dorsubita', 'trauma'],
    diferencial: 'aneurisma, dissecção ou rotura da aorta, massa mediastínica, adenopatias, efeito da incidência AP',
    confirmar: 'Com dor súbita ou traumatismo, peça angio-TC urgente. Sem eles, repita em PA com boa inspiração.' },
  { nome: 'Insuficiência cardíaca com congestão pulmonar', achados: ['Edema pulmonar'], sinais: ['s_congestao'], clinica: ['ortopneia'],
    tambem: (forte, sinal) => forte('Cardiomegalia') && (sinal('Edema pulmonar') || sinal('Derrame pleural')),
    diferencial: 'sobrecarga de volume, insuficiência renal, SDRA, pneumonia bilateral',
    confirmar: 'Exame clínico, ECG, ecocardiograma e BNP, se disponível.' },
  { nome: 'Pneumonia', achados: ['Pneumonia', 'Consolidação', 'Opacidade pulmonar', 'Infiltrado'], sinais: ['s_infiltrado', 's_bronco', 's_cissura'], clinica: ['febre'],
    diferencial: 'tuberculose, atelectasia, edema, hemorragia, neoplasia',
    confirmar: 'Correlacione com a auscultação, a saturação e a gravidade clínica. Se não melhorar com o tratamento, reavalie e investigue tuberculose.' },
  { nome: 'Derrame pleural', achados: ['Derrame pleural'], sinais: ['s_menisco'], clinica: ['dispneia', 'ortopneia'],
    diferencial: 'tuberculose pleural, derrame parapneumónico ou empiema, insuficiência cardíaca, neoplasia',
    confirmar: 'Ecografia pleural. Pondere toracocentese diagnóstica se for unilateral ou houver febre.' },
  { nome: 'Lesão pulmonar focal, a esclarecer', achados: ['Massa', 'Nódulo', 'Lesão pulmonar'], sinais: ['s_nodulo'], excluiCom: 'Massa pulmonar, neoplasia a excluir', clinica: ['hemoptise', 'peso', 'tabaco'],
    diferencial: 'neoplasia, tuberculoma, granuloma, abcesso, metástase',
    confirmar: 'Exclua primeiro o mamilo, uma lesão da pele e uma calcificação costal. Depois compare com exames anteriores e peça TC do tórax.' },
  { nome: 'Fractura costal', achados: ['Fractura'], clinica: ['trauma'],
    confirmar: 'Palpação dirigida. Exclua pneumotórax e hemotórax associados.' },
  { nome: 'Cardiomegalia, a esclarecer', achados: ['Cardiomegalia'], sinais: ['s_ict'], clinica: ['ortopneia'], excluiCom: 'Insuficiência cardíaca com congestão pulmonar',
    diferencial: 'cardiopatia hipertensiva, miocardiopatia, valvulopatia, derrame pericárdico, efeito da incidência AP',
    confirmar: 'Meça o índice cardiotorácico em PA e peça ecocardiograma.' },
  { nome: 'Enfisema ou DPOC', achados: ['Enfisema'], sinais: ['s_transparente'], clinica: ['tabaco'], confirmar: 'Espirometria com broncodilatador.' },
  { nome: 'Alterações fibróticas ou sequelas', achados: ['Fibrose', 'Espessamento pleural'], clinica: ['tbprevia'],
    diferencial: 'sequelas de tuberculose, doença intersticial, pneumoconiose',
    confirmar: 'Compare com exames anteriores. As sequelas não excluem tuberculose activa.' },
  { nome: 'Atelectasia', achados: ['Atelectasia'], sinais: ['s_volume', 's_luft', 's_pico'], excluiCom: 'Atelectasia por provável massa central', clinica: [],
    diferencial: 'rolhão de secreções, corpo estranho, obstrução tumoral, inspiração insuficiente',
    confirmar: 'Procure sinais de perda de volume. Se persistir, investigue obstrução brônquica.' },
  { nome: 'Hérnia do hiato', achados: ['Hérnia do hiato'], clinica: [], confirmar: 'Incidência lateral ou estudo contrastado.' },
  // Só a partir de sinais vistos pelo clínico: o modelo não avalia estas situações
  { nome: 'Tuberculose pulmonar', achados: [], sinais: ['s_apices'], prioritaria: true, clinica: ['tosse2', 'hemoptise', 'febre', 'peso', 'suores', 'vih', 'tbprevia'],
    diferencial: 'sequelas de tuberculose, pneumonia, abcesso, neoplasia do ápice, infecção por fungos',
    confirmar: 'Teste molecular rápido (Xpert MTB/RIF) na expectoração e teste de VIH, segundo o protocolo nacional. Proteja os contactos até ao resultado.' },
  { nome: 'Massa pulmonar, neoplasia a excluir', achados: [], sinais: ['s_massa'], prioritaria: true, clinica: ['hemoptise', 'peso', 'tabaco'],
    diferencial: 'tuberculoma, abcesso, quisto hidático, pneumonia redonda, metástase',
    confirmar: 'Compare com exames anteriores e peça TC do tórax com contraste. Pondere biópsia.' },
  { nome: 'Doença alveolar difusa, a esclarecer', achados: [], sinais: ['s_alveolar'], clinica: ['dispneia', 'febre', 'ortopneia', 'vih'], urgente: true,
    diferencial: 'edema pulmonar, pneumonia bilateral, SDRA, pneumocistose se houver VIH, hemorragia alveolar',
    confirmar: 'Meça a saturação e a gravidade de imediato. Procure sinais de insuficiência cardíaca e de infecção.' },
  { nome: 'Padrão nodular difuso, a esclarecer', achados: [], sinais: ['s_micronodular'], prioritaria: true, clinica: ['febre', 'peso', 'suores', 'vih'],
    diferencial: 'tuberculose miliar, metástases, infecção por fungos, silicose, sarcoidose',
    confirmar: 'Exclua primeiro tuberculose miliar: Xpert MTB/RIF e teste de VIH. Depois, TC do tórax.' },
  { nome: 'Doença intersticial difusa, a esclarecer', achados: [], sinais: ['s_intersticial'], clinica: ['dispneia', 'vih'],
    diferencial: 'edema intersticial, pneumocistose se houver VIH, pneumonia viral, fibrose pulmonar, linfangite carcinomatosa',
    confirmar: 'Distinga início agudo de crónico. TC de alta resolução e provas de função respiratória se for crónico.' },
  { nome: 'Derrame pericárdico, a excluir', achados: [], sinais: ['s_globoso'], clinica: ['dispneia', 'vih'], urgente: true,
    diferencial: 'miocardiopatia dilatada, doença de várias válvulas; se houver derrame, considere pericardite tuberculosa',
    confirmar: 'Ecocardiograma. Procure hipotensão, turgescência jugular e pulso paradoxal, que sugerem tamponamento.' },
  { nome: 'Sobrecarga do ventrículo esquerdo', achados: [], sinais: ['s_aortica'], clinica: ['hta', 'sopro', 'dispneia'],
    diferencial: 'cardiopatia hipertensiva, estenose ou insuficiência aórtica', confirmar: 'Tensão arterial, auscultação, ECG e ecocardiograma.' },
  { nome: 'Tromboembolismo pulmonar', achados: [], sinais: ['s_hampton', 's_westermark', 's_fleischner'], clinica: ['dorsubita', 'dispneia', 'hemoptise'], urgente: true,
    diferencial: 'pneumonia, enfisema, hipertensão pulmonar',
    confirmar: 'Avalie a probabilidade clínica (Wells) e peça D-dímeros ou angio-TC conforme o resultado. Uma radiografia normal não exclui.' },
  { nome: 'Pneumomediastino', achados: [], sinais: ['s_diafragma', 's_naclerio'], clinica: ['dorsubita', 'trauma'], urgente: true,
    diferencial: 'rotura do esófago, rotura traqueobrônquica, pneumopericárdio',
    confirmar: 'Pergunte por vómitos, traumatismo ou endoscopia recentes e procure enfisema subcutâneo. Peça TC do tórax; se suspeitar de rotura do esófago, estudo contrastado.' },
  { nome: 'Atelectasia por provável massa central', achados: [], sinais: ['s_golden'], clinica: ['hemoptise', 'peso', 'tabaco'],
    diferencial: 'neoplasia do pulmão, adenopatias, tumor benigno', confirmar: 'TC do tórax e broncoscopia.' },
  { nome: 'Lesão cavitada, a esclarecer', achados: [], sinais: ['s_cavidade', 's_crescente'], prioritaria: true, clinica: ['tosse2', 'hemoptise', 'peso', 'suores', 'tbprevia'],
    diferencial: 'tuberculose, abcesso, quisto hidático, neoplasia cavitada, aspergiloma em cavidade antiga, aspergilose invasiva se houver imunossupressão',
    confirmar: 'Pesquise tuberculose na expectoração (Xpert MTB/RIF) e proteja os contactos até ao resultado. Depois, TC do tórax.' },
  { nome: 'Adenopatias ou massa do hilo ou do mediastino', achados: [], sinais: ['s_hilar'], clinica: ['peso', 'suores', 'tabaco', 'vih'],
    diferencial: 'tuberculose ganglionar, linfoma, neoplasia do pulmão, sarcoidose, artérias pulmonares dilatadas, rotação do doente',
    confirmar: 'Confirme que a radiografia não está rodada, veja a incidência lateral e peça TC do tórax com contraste.' },
  { nome: 'Aumento da aurícula esquerda', achados: [], sinais: ['s_mitral', 's_duplo'], clinica: ['sopro', 'dispneia', 'ortopneia'],
    diferencial: 'doença da válvula mitral', confirmar: 'Auscultação, ECG e ecocardiograma.' },
  { nome: 'Impactação mucoide dos brônquios', achados: [], sinais: ['s_luva'], clinica: [],
    diferencial: 'aspergilose broncopulmonar alérgica, asma, fibrose quística, obstrução por tumor ou corpo estranho', confirmar: 'TC do tórax.' },
  { nome: 'Drenagem venosa pulmonar anómala', achados: [], sinais: ['s_cimitarra'], clinica: [],
    confirmar: 'Ecocardiograma e angio-TC.' },
];

/* indices: { nome do achado: 0 a 100 }; clinica: Set de chaves de CLINICA, SINAIS e TECNICA */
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
      nome: r.nome, nivel, urgente: !!r.urgente || (r.urgenteCom || []).some(k => clinica.has(k)), exclui: r.excluiCom, prioritaria: !!r.prioritaria,
      indice: Math.max(0, ...base.map(n => indices[n])), diferencial: r.diferencial, confirmar: r.confirmar,
      apoio: vistos.concat(base.map(n => `${n.toLowerCase()} (${Math.floor(indices[n])})`), apoio.map(rotulo)),
    });
  }
  lista = lista.filter(h => !h.exclui || !lista.some(o => o.nome === h.exclui));
  // Entre hipóteses com o mesmo apoio, primeiro as que não se podem falhar
  lista.sort((a, b) => b.nivel - a.nivel || b.urgente - a.urgente || b.prioritaria - a.prioritaria || b.indice - a.indice);

  // Rastreio por sintomas: tosse prolongada ou hemoptise; dois sintomas gerais; ou qualquer dos quatro sintomas numa pessoa com VIH
  const sintomas = ['tosse2', 'hemoptise', 'tosse', 'febre', 'peso', 'suores'].filter(k => clinica.has(k) && !(k === 'tosse' && clinica.has('tosse2')));
  const gerais = ['tosse', 'febre', 'peso', 'suores'].filter(k => clinica.has(k));
  const tb = clinica.has('tosse2') || clinica.has('hemoptise') || (gerais.length >= 2 && (clinica.has('peso') || clinica.has('suores'))) || (clinica.has('vih') && sintomas.length > 0);
  const localizacao = SINAIS.filter(s => s[3] && clinica.has(s[0])).map(s => `${s[1]}: ${s[3]}`);
  const cautelas = TECNICA.filter(q => clinica.has(q[0])).map(q => `${q[1]}: ${q[2]}`);
  return { lista, localizacao, cautelas, tuberculose: tb && !lista.some(h => h.nome === 'Tuberculose pulmonar') ? sintomas.concat(clinica.has('vih') ? ['vih'] : [], clinica.has('tbprevia') ? ['tbprevia'] : []).map(rotulo) : null };
}
if (typeof module !== 'undefined') module.exports = { formularHipoteses, REGRAS, CLINICA, SINAIS, TECNICA, GRUPOS };
