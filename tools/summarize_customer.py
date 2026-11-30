"""Summarize anonymous CSV exports from the Etiketka customer pilot."""
import argparse
from collections import Counter
import csv
from pathlib import Path
from statistics import median
from uuid import UUID

FIELDS = ("session", "assignment", "trial", "case", "mode", "catalog",
          "choice", "correct", "elapsed_ms", "searches")
GROUPS = (
    {"bereg-2": "bereg", "dolina-0": "dolina", "reka-1": "reka", "unknown-label-0": "absent"},
    {"kamen-2": "kamen", "les-0": "les", "sklon-1": "sklon", "unknown-label-1": "absent"},
)
CHOICES = {choice for group in GROUPS for choice in group.values()} | {"skipped"}


def read_session(path):
    with path.open(newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)
        if reader.fieldnames != list(FIELDS):
            raise ValueError(f"{path.name}: неизвестный формат")
        rows = list(reader)
    if len(rows) != 8:
        raise ValueError(f"{path.name}: ожидается 8 заданий")
    session = UUID(rows[0]["session"])
    assignment = int(rows[0]["assignment"]) - 1
    if not 0 <= assignment < 4:
        raise ValueError(f"{path.name}: неизвестная последовательность")
    order = (0, 1) if assignment < 2 else (1, 0)
    modes = ("photo", "text") if assignment % 2 == 0 else ("text", "photo")
    seen = set()
    for i, row in enumerate(rows):
        group = order[i // 4]
        expected = GROUPS[group].get(row["case"])
        target_type = "outside" if expected == "absent" else "known"
        correct = row["choice"] == expected
        if (row["session"] != str(session) or int(row["assignment"]) != assignment + 1
                or int(row["trial"]) != i + 1 or not expected or row["case"] in seen
                or row["mode"] != modes[group] or row["catalog"] != target_type
                or row["choice"] not in CHOICES or int(row["correct"]) != correct):
            raise ValueError(f"{path.name}: неверные данные в задании {i + 1}")
        row["elapsed_ms"] = int(row["elapsed_ms"])
        row["searches"] = int(row["searches"])
        if (row["elapsed_ms"] < 0 or row["searches"] < 0
                or (row["searches"] == 0 and row["choice"] != "skipped")):
            raise ValueError(f"{path.name}: неверное время или число поисков в задании {i + 1}")
        row["correct"] = correct
        seen.add(row["case"])
    return session, assignment + 1, rows


def known_times(rows, mode):
    return [row["elapsed_ms"] for row in rows
            if row["mode"] == mode and row["catalog"] == "known" and row["correct"]]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+", type=Path)
    args = parser.parse_args()
    try:
        sessions = [read_session(path) for path in args.files]
        if len({session for session, _, _ in sessions}) != len(sessions):
            raise ValueError("одна и та же сессия передана несколько раз")
    except (OSError, ValueError, TypeError) as error:
        parser.error(str(error))

    orders = Counter(assignment for _, assignment, _ in sessions)
    rows = [row for _, _, session in sessions for row in session]
    print(f"Полных сессий: {len(sessions)}. Последовательности: {', '.join(f'{i}={orders[i]}' for i in range(1, 5))}.")
    for mode, name in (("photo", "Фото"), ("text", "Текст")):
        selected = [row for row in rows if row["mode"] == mode]
        times = known_times(selected, mode)
        outside = [row for row in selected if row["catalog"] == "outside"]
        false_matches = sum(row["choice"] not in {"absent", "skipped"} for row in outside)
        skipped = sum(row["choice"] == "skipped" for row in outside)
        print(f"{name}: верных карточек {len(times)}/{3 * len(sessions)}, "
              f"медиана верных открытий {f'{median(times) / 1000:.2f} с' if times else '—'}.")
        print(f"  Вне каталога: верных отказов {sum(row['correct'] for row in outside)}/{len(outside)}, "
              f"ложных выборов {false_matches}, пропусков {skipped}.")
    paired_changes = []
    for _, _, session in sessions:
        photo, text = (known_times(session, mode) for mode in ("photo", "text"))
        if photo and text and median(text) > 0:
            paired_changes.append((median(photo) / median(text) - 1) * 100)
    if paired_changes:
        print(f"Медиана парного изменения времени (фото к тексту): {median(paired_changes):+.1f}% "
              f"по {len(paired_changes)} сессиям с верными открытиями в обоих режимах.")
    print("Поиск по синтетическому каталогу. Интерпретируйте время вместе с правильностью и объёмом выборки.")


if __name__ == "__main__":
    main()
