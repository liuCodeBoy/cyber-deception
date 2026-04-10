from __future__ import annotations

import random
from typing import TYPE_CHECKING, List, Optional

if TYPE_CHECKING:
    from app.game.models import Role


def deal_roles(seat_count: int = 7, seed: Optional[int] = None) -> List["Role"]:
    from app.game.models import Role

    if seed is not None:
        rng = random.Random(seed)
    else:
        rng = random.Random()

    roles = (
        [Role.WEREWOLF, Role.WEREWOLF]
        + [Role.SEER]
        + [Role.VILLAGER] * (seat_count - 3)
    )
    assert len(roles) == seat_count
    rng.shuffle(roles)
    return roles
