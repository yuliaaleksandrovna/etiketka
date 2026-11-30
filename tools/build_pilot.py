"""Extract anonymized trial lists from the pinned Qwen experiment."""
import json
from pathlib import Path
from urllib.request import urlopen

SOURCE = (
    "https://raw.githubusercontent.com/zoLikeCode/lct_2026_wine/"
    "1107d3c9f3c073f4cdc9f536ba6890e72579c404/ml/qwen_finetune/results/"
    "gpu_20260929_run1/run1_summary.json"
)
VARIANT = "D  несколько эталонов"
# Three pairs at rank 2, one pair at rank 3, one pair at rank 5,
# and one pair with the right card absent.
QUOTAS = {2: 6, 3: 2, 5: 2, 0: 2}


def main():
    with urlopen(SOURCE, timeout=25) as response:
        rows = json.load(response)["rows"]

    groups = {rank: [] for rank in QUOTAS}
    used_targets = set()
    for row in rows:
        answer = row[VARIANT]
        target = row["true"]
        if answer["pred"] == target or target in used_targets:
            continue
        candidates = answer["top5"]
        if len(candidates) != 5 or len(set(candidates)) != 5:
            continue
        rank = candidates.index(target) + 1 if target in candidates else 0
        if rank not in groups or len(groups[rank]) == QUOTAS[rank]:
            continue
        used_targets.add(target)
        groups[rank].append((target, candidates))

    assert all(len(groups[rank]) == count for rank, count in QUOTAS.items())
    ids = {}
    pairs = []
    for rank, cases in groups.items():
        for offset in range(0, len(cases), 2):
            pair = []
            for target, candidates in cases[offset:offset+2]:
                # Keep the rank and identity mapping without copying labels or photos.
                for slug in [*candidates, target]:
                    ids.setdefault(slug, f"{101 + len(ids)}")
                pair.append({"target": ids[target], "candidates": [ids[slug] for slug in candidates]})
            pairs.append(pair)
    output = Path(__file__).resolve().parents[1] / "pilot" / "cases.js"
    output.write_text("window.pilotPairs = " + json.dumps(pairs, separators=(",", ":")) + ";\n")


if __name__ == "__main__":
    main()
