"""Reads text on stdin and saves it as spoken audio (a .wav file) with Kokoro,
an open-source text-to-speech model (Apache 2.0) that runs on this computer.
Used by demo/voice.ts. Usage: python speak.py out.wav < text.txt

Set up once, in frontend/demo/kokoro (downloads about 350 MB):
    uv venv --python 3.12 .venv
    uv pip install --python .venv/bin/python kokoro soundfile
    uv pip uninstall --python .venv/bin/python spacy-curated-transformers curated-transformers
(the last line removes an optional package that breaks with recent PyTorch)"""

import os
import sys

import numpy as np
import soundfile
from kokoro import KPipeline

VOICE = os.environ.get("KOKORO_VOICE", "af_heart")  # an American female voice, the most natural one
SPEED = float(os.environ.get("KOKORO_SPEED", "1.0"))

text = sys.stdin.read().strip()
pipeline = KPipeline(lang_code="a" if VOICE[0] == "a" else "b", repo_id="hexgrad/Kokoro-82M")
pieces = [audio for _, _, audio in pipeline(text, voice=VOICE, speed=SPEED)]
soundfile.write(sys.argv[1], np.concatenate(pieces), 24000)  # Kokoro speaks at 24 kHz
