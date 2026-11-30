"""Summarize complete pilot sessions, one CSV export per participant."""
import argparse
import csv
from pathlib import Path
from statistics import median

FIELDS = ("sequence", "trial", "case_id", "visible_initial", "target_rank",
          "target", "choice", "expanded", "correct", "elapsed_ms")
MODES = (3, 5)


def read_session(path):
    with path.open(newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)
        if reader.fieldnames != list(FIELDS):
            raise ValueError(f"{path.name}: неизвестный формат CSV")
        rows = list(reader)
    if len(rows) != 12 or len({row["case_id"] for row in rows}) != 12:
        raise ValueError(f"{path.name}: нужны 12 разных заданий")

    sequence = rows[0]["sequence"]
    if sequence not in {"A", "B"} or any(row["sequence"] != sequence for row in rows):
        raise ValueError(f"{path.name}: некорректная последовательность")
    expected_modes = (3,) * 6 + (5,) * 6
    if sequence == "B":
        expected_modes = expected_modes[::-1]
    try:
        for i, (row, mode) in enumerate(zip(rows, expected_modes), start=1):
            numeric = ("trial", "visible_initial", "target_rank", "expanded", "correct", "elapsed_ms")
            row.update({field: int(row[field]) for field in numeric})
            rank = row["target_rank"]
            expanded = row["expanded"]
            correct = row["choice"] == row["target"] or (row["choice"] == "absent" and rank == 0)
            if (row["trial"] != i or row["visible_initial"] != mode or not 0 <= rank <= 5
                    or expanded not in (0, 1) or (mode == 5 and expanded)
                    or (mode == 3 and not expanded
                        and (row["choice"] == "absent" or (correct and rank > 3)))
                    or row["correct"] != correct or row["elapsed_ms"] < 0):
                raise ValueError
    except (TypeError, ValueError):
        raise ValueError(f"{path.name}: некорректное задание {i}") from None
    return sequence, rows


def durations(rows, mode):
    return [row["elapsed_ms"] for row in rows if row["visible_initial"] == mode and row["correct"]]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+", type=Path, help="Один CSV на участника")
    args = parser.parse_args()
    try:
        contents = [path.read_bytes() for path in args.files]
        if len(set(contents)) != len(contents):
            raise ValueError("один и тот же CSV передан несколько раз")
        sessions = [read_session(path) for path in args.files]
    except (OSError, ValueError) as error:
        parser.error(str(error))

    rows = [row for _, session in sessions for row in session]
    count_a = sum(sequence == "A" for sequence, _ in sessions)
    print(f"Сессий: {len(sessions)} (A: {count_a}, B: {len(sessions) - count_a}).")
    for mode in MODES:
        times = durations(rows, mode)
        total = len(rows) // 2
        typical = f"{median(times) / 1000:.2f} с" if times else "—"
        print(f"{mode} карточки сразу: {len(times)}/{total} верных, медиана верных ответов {typical}.")
    expanded = sum(row["expanded"] for row in rows)
    print(f"В режиме трёх карточек раскрытие использовано {expanded}/{len(rows) // 2} раз.")

    differences = []
    for _, session in sessions:
        three, five = (durations(session, mode) for mode in MODES)
        if three and five:
            differences.append(median(three) - median(five))
    if differences:
        print(f"Парная разница медиан (три минус пять): {median(differences) / 1000:+.2f} с "
              f"по {len(differences)} сессиям с верными ответами в обоих режимах.")
    print("Время выбора по коду. Ускорение поиска по фото и конверсию этот пилот не измеряет.")


if __name__ == "__main__":
    main()
