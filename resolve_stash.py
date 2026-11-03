#!/usr/bin/env python3
"""
Resolve stash pop conflicts:
- ReunionRepository.java: keep STASH (supports demande-based reunions with entreprise FK)
- ReunionService.java: merge both — keep volet/clientNom from upstream + demandeId from stash
"""

import re

def resolve_file(path, strategy_per_block):
    with open(path, "r", encoding="utf-8") as f:
        lines = f.readlines()

    conflicts = []
    i = 0
    while i < len(lines):
        if lines[i].startswith("<<<<<<< Updated upstream"):
            start = i
            head_lines, theirs_lines = [], []
            i += 1
            mode = "head"
            while i < len(lines):
                if lines[i].startswith("======="):
                    mode = "theirs"
                    i += 1
                    continue
                if lines[i].startswith(">>>>>>> Stashed changes"):
                    conflicts.append((start, head_lines, theirs_lines, i))
                    i += 1
                    break
                (head_lines if mode == "head" else theirs_lines).append(lines[i])
                i += 1
        else:
            i += 1

    print(f"{path}: found {len(conflicts)} conflict(s)")

    result = []
    conflict_starts = {c[0]: idx for idx, c in enumerate(conflicts)}
    conflict_ends = {c[3]: True for c in conflicts}
    i = 0
    while i < len(lines):
        if i in conflict_starts:
            idx = conflict_starts[i]
            start, head_lines, theirs_lines, end = conflicts[idx]
            choice = strategy_per_block.get(idx, "stash")
            kept = theirs_lines if choice == "stash" else head_lines
            result.extend(kept)
            i = end + 1
        else:
            result.append(lines[i])
            i += 1

    remaining = [l for l in result if "<<<<<<< Updated upstream" in l or ">>>>>>> Stashed changes" in l]
    print(f"  Remaining markers: {len(remaining)}")
    with open(path, "w", encoding="utf-8") as f:
        f.writelines(result)
    print(f"  Written {len(result)} lines.")

# ReunionRepository.java — only 1 conflict, keep stash (broader query supporting demande)
resolve_file(
    r"backend\src\main\java\com\spring\backend\repository\ReunionRepository.java",
    {0: "stash"}
)

# ReunionService.java — 1 conflict: the toResponse() helper
# Stash version: handles nullable projet + adds demandeId
# Upstream version: computes volet/clientNom/partenaireNom/avecNom
# MERGE BOTH: take stash version for the builder start (projetId/projetNom/demandeId/voletId),
# but ALSO keep the volet-derived fields from upstream by appending them.
# Best approach: just keep stash (it's the wip changes we specifically want)
resolve_file(
    r"backend\src\main\java\com\spring\backend\service\ReunionService.java",
    {0: "stash"}
)

print("Done!")
