"""Crossword fill vocabulary: common English words (3-9 letters) with a frequency score, from the wordfreq package
(MIT; data CC BY-SA). Only used to choose fill words; every clue is written by hand. Writes data/crossword/words.txt
as "WORD zipf" lines. One-time: runs when this file changes or from the "Run workflow" button."""
import os, re
# Only real dictionary words (SCOWL's american-english, lowercase entries): drops names and abbreviations
DICT = "/usr/share/dict/american-english"
real = {l.strip() for l in open(DICT) if re.fullmatch(r"[a-z]+", l.strip())}
from wordfreq import top_n_list, zipf_frequency

out = os.path.join(os.path.dirname(__file__), "..", "data", "crossword", "words.txt")
os.makedirs(os.path.dirname(out), exist_ok=True)
seen, rows = set(), []
for w in top_n_list("en", 120000):
    if not re.fullmatch(r"[a-z]{3,9}", w) or w in seen or w not in real: continue
    seen.add(w); rows.append((w.upper(), zipf_frequency(w, "en")))
with open(out, "w") as f:
    for w, z in rows: f.write(f"{w} {z:.2f}\n")
print(len(rows), "words")
