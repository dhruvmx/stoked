import sys
import numpy as np
import sherpa_onnx

engine = sherpa_onnx.OfflineRecognizer.from_transducer(
    encoder="encoder.onnx", decoder="decoder.onnx", joiner="joiner.onnx",
    tokens="tokens.txt", num_threads=4, model_type="nemo_transducer",
    feature_dim=128)
stream = engine.create_stream()
stream.accept_waveform(16000, np.frombuffer(sys.stdin.buffer.read(), dtype="<f4"))
engine.decode_stream(stream)
print(stream.result.text)
