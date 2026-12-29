# Leitor de RX do tórax

Página estática de apoio à leitura de radiografias frontais do tórax em adultos, por fotografia ou ficheiro. A análise corre no navegador. A imagem não é enviada nem guardada.

**Não é um dispositivo médico certificado e não está validado para uso clínico.** Não avalia tuberculose.

## Experimentar

Na raiz do repositório, `python3 -m http.server`, e abrir `http://localhost:8000/leitor-rx/`. Não há passo de compilação. Num servidor público, o modo sem internet exige HTTPS.

## Modelo

- DenseNet-121 `densenet121-res224-all` do [TorchXRayVision](https://github.com/mlmed/torchxrayvision) (Apache 2.0), treinado em NIH, PadChest, CheXpert, MIMIC-CXR, Open-I e RSNA. Alguns destes conjuntos restringem o uso comercial: confirme antes de comercializar.
- `modelo/exportar.py` gera o `torax.onnx`.
- `vendor/` contém o onnxruntime-web 1.31.1 (MIT).
- O índice usa os limiares de operação do TorchXRayVision: 50 é o limiar, não uma probabilidade. É a média de 9 enquadramentos (`worker.js`).

## Hipóteses diagnósticas

`hipoteses.js` junta os achados do modelo aos sintomas assinalados, com regras fixas. Exige um achado com índice 60 ou mais, ou um sinal fraco (50 a 59) apoiado por um sintoma específico. A tuberculose só é proposta a partir dos sintomas ou de sinais assinalados pelo clínico. O clínico pode também assinalar 48 sinais e imagens básicas, que geram ou reforçam hipóteses, e 7 falhas técnicas, que mostram o que pode estar falseado. As imagens básicas, a qualidade técnica e a sequência de leitura seguem o Curso de Radiologia Torácica (c.i.c.), Conceitos básicos, e as aulas de Imagiologia do Aparelho Respiratório (C. Belo), Imagiologia Cardiovascular e Radiologia das Pneumonias e Tuberculose (2014). Foram completados com J. Vargas Romero (Radiología de tórax), C. Pedrosa (Hilio pulmonar, 2024), E. Naretto (Radiografía de tórax patológica) e H. Rosas-Lavado (Rev Peru Radiol, 2012). Nódulo: até 3 cm; massa: mais de 3 cm. O modelo não mede lesões. Quanto aos sinais clássicos, o modelo **não** os detecta: os artigos de onde foram resumidos (Kumaresh et al., 2015, doi 10.4103/2156-7514.161977; Algın et al., 2011, doi 10.4261/1305-3825.DIR.2901-09.1) mostram só uma ou duas radiografias por sinal, com setas, o que não chega para treinar nem para testar. Não foram copiadas figuras. Ficaram de fora os sinais de TC, de perfil e do timo.

As regras precisam de revisão clínica e não foram validadas em doentes.

## Limitações conhecidas

- O modelo é instável perto do limiar: uma deslocação de 1 píxel chegou a mudar um índice em 23 pontos. A média reduz a oscilação, mas não a elimina.
- Numa fotografia simulada, 7 dos 18 achados trocaram de lado do limiar em relação ao ficheiro original.
- Sem validação em fotografias reais, na população local, em crianças ou em incidências laterais.
- Não abre ficheiros DICOM.

Ao trocar o modelo ou `vendor/`, mude `VERSAO` em `sw.js`.

## Tuberculose: experiência feita, não incluída

Em Dezembro de 2026 foi treinado um detector sobre este modelo (reajuste do último bloco do DenseNet-121) com os conjuntos públicos da NLM de Shenzhen (662) e Montgomery (138). **Não foi incluído, por não ser seguro.**

| Teste | AUC (IC 95%) | Sensibilidade | Especificidade |
|---|---|---|---|
| Treino em Shenzhen, teste em Montgomery | 0,91 (0,85–0,95) | 83% | 78% |
| O mesmo, com fotografias simuladas | 0,88 (0,81–0,92) | 71% | 84% |
| Treino em Montgomery, teste em Shenzhen | 0,83 (0,79–0,86) | 81% | 66% |
| O mesmo, com fotografias simuladas | 0,77 (0,73–0,80) | 76% | 57% |

- O limiar foi fixado para 90% de sensibilidade nos dados do hospital de treino. No outro hospital não se manteve.
- Em 54 radiografias de Indiana (EUA) sem tuberculose, 44 delas normais, deu positivo em 94% a 100%. Essas imagens têm o contraste realçado, o que pode explicar parte do erro.
- Os dados de treino só comparam tuberculose com tórax normal. Não foi possível medir os falsos positivos noutras doenças pulmonares.

Para avançar são precisas radiografias locais, com confirmação bacteriológica e com outras doenças pulmonares, e aprovação ética. As imagens da NLM não podem ser redistribuídas e não estão neste repositório.

Fonte dos dados: National Library of Medicine, National Institutes of Health, Bethesda, MD, EUA, e Shenzhen No.3 People's Hospital, Guangdong Medical College, Shenzhen, China. Jaeger S et al., IEEE Trans Med Imaging 2014;33(2):233-45. Candemir S et al., IEEE Trans Med Imaging 2014;33(2):577-90.
