from __future__ import annotations

from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class LlmConfig(BaseModel):
    base_url: Optional[str] = None
    api_key: Optional[str] = None
    model: Optional[str] = None
    temperature: float = 0.7


class CreateSessionBody(BaseModel):
    human_seat: int = Field(ge=0, le=6)
    seed: Optional[int] = None
    llm: Optional[LlmConfig] = None
    mock_llm: bool = False


class PlayerPublic(BaseModel):
    seat: int
    role: Optional[str] = None
    is_human: bool
    alive: bool


class SessionView(BaseModel):
    session_id: str
    phase: str
    day_index: int
    human_seat: int
    public_events: List[dict]
    players_summary: List[PlayerPublic]
    my_role: Optional[str] = None
    my_faction: Optional[Literal["wolf", "good"]] = None
    wolf_mates: Optional[List[int]] = None
    seer_checks: Optional[List[dict]] = None
    inner_monologues: dict = Field(default_factory=dict)
    waiting: Optional[dict] = None
    winner: Optional[Literal["wolf", "good"]] = None
    role_reveal: Optional[List[PlayerPublic]] = None
    vote_ballots: Dict[int, int] = Field(default_factory=dict)
    vote_order: List[int] = Field(default_factory=list)
    error: Optional[str] = None


class StepBody(BaseModel):
    human_seat: int = Field(ge=0, le=6)


class ActionSpeech(BaseModel):
    human_seat: int = Field(ge=0, le=6)
    text: str


class ActionPick(BaseModel):
    human_seat: int = Field(ge=0, le=6)
    target_seat: int = Field(ge=0, le=6)


class ActionVote(BaseModel):
    human_seat: int = Field(ge=0, le=6)
    target_seat: int = Field(ge=0, le=6)
