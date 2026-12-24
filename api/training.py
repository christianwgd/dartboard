"""Training games: sessions are sent once they are finished, and never count as matches."""
import uuid

from django.shortcuts import get_object_or_404
from django.utils import timezone
from ninja import Status

from api.schemas import ErrorOut, TrainingIn, TrainingOut, TrainingSessionOut
from games import training
from games.doubles import double_rates
from games.models import TrainingSession
from player.models import Player

SESSION_LIMIT = 500


def _may_change(user, session):
    return user.is_staff or user.pk in (session.created_by_id, session.player.user_id)


def _session_out(user, session):
    return TrainingSessionOut(
        id=session.pk, drill=session.drill, variant=session.variant, score=session.score, hits=session.hits,
        darts=len(session.darts), finishedAt=session.finished_at, canDelete=_may_change(user, session),
    )


def player_training(request, player_id: int):
    """The finished training sessions of a player, and how often each double hits in X01 matches."""
    player = get_object_or_404(Player, pk=player_id)
    sessions = TrainingSession.objects.filter(player=player).select_related('player')[:SESSION_LIMIT]
    return Status(200, TrainingOut(
        playerId=player.pk, sessions=[_session_out(request.user, s) for s in sessions],
        doubles=double_rates(player.pk),
    ))


def save_session(request, session_id: uuid.UUID, payload: TrainingIn):
    """Store a finished session. The client picks the id, so sending it again is safe."""
    player = Player.objects.filter(pk=payload.playerId, computer_average=None).first()
    if player is None:
        return Status(400, ErrorOut(detail='This player does not exist.'))
    before = TrainingSession.objects.filter(pk=session_id).select_related('player').first()
    if before and not _may_change(request.user, before):
        return Status(403, ErrorOut(detail='You are not allowed to do this.'))
    darts = [[d.segment, d.multiplier] for d in payload.darts]
    try:
        drill = training.Drill(
            payload.drill, level=payload.level, finishes=tuple(payload.finishes), target=payload.target,
            ring=payload.ring,
        )
        result = training.judge(drill, darts)
    except ValueError as error:
        text = str(error)
        return Status(400, ErrorOut(detail=f'{text[0].upper()}{text[1:]}.'))
    config = {}
    if drill.name == training.CHECKOUT:
        config = {'level': drill.level, 'finishes': list(drill.finishes)}
    elif drill.name == training.NUMBER:
        config = {'target': drill.target, 'ring': drill.ring}
    values = {
        'player': player, 'drill': drill.name, 'variant': drill.variant, 'config': config, 'darts': darts,
        'score': result.score, 'hits': result.hits, 'finished_at': min(payload.finishedAt, timezone.now()),
    }
    session, _ = TrainingSession.objects.update_or_create(
        pk=session_id, defaults=values, create_defaults={**values, 'created_by': request.user},
    )
    return Status(200, _session_out(request.user, session))


def delete_session(request, session_id: uuid.UUID):
    """Delete a session (its player, whoever recorded it, or staff). One that does not exist is fine too."""
    session = TrainingSession.objects.filter(pk=session_id).select_related('player').first()
    if session is None:
        return Status(204, None)
    if not _may_change(request.user, session):
        return Status(403, ErrorOut(detail='You are not allowed to do this.'))
    session.delete()
    return Status(204, None)


def register(api):
    failures = {401: ErrorOut, 403: ErrorOut}
    api.get(
        '/training/players/{player_id}', response={200: TrainingOut, 401: ErrorOut, 404: ErrorOut},
        tags=['training'], operation_id='training_player',
    )(player_training)
    api.put(
        '/training/sessions/{session_id}', response={200: TrainingSessionOut, 400: ErrorOut, **failures},
        tags=['training'], operation_id='training_save',
    )(save_session)
    api.delete(
        '/training/sessions/{session_id}', response={204: None, **failures},
        tags=['training'], operation_id='training_delete',
    )(delete_session)
