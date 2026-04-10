from app.game import engine as eng
from app.game.models import Phase, Role


def _roles() -> list[Role]:
    return [
        Role.WEREWOLF,
        Role.WEREWOLF,
        Role.SEER,
        Role.VILLAGER,
        Role.VILLAGER,
        Role.VILLAGER,
        Role.VILLAGER,
    ]


def test_wolf_mismatch_no_kill() -> None:
    st = eng.create_game(6, role_assignment=_roles())
    assert st.phase == Phase.NIGHT_WOLF
    eng.submit_wolf_pick(st, 0, 3)
    eng.submit_wolf_pick(st, 1, 4)
    assert st.phase == Phase.NIGHT_SEER
    assert st.pending_kill is None
    eng.submit_seer_pick(st, 2, 3)
    assert st.players[3].alive


def test_single_wolf_kill() -> None:
    roles = _roles()
    roles[1] = Role.VILLAGER
    st = eng.create_game(6, role_assignment=roles)
    eng.submit_wolf_pick(st, 0, 3)
    assert st.phase == Phase.NIGHT_SEER
    eng.submit_seer_pick(st, 2, 4)
    assert st.players[3].alive is False


def test_good_wins_when_all_wolves_dead() -> None:
    st = eng.create_game(0, role_assignment=_roles())
    st.players[0].alive = False
    st.players[1].alive = False
    assert eng.check_winner(st) == "good"
