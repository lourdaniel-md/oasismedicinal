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

## Limitações conhecidas

- O modelo é instável perto do limiar: uma deslocação de 1 píxel chegou a mudar um índice em 23 pontos. A média reduz a oscilação, mas não a elimina.
- Numa fotografia simulada, 7 dos 18 achados trocaram de lado do limiar em relação ao ficheiro original.
- Sem validação em fotografias reais, na população local, em crianças ou em incidências laterais.
- Não abre ficheiros DICOM.

Ao trocar o modelo ou `vendor/`, mude `VERSAO` em `sw.js`.
