import type { JSX } from 'react';
import { vi } from 'vitest';
import type { FlightRecorder } from '@unleash/sdk-flight-recorder';
import { EventTrackerContext } from 'contexts/EventTrackerContext';
import { FlightRecorderContext } from 'contexts/FlightRecorderContext';
import type { CustomEvents } from 'utils/trackingEvents';
import { render } from './testRenderer.tsx';

export const fakeFlightRecorder = (
    record: FlightRecorder['record'] = () => {},
) =>
    ({
        record,
        flush: async () => {},
        close: async () => {},
    }) as unknown as FlightRecorder;

export const renderWithTracking = (
    ui: JSX.Element,
    options?: Parameters<typeof render>[1],
) => {
    const trackEvent = vi.fn();
    const view = render(
        <FlightRecorderContext.Provider value={fakeFlightRecorder()}>
            <EventTrackerContext.Provider value={{ trackEvent }}>
                {ui}
            </EventTrackerContext.Provider>
        </FlightRecorderContext.Provider>,
        options,
    );
    const trackedProps = (eventName: CustomEvents) =>
        trackEvent.mock.calls
            .filter(([event]) => event === eventName)
            .map(([, options]) => options.props);
    return { ...view, trackEvent, trackedProps };
};
