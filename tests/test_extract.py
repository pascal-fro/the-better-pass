import sys, pathlib
import numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).parents[1] / "pipeline"))
from extract import intended, option_features, future_xg

M = np.array([[90., 40.], [80., 10.]])
def test_short_failed_pass_is_matched_by_direction(): assert intended(np.array([70., 40.]), np.array([78., 40.]), M) == 0
def test_pass_to_nobody(): assert intended(np.array([70., 40.]), np.array([50., 70.]), M) == -1
def test_offside_uses_second_last_opponent():
    opp = np.array([[119., 40.], [100., 30.], [95., 50.]]); s = np.array([85., 40.])
    _, off, _ = option_features(s, False, np.array([[104., 40.], [99., 40.]]), opp, True); assert list(off) == [True, False]
def test_opponent_in_lane_is_seen():
    opp = np.array([[80., 40.], [110., 5.], [118., 40.]]); F, _, shut = option_features(np.array([70., 40.]), False, M, opp, True)
    assert F[0, 8] < .1 and F[0, 9] == 1 and F[1, 9] == 0 and list(shut) == [True, False]
def test_future_xg_sides_and_window():
    def e(t, team, xg=None): return dict(period=1, minute=0, second=t, team=dict(id=team), type=dict(name="Shot" if xg else "Pass"), shot=dict(type=dict(name="Open Play"), statsbomb_xg=xg))
    a, b = future_xg([e(0, 1), e(10, 1, .2), e(12, 2, .1), e(30, 1, .9)])(0, False); assert abs(a - .2) < 1e-9 and abs(b - .1) < 1e-9
def test_opponent_at_the_feet_closes_only_his_side():
    opp = np.array([[70.8, 40.], [110., 5.], [118., 40.]]); _, _, shut = option_features(np.array([70., 40.]), False, np.array([[90., 40.], [50., 40.]]), opp, True)
    assert list(shut) == [True, False]
def test_funnel_same_gap_is_open_near_the_passer_and_closed_far_away():
    f = lambda x: option_features(np.array([70., 40.]), False, np.array([[100., 40.]]), np.array([[x, 42.], [110., 5.], [118., 40.]]), True)[2][0]
    assert not f(72.) and f(90.)
