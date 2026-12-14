export type ExpansionState = 'open' | 'closed' | 'follows-current-page';

export const isExpanded = (
    state: ExpansionState,
    containsCurrentPage: boolean,
): boolean =>
    state === 'follows-current-page' ? containsCurrentPage : state === 'open';
