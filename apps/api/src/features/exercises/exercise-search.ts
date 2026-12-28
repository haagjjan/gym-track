import { sql, type RawBuilder } from "kysely";
import type { ExerciseListFilters } from "./exercise.repository.js";
import { effectiveRegions, primaryRegionPredicate } from "./exercise-regions.repository.js";

/** Search text, matched against name, alias, typo, equipment, muscle group or muscle region. */
export function exerciseSearchPredicate(filters: ExerciseListFilters): RawBuilder<boolean> {
  const search = searchText(filters);
  return sql<boolean>`(
    lower(exercises.name) like ${`%${search}%`}
    or ${aliasNamePredicate(filters.searchAliases)}
    or similarity(lower(exercises.name), ${search}) >= ${searchSimilarityThreshold(search)}
    or lower(coalesce(exercises.equipment, '')) like ${`%${search}%`}
    or exists (
      select 1
      from exercise_muscle_groups emg
      join muscle_groups mg on mg.id = emg.muscle_group_id
      where emg.exercise_id = exercises.id
        and lower(mg.name) like ${`%${search}%`}
    )
    or ${regionNamePredicate(search)}
  )`;
}

/** Exact name, alias, prefix, contains, typo, then muscle or equipment. */
export function searchRelevance(filters: ExerciseListFilters): RawBuilder<number> {
  const search = searchText(filters);
  return sql<number>`case
    when lower(exercises.name) = ${search} then 0
    when ${aliasNamePredicate(filters.searchAliases)} then 1
    when lower(exercises.name) like ${`${search}%`} then 2
    when lower(exercises.name) like ${`%${search}%`} then 3
    when similarity(lower(exercises.name), ${search}) >= ${searchSimilarityThreshold(search)} then 4
    else 5 end`;
}

export function searchSimilarity(filters: ExerciseListFilters): RawBuilder<number> {
  return sql<number>`similarity(lower(exercises.name), ${searchText(filters)})`;
}

/**
 * Coarse relevance for the "most done" order, so exercises the user has done
 * can lead among similar matches: the exact name, then the name or a primary
 * muscle, then typos, secondary muscles and equipment.
 */
export function searchMatchStrength(filters: ExerciseListFilters): RawBuilder<number> {
  const search = searchText(filters);
  return sql<number>`case
    when lower(exercises.name) = ${search} then 0
    when ${aliasNamePredicate(filters.searchAliases)}
      or lower(exercises.name) like ${`%${search}%`}
      or exists (
        select 1
        from exercise_muscle_groups emg
        join muscle_groups mg on mg.id = emg.muscle_group_id
        where emg.exercise_id = exercises.id
          and emg.role = 'PRIMARY'
          and lower(mg.name) like ${`%${search}%`}
      )
      or ${regionNamePredicate(search, "PRIMARY")} then 1
    else 2 end`;
}

/** 0 when a filtered muscle region is a primary muscle of the exercise, else 1. */
export function regionFilterStrength(regionIds: string[]): RawBuilder<number> {
  return sql<number>`case when ${primaryRegionPredicate(sql.ref("exercises.id"), regionIds)} then 0 else 1 end`;
}

/** Ignores spaces and hyphens, so "sidedelts" and "side-delts" find Side delts. */
function regionNamePredicate(search: string, role?: "PRIMARY"): RawBuilder<boolean> {
  const compact = search.replace(/[^a-z0-9]/g, "");
  if (compact.length < 3) return sql<boolean>`false`;
  return sql<boolean>`exists (
    select 1 from ${effectiveRegions(sql.ref("exercises.id"))} region
    where regexp_replace(lower(region.name), '[^a-z0-9]', '', 'g') like ${`%${compact}%`}
      ${role ? sql`and region.role = ${role}` : sql``}
  )`;
}

function aliasNamePredicate(aliases: string[]): RawBuilder<boolean> {
  if (aliases.length === 0) return sql<boolean>`false`;
  return sql<boolean>`lower(exercises.name) in (${sql.join(
    aliases.map((alias) => sql`${alias.toLowerCase()}`)
  )})`;
}

function searchText(filters: ExerciseListFilters): string {
  return filters.search?.toLowerCase() ?? "";
}

function searchSimilarityThreshold(search: string): number {
  if (search.length <= 3) return 0.62;
  if (search.length <= 5) return 0.45;
  return 0.32;
}
