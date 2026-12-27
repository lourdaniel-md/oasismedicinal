"""Gera torax.onnx a partir do DenseNet-121 "all" do TorchXRayVision.

    pip install torch torchvision torchxrayvision onnx
    python exportar.py
"""
import numpy as np, onnx, torch, torch.nn.functional as F, torchxrayvision as xrv
from onnx import TensorProto, helper, numpy_helper

m = xrv.models.DenseNet(weights="densenet121-res224-all").eval()


class ComMapa(torch.nn.Module):
    """Devolve os logits e o mapa de activação por classe (18 x 7 x 7)."""

    def forward(self, x):
        cam = F.conv2d(F.relu(m.features(x)), m.classifier.weight[:, :, None, None], m.classifier.bias)
        return cam.mean((2, 3)), cam


torch.onnx.export(ComMapa().eval(), torch.zeros(1, 1, 224, 224), "torax.onnx", input_names=["x"],
                  output_names=["logits", "cam"], opset_version=17, dynamo=False)

# Pesos guardados em float16 (metade do tamanho) e convertidos para float32 ao carregar
o = onnx.load("torax.onnx")
pesos, casts = [], []
for i in o.graph.initializer:
    a = numpy_helper.to_array(i)
    if a.dtype == np.float32 and a.size > 64 and np.abs(a).max() < 65000:
        pesos.append(numpy_helper.from_array(a.astype(np.float16), i.name + "_h"))
        casts.append(helper.make_node("Cast", [i.name + "_h"], [i.name], to=TensorProto.FLOAT))
    else:
        pesos.append(i)
nos = casts + list(o.graph.node)
del o.graph.initializer[:], o.graph.node[:]
o.graph.initializer.extend(pesos)
o.graph.node.extend(nos)
onnx.checker.check_model(o)
onnx.save(o, "torax.onnx")
