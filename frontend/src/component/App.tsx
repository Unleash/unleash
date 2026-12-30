import { lazy, Suspense } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { Route, Routes, useLocation } from 'react-router';
import { ConditionallyRender } from 'component/common/ConditionallyRender/ConditionallyRender';
import { FeedbackNPS } from 'component/feedback/FeedbackNPS/FeedbackNPS';
import Loader from 'component/common/Loader/Loader';
import NotFound from 'component/common/NotFound/NotFound';
import { ProtectedRoute } from 'component/common/ProtectedRoute/ProtectedRoute';
import { SWRProvider } from 'component/providers/SWRProvider/SWRProvider';
import ToastRenderer from 'component/common/ToastRenderer/ToastRenderer';
import { routes } from 'component/menu/routes';
import { useAuthDetails } from 'hooks/api/getters/useAuth/useAuthDetails';
import { useAuthUser } from 'hooks/api/getters/useAuth/useAuthUser';
import { SplashOverlay } from 'component/splash/SplashOverlay/SplashOverlay';
import useUiConfig from 'hooks/api/getters/useUiConfig/useUiConfig';
import { useSessionKeepAlive } from 'hooks/useSessionKeepAlive';

import { MaintenanceBanner } from './maintenance/MaintenanceBanner.tsx';
import { styled } from '@mui/material';
import { InitialRedirect, useLastViewedPage } from './InitialRedirect.tsx';
import { InternalBanners } from './banners/internalBanners/InternalBanners.tsx';
import { ExternalBanners } from './banners/externalBanners/ExternalBanners.tsx';
import { LicenseBanner } from './banners/internalBanners/LicenseBanner.tsx';
import { Demo } from './demo/Demo.tsx';
import { LoginRedirect } from './common/LoginRedirect/LoginRedirect.tsx';
import { SecurityBanner } from './banners/internalBanners/SecurityBanner.tsx';
import { MonthsOldVersionBanner } from './banners/internalBanners/MonthsOldVersionBanner.tsx';
import { SignupDialog } from './signup/SignupDialog/SignupDialog.tsx';
import { SkipNavLink } from './common/SkipNavLink/SkipNavLink.tsx';
import { IntroProvider } from './onboarding/intro/IntroProvider.tsx';
import { useUiFlag } from 'hooks/useUiFlag';
import { UxTweakWidgets } from './uxtweak/UxTweakWidgets.tsx';
import { useUserSettingsStatus } from './userSettings/UserSettingsProvider.tsx';
import { NavigationViewRecorder } from './layout/NavigationViewRecorder/NavigationViewRecorder.tsx';

const FeedbackModule = lazy(
    () => import('./feedbackModule/delivery/FeedbackModule.tsx'),
);

const StyledContainer = styled('div')(() => ({
    '& ul': {
        margin: 0,
    },
}));

export const App = () => {
    const { authDetails } = useAuthDetails();
    const { user } = useAuthUser();
    const hasFetchedAuth = Boolean(authDetails || user);

    const { isOss, uiConfig } = useUiConfig();

    const availableRoutes = isOss()
        ? routes.filter((route) => !route.enterprise)
        : routes;

    const isLoggedIn = Boolean(user?.id);
    const userSettingsStatus = useUserSettingsStatus();
    const isLoadingUserSettings =
        isLoggedIn && userSettingsStatus === 'pending';
    const uxTweakSurveysEnabled = useUiFlag('uxTweakSurveys');
    const displaySurveyEnabled = useUiFlag('feedbackModuleDisplaySurvey');

    const location = useLocation();
    useLastViewedPage(location);
    useSessionKeepAlive(isLoggedIn);

    return (
        <SWRProvider>
            <Suspense fallback={<Loader type='fullscreen' />}>
                <ConditionallyRender
                    condition={!hasFetchedAuth || isLoadingUserSettings}
                    show={<Loader type='fullscreen' />}
                    elseShow={
                        <Demo>
                            <>
                                <SkipNavLink />
                                <ConditionallyRender
                                    condition={Boolean(
                                        uiConfig?.maintenanceMode,
                                    )}
                                    show={<MaintenanceBanner />}
                                />
                                {isLoggedIn ? (
                                    <>
                                        <LicenseBanner />
                                        <SecurityBanner />
                                    </>
                                ) : null}
                                <MonthsOldVersionBanner />
                                <ExternalBanners />
                                {isLoggedIn ? <InternalBanners /> : null}
                                <StyledContainer>
                                    <IntroProvider>
                                        <ToastRenderer />
                                        <Routes>
                                            {availableRoutes.map((route) => (
                                                <Route
                                                    key={route.path}
                                                    path={route.path}
                                                    element={
                                                        <ProtectedRoute
                                                            route={route}
                                                        />
                                                    }
                                                />
                                            ))}
                                            <Route
                                                path='/'
                                                element={<InitialRedirect />}
                                            />
                                            <Route
                                                path='*'
                                                element={
                                                    isLoggedIn ? (
                                                        <NotFound />
                                                    ) : (
                                                        <LoginRedirect />
                                                    )
                                                }
                                            />
                                        </Routes>

                                        {isLoggedIn ? (
                                            <>
                                                <FeedbackNPS openUrl='http://feedback.unleash.run' />

                                                {uxTweakSurveysEnabled ? (
                                                    <UxTweakWidgets />
                                                ) : null}

                                                {displaySurveyEnabled ? (
                                                    <ErrorBoundary
                                                        fallbackRender={() =>
                                                            null
                                                        }
                                                    >
                                                        <Suspense
                                                            fallback={null}
                                                        >
                                                            <FeedbackModule />
                                                        </Suspense>
                                                    </ErrorBoundary>
                                                ) : null}

                                                <NavigationViewRecorder />

                                                <SplashOverlay />

                                                <SignupDialog />
                                            </>
                                        ) : null}
                                    </IntroProvider>
                                </StyledContainer>
                            </>
                        </Demo>
                    }
                />
            </Suspense>
        </SWRProvider>
    );
};
