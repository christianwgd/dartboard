from django.contrib import admin
from django.utils.translation import gettext_lazy as _

from games.models import Dart, Leg, Match, MatchPlayer, TrainingSession, Turn


class MatchPlayerInline(admin.TabularInline):
    model = MatchPlayer
    extra = 0
    raw_id_fields = ['player']


class LegInline(admin.TabularInline):
    model = Leg
    extra = 0
    show_change_link = True


@admin.register(Match)
class MatchAdmin(admin.ModelAdmin):
    list_display = ['created_at', 'mode', 'league', 'players_display', 'status', 'winner']
    list_filter = ['mode', 'status', 'league']
    date_hierarchy = 'created_at'
    list_select_related = ['league', 'winner__user']
    readonly_fields = ['created_at', 'legacy_id']
    inlines = [MatchPlayerInline, LegInline]

    def get_queryset(self, request):
        return super().get_queryset(request).prefetch_related('players__player__user')

    @admin.display(description=_('Players'))
    def players_display(self, obj):
        return ', '.join(str(mp.player) for mp in sorted(obj.players.all(), key=lambda mp: mp.seat))


class DartInline(admin.TabularInline):
    model = Dart
    extra = 0
    readonly_fields = ['points']


@admin.register(Turn)
class TurnAdmin(admin.ModelAdmin):
    list_display = ['leg', 'ord', 'player', 'total', 'remaining_after', 'is_bust', 'is_checkout', 'created_at']
    list_filter = ['is_bust', 'is_checkout', 'legacy']
    list_select_related = ['leg__match', 'player__user']
    readonly_fields = ['id', 'created_at']
    inlines = [DartInline]


@admin.register(TrainingSession)
class TrainingSessionAdmin(admin.ModelAdmin):
    list_display = ['finished_at', 'player', 'drill', 'variant', 'score', 'hits']
    list_filter = ['drill']
    list_select_related = ['player__user']
    raw_id_fields = ['player', 'created_by']
