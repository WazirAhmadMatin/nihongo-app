"""FSRS-6: when will this card be forgotten? (https://github.com/open-spaced-repetition)

A learned card has two numbers: stability, the days until the chance of remembering it falls to 90%, and
difficulty, from 1 to 10. An answer changes both, depending on how likely it was to be right: a card
remembered long after its day was better known than we thought, so it goes further.

The weights W are the standard ones, fitted on the reviews of many thousands of Anki users. The formulas are
those of py-fsrs 6 and of Anki (tests/test_memory.py holds numbers from py-fsrs); they are short enough
to keep here instead of adding a package. No database here: userdb.schedule uses it on the cards.
Grades: 0 Again, 1 Hard, 2 Good, 3 Easy.
"""
from math import exp, expm1
from typing import Optional

W = (0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629,
     1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542)
RETENTION = 0.9                  # a card comes back when this is the chance of still knowing it
LONGEST = 3650                   # days
_FACTOR = 0.9 ** (-1 / W[20]) - 1


def recall(stability: float, days: float) -> float:
    """The chance of remembering a card `days` after its last review"""
    return (1 + _FACTOR * days / stability) ** -W[20]


def interval(stability: float) -> int:
    """Days until the next review"""
    days = stability / _FACTOR * (RETENTION ** (-1 / W[20]) - 1)
    return min(max(round(days), 1), LONGEST)


def _difficulty(d: float) -> float:
    return min(max(d, 1.0), 10.0)


def _first_difficulty(grade: int) -> float:
    return W[4] - exp(W[5] * grade) + 1


def review(state: Optional[tuple], grade: int, days: float) -> tuple[float, float]:
    """(stability, difficulty) after an answer. state: the same pair before it, None for a new card.
    days: since the last review, 0 on the same day."""
    if state is None:
        return W[grade], _difficulty(_first_difficulty(grade))
    s, d = state
    if days < 1:                                          # again on the same day: it moves little
        grow = exp(W[17] * (grade - 2 + W[18])) * s ** -W[19]
        new = s * (grow if grade == 0 else max(grow, 1.0))
    elif grade == 0:
        new = min(W[11] * d ** -W[12] * ((s + 1) ** W[13] - 1) * exp(W[14] * (1 - recall(s, days))),
                  s / exp(W[17] * W[18]))
    else:
        new = s * (1 + exp(W[8]) * (11 - d) * s ** -W[9] * expm1(W[10] * (1 - recall(s, days)))
                   * (W[15] if grade == 1 else W[16] if grade == 3 else 1))
    harder = d + (10 - d) / 9 * -W[6] * (grade - 2)
    return max(new, 0.001), _difficulty(W[7] * _first_difficulty(3) + (1 - W[7]) * harder)


def from_sm2(days: float, ease: float) -> tuple[float, float]:
    """The state of a card from the app's first schedule (SM-2: a wait that grew `ease` times with each Good),
    converted as Anki does it: remembered on its day, it goes about as far as it would have gone there."""
    s = max(days, W[0])
    return s, _difficulty(11 - (ease - 1) / (exp(W[8]) * s ** -W[9] * expm1(W[10] * 0.1)))
