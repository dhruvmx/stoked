import json
import sys
import wave
import numpy as np
import sherpa_onnx as so

with wave.open(sys.argv[1], "rb") as wav:
    samples = np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2")
config = so.OfflineSpeakerDiarizationConfig(
    segmentation=so.OfflineSpeakerSegmentationModelConfig(
        pyannote=so.OfflineSpeakerSegmentationPyannoteModelConfig(
            model="segmentation.onnx", window_shift_ratio=0.1
        )
    ),
    embedding=so.SpeakerEmbeddingExtractorConfig(model="embedding.onnx"),
    clustering=so.FastClusteringConfig(num_clusters=-1, threshold=0.5),
    min_duration_on=0.3, min_duration_off=0.5,
)
diarizer = so.OfflineSpeakerDiarization(config)
turns = diarizer.process(samples.astype(np.float32) / 32768).sort_by_start_time()
print(json.dumps([[r.start, r.end, r.speaker] for r in turns]))
