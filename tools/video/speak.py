"""
Speaks a list of sentences with one voice of piper, for make.cjs. The voice is loaded once.

    python speak.py <voice.onnx> <length scale> < sentences.json

The list on standard input: [{"text": "...", "file": "out.wav"}, ...]
"""
import json
import os
import sys
import wave

try:
    from piper_tts import PiperVoice, SynthesisConfig
except ImportError:  # Before piper 2.0 the package had another name.
    from piper import PiperVoice, SynthesisConfig


def main() -> None:
    model, length_scale = sys.argv[1], float(sys.argv[2])
    voice = PiperVoice.load(model)
    settings = SynthesisConfig(length_scale=length_scale)
    for sentence in json.load(sys.stdin):
        # Under another name until it is whole: a file that is there counts as made.
        half = sentence["file"] + ".part"
        with wave.open(half, "wb") as sound:
            voice.synthesize_wav(sentence["text"], sound, syn_config=settings)
        os.replace(half, sentence["file"])


if __name__ == "__main__":
    main()
