import { BrowserRouter } from 'react-router';
import { QueryParamProvider } from 'use-query-params';
import { ReactRouter7Adapter } from 'utils/ReactRouter7Adapter';
import { ThemeProvider } from 'themes/ThemeProvider';
import { App } from 'component/App';
import { ScrollTop } from 'component/common/ScrollTop/ScrollTop';
import { AccessProvider } from 'component/providers/AccessProvider/AccessProvider';
import { basePath } from 'utils/formatPath';
import { FeedbackCESProvider } from 'component/feedback/FeedbackCESContext/FeedbackCESProvider';
import { AnnouncerProvider } from 'component/common/Announcer/AnnouncerProvider/AnnouncerProvider';
import { InstanceStatus } from 'component/common/InstanceStatus/InstanceStatus';
import { UIProviderContainer } from 'component/providers/UIProvider/UIProviderContainer';
import { StickyProvider } from 'component/common/Sticky/StickyProvider';
import { FeedbackProvider } from 'component/feedbackNew/FeedbackProvider';
import { LogRocketProvider } from 'component/providers/LogRocketProvider/LogRocketProvider';
import { HubSpotChatLoader } from 'component/providers/HubSpotChatLoader/HubSpotChatLoader';
import { FlightRecorderProvider } from 'component/providers/FlightRecorderProvider/FlightRecorderProvider';
import { EventTrackerProvider } from 'component/providers/TrackerProvider/EventTrackerProvider';
import { LayoutError } from './component/layout/Error/LayoutError.tsx';
import { ErrorBoundary } from 'react-error-boundary';
import { useRecordUIErrorApi } from 'hooks/api/actions/useRecordUIErrorApi/useRecordUiErrorApi';
import { HighlightProvider } from 'component/common/Highlight/HighlightProvider';
import { UnleashFlagProvider } from 'component/providers/UnleashFlagProvider/UnleashFlagProvider';
import { WelcomeDialogProvider } from 'component/personalDashboard/WelcomeDialogProvider.tsx';
import { UserSettingsProvider } from 'component/userSettings/UserSettingsProvider.tsx';
import { serverBackedKeys } from 'component/userSettings/serverBackedKeys.ts';
import { SignedInUserFlagsProvider } from 'component/providers/SignedInUserFlagsProvider/SignedInUserFlagsProvider';

export const ApplicationRoot = () => {
    const { recordUiError } = useRecordUIErrorApi();

    const sendErrorToApi = async (
        error: Error,
        _info: { componentStack: string },
    ) => {
        try {
            await recordUiError({
                errorMessage: error.message,
                errorStack: error.stack || '',
            });
        } catch (_e) {
            console.error('Unable to log error');
        }
    };

    return (
        <UIProviderContainer>
            <AccessProvider>
                <BrowserRouter basename={basePath}>
                    <QueryParamProvider adapter={ReactRouter7Adapter}>
                        <SignedInUserFlagsProvider>
                            <UserSettingsProvider keys={serverBackedKeys}>
                                <ThemeProvider>
                                    <AnnouncerProvider>
                                        <LogRocketProvider>
                                            <HubSpotChatLoader />
                                            <FlightRecorderProvider
                                                hostname={
                                                    window.location.hostname
                                                }
                                            >
                                                <EventTrackerProvider>
                                                    <UnleashFlagProvider>
                                                        <ErrorBoundary
                                                            FallbackComponent={
                                                                LayoutError
                                                            }
                                                            onError={
                                                                sendErrorToApi
                                                            }
                                                        >
                                                            <FeedbackProvider>
                                                                <FeedbackCESProvider>
                                                                    <StickyProvider>
                                                                        <HighlightProvider>
                                                                            <WelcomeDialogProvider>
                                                                                <InstanceStatus>
                                                                                    <ScrollTop />
                                                                                    <App />
                                                                                </InstanceStatus>
                                                                            </WelcomeDialogProvider>
                                                                        </HighlightProvider>
                                                                    </StickyProvider>
                                                                </FeedbackCESProvider>
                                                            </FeedbackProvider>
                                                        </ErrorBoundary>
                                                    </UnleashFlagProvider>
                                                </EventTrackerProvider>
                                            </FlightRecorderProvider>
                                        </LogRocketProvider>
                                    </AnnouncerProvider>
                                </ThemeProvider>
                            </UserSettingsProvider>
                        </SignedInUserFlagsProvider>
                    </QueryParamProvider>
                </BrowserRouter>
            </AccessProvider>
        </UIProviderContainer>
    );
};
