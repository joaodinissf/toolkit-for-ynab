import fuzzysort from 'fuzzysort';
import type { CommandDestination } from './types';

function directNameRank(destination: CommandDestination, query: string) {
  const normalizedName = destination.name.toLocaleLowerCase();
  if (normalizedName === query) return 3;
  if (normalizedName.startsWith(query)) return 2;
  if (normalizedName.includes(query)) return 1;
  return 0;
}

export function searchDestinations(
  query: string,
  destinations: CommandDestination[],
): CommandDestination[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) {
    // The builders already emit destinations grouped by kind in display order.
    return destinations;
  }

  return Array.from(
    fuzzysort.go<CommandDestination>(normalizedQuery, destinations, {
      key: 'searchText',
      threshold: -10000,
    }),
  )
    .map((result) => ({ result, rank: directNameRank(result.obj, normalizedQuery) }))
    .sort((left, right) => {
      if (right.rank !== left.rank) {
        return right.rank - left.rank;
      }

      const scoreDifference = right.result.score - left.result.score;
      if (scoreDifference !== 0) {
        return scoreDifference;
      }

      return left.result.obj.order - right.result.obj.order;
    })
    .map(({ result }) => result.obj);
}
