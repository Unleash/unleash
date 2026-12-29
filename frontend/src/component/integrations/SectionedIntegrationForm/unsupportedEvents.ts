import type { IAutocompleteBoxOption } from 'component/common/AutocompleteBox/AutocompleteBox';

export const findUnsupportedEvents = (
    offeredEvents: string[],
    selectedEvents: string[],
): string[] => selectedEvents.filter((event) => !offeredEvents.includes(event));

export const unsupportedEventsError = (
    unsupportedEvents: string[],
): string | undefined =>
    unsupportedEvents.length > 0
        ? `This integration does not support: ${unsupportedEvents.map((event) => `"${event}"`).join(', ')}. Remove ${unsupportedEvents.length === 1 ? 'it' : 'them'} to save.`
        : undefined;

export const toEventOptions = (
    offeredEvents: string[],
    unsupportedEvents: string[],
): IAutocompleteBoxOption[] => [
    ...unsupportedEvents.map((event) => ({
        value: event,
        label: `${event} (not supported)`,
    })),
    ...offeredEvents
        .map((event) => ({ value: event, label: event }))
        .sort((a, b) => a.label.localeCompare(b.label)),
];
