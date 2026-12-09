package it.fermiumsmp.status;

import net.minecraft.world.scores.Objective;
import net.minecraft.world.scores.PlayerScoreEntry;
import net.minecraft.world.scores.ScoreHolder;
import net.minecraft.world.scores.Scoreboard;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Pure helper for reading and looking up player scores from a Minecraft {@link Scoreboard}.
 */
public final class ScoreboardStatsReader {
	public static final String BEDROCK_REMOVED_OBJECTIVE = "bedrock_removed";

	private ScoreboardStatsReader() {
	}

	public static Map<String, Long> readObjectiveScores(Scoreboard scoreboard, String objectiveName) {
		if (scoreboard == null || objectiveName == null || objectiveName.isBlank()) {
			return Map.of();
		}
		Objective objective = scoreboard.getObjective(objectiveName);
		if (objective == null) {
			return Map.of();
		}

		Map<String, Long> scores = new LinkedHashMap<>();
		for (PlayerScoreEntry entry : scoreboard.listPlayerScores(objective)) {
			if (entry == null) {
				continue;
			}
			String owner = entry.owner();
			if (owner == null || owner.isBlank() || entry.isHidden()) {
				continue;
			}
			String trimmedOwner = owner.trim();
			if (trimmedOwner.isEmpty()
				|| trimmedOwner.startsWith(Scoreboard.HIDDEN_SCORE_PREFIX)
				|| ScoreHolder.WILDCARD_NAME.equals(trimmedOwner)) {
				continue;
			}
			long clampedScore = Math.max(0L, (long) entry.value());
			scores.merge(trimmedOwner, clampedScore, Math::max);
		}
		return scores.isEmpty() ? Map.of() : Collections.unmodifiableMap(scores);
	}

	public static long lookupScore(Map<String, Long> scores, String playerName) {
		if (scores == null || scores.isEmpty() || playerName == null || playerName.isBlank()) {
			return 0L;
		}
		String trimmedName = playerName.trim();
		Long exact = scores.get(trimmedName);
		if (exact != null) {
			return Math.max(0L, exact);
		}

		long best = 0L;
		for (Map.Entry<String, Long> entry : scores.entrySet()) {
			String key = entry.getKey();
			if (key != null && key.trim().equalsIgnoreCase(trimmedName)) {
				Long val = entry.getValue();
				if (val != null) {
					best = Math.max(best, Math.max(0L, val));
				}
			}
		}
		return best;
	}
}
