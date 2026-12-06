import numpy as np

from benchmark_cli.fire_forecast import PENTADS, history_baseline, pentad


def test_pentad_edges():
    assert list(pentad(np.array([1, 5, 6, 365, 366]))) == [0, 0, 1, 72, 72]


def test_baseline_never_sees_the_year_it_predicts():
    rng = np.random.default_rng(0)
    fire = (rng.random((6, PENTADS, 40)) < 0.1).astype(np.uint8)
    before = history_baseline(fire, 4)
    fire[4:] = 1 - fire[4:]  # change the predicted year and everything after it
    assert np.array_equal(before, history_baseline(fire, 4))
    assert before.min() > 0 and before.max() < 1
