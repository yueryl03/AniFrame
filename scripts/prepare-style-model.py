"""Adapt an original Model Zoo opset-9 file for variable-size camera crops.

Optional developer tool. Install onnx and pass the source and output paths.
The two converted models are included in AniFrame.
"""
import argparse
import hashlib
from pathlib import Path

import onnx

SOURCES = {
    "fa646dedade881243f8d5a2ceb7de2b93675b21fc24f7482894ac4851a9a0a47",
    "9d11a3529d1e547da6ae07201d93484dbab2ec0a3614535752c8f40f0fe2968a",
}

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
data = args.source.read_bytes()
if hashlib.sha256(data).hexdigest() not in SOURCES:
    parser.error("Expected an original Mosaic or Candy opset-9 ONNX Model Zoo file.")

model = onnx.load_from_string(data)
graph = model.graph
weights = {weight.name for weight in graph.initializer}
for entry in list(graph.input):
    if entry.name in weights:
        graph.input.remove(entry)
for entry in [graph.input[0], graph.output[0]]:
    dims = entry.type.tensor_type.shape.dim
    dims[2].dim_param = "height"
    dims[3].dim_param = "width"
onnx.checker.check_model(model)
onnx.save(model, args.output)
