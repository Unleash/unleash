import { delay, HttpResponse, http } from 'msw';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import { USER_ENDPOINT_PATH } from 'hooks/api/getters/useAuth/useAuthEndpoint';
import { render, settleProviders } from 'utils/testRenderer';
import { testServerSetup } from 'utils/testServer';
import {
    captureSwrMutate,
    SIGNED_IN_USER_ID,
    sessionRoutes,
} from 'utils/testSession';
import {
    SignedInUserFlagsProvider,
    useAreFlagsForSignedInUser,
} from './SignedInUserFlagsProvider.tsx';

const server = testServerSetup();

const OTHER_USER_ID = 2;
const UI_CONFIG_PATH = '/api/admin/ui-config';

const { signIn, signOut } = sessionRoutes(server);

const uiConfigFor = (userId: number | undefined) => ({
    flags: {},
    unleashContext: userId === undefined ? {} : { userId: String(userId) },
});

const answerUiConfigInTurn = (
    ...answers: Array<() => Response | Promise<Response>>
) => {
    let calls = 0;
    server.use(
        http.get(UI_CONFIG_PATH, () => {
            const answer = answers[Math.min(calls, answers.length - 1)];
            calls++;
            return answer();
        }),
    );
    return { calls: () => calls };
};

const ReadinessProbe = () => {
    const areFlagsReady = useAreFlagsForSignedInUser();
    return <p>user flags: {areFlagsReady ? 'ready' : 'not ready'}</p>;
};

const hang = async (): Promise<Response> => {
    await delay('infinite');
    return HttpResponse.json(uiConfigFor(SIGNED_IN_USER_ID));
};

const renderProvider = () => {
    const { CaptureMutate, revalidate } = captureSwrMutate();
    render(
        <SignedInUserFlagsProvider>
            <CaptureMutate />
            <ReadinessProbe />
        </SignedInUserFlagsProvider>,
    );
    const refetchUser = () => revalidate(USER_ENDPOINT_PATH);
    return { refetchUser };
};

const expectReady = async () =>
    expect(await screen.findByText('user flags: ready')).toBeInTheDocument();

const expectNotReady = async () =>
    expect(
        await screen.findByText('user flags: not ready'),
    ).toBeInTheDocument();

describe('SignedInUserFlagsProvider', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('throws when read outside the provider', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});

        expect(() => render(<ReadinessProbe />)).toThrow(
            'useAreFlagsForSignedInUser must be used within a SignedInUserFlagsProvider',
        );
    });

    test('waits without refetching ui-config while signed out', async () => {
        signOut();
        const uiConfig = answerUiConfigInTurn(() =>
            HttpResponse.json(uiConfigFor(undefined)),
        );

        renderProvider();
        await settleProviders();
        await settleProviders();

        await expectNotReady();
        expect(uiConfig.calls()).toBe(1);
    });

    test('uses flags already evaluated for the user without refetching ui-config', async () => {
        signIn();
        const uiConfig = answerUiConfigInTurn(() =>
            HttpResponse.json(uiConfigFor(SIGNED_IN_USER_ID)),
        );

        renderProvider();

        await expectReady();
        await settleProviders();
        expect(uiConfig.calls()).toBe(1);
    });

    test('refetches ui-config when its flags were not evaluated for the user', async () => {
        signIn();
        const uiConfig = answerUiConfigInTurn(
            () => HttpResponse.json(uiConfigFor(undefined)),
            () => HttpResponse.json(uiConfigFor(SIGNED_IN_USER_ID)),
        );

        renderProvider();

        await expectReady();
        await settleProviders();
        expect(uiConfig.calls()).toBe(2);
    });

    test('refetches ui-config only once, even when the refetched flags are not for the user', async () => {
        signIn();
        const uiConfig = answerUiConfigInTurn(() =>
            HttpResponse.json(uiConfigFor(undefined)),
        );

        renderProvider();

        await expectReady();
        await settleProviders();
        expect(uiConfig.calls()).toBe(2);
    });

    test('is ready when the ui-config refetch fails', async () => {
        signIn();
        const uiConfig = answerUiConfigInTurn(
            () => HttpResponse.json(uiConfigFor(undefined)),
            () => HttpResponse.json({}, { status: 500 }),
        );

        renderProvider();

        await expectReady();
        expect(uiConfig.calls()).toBe(2);
    });

    test('is not ready while the ui-config refetch is in flight', async () => {
        signIn();
        const uiConfig = answerUiConfigInTurn(
            () => HttpResponse.json(uiConfigFor(undefined)),
            hang,
        );

        renderProvider();
        await settleProviders();
        await settleProviders();

        await expectNotReady();
        expect(uiConfig.calls()).toBe(2);
    });

    test('refetches ui-config again when the user signs in after signing out', async () => {
        signIn();
        const uiConfig = answerUiConfigInTurn(() =>
            HttpResponse.json(uiConfigFor(undefined)),
        );

        const { refetchUser } = renderProvider();
        await expectReady();
        expect(uiConfig.calls()).toBe(2);

        signOut();
        await refetchUser();
        await expectNotReady();

        signIn();
        await refetchUser();
        await expectReady();
        expect(uiConfig.calls()).toBe(3);
    });

    test('refetches ui-config when the same user signs back in, although the flags from before sign-out were theirs', async () => {
        signIn();
        const uiConfig = answerUiConfigInTurn(() =>
            HttpResponse.json(uiConfigFor(SIGNED_IN_USER_ID)),
        );

        const { refetchUser } = renderProvider();
        await expectReady();
        expect(uiConfig.calls()).toBe(1);

        signOut();
        await refetchUser();
        await expectNotReady();

        signIn();
        await refetchUser();
        await expectReady();
        await settleProviders();
        expect(uiConfig.calls()).toBe(2);
    });

    test('refetches ui-config when another user replaces the signed-in one without a sign-out in between', async () => {
        signIn();
        const uiConfig = answerUiConfigInTurn(() =>
            HttpResponse.json(uiConfigFor(undefined)),
        );

        const { refetchUser } = renderProvider();
        await expectReady();
        expect(uiConfig.calls()).toBe(2);

        signIn(OTHER_USER_ID);
        await refetchUser();
        await expectReady();
        await settleProviders();
        expect(uiConfig.calls()).toBe(3);
    });

    test('refetches ui-config on the next sign-in when the previous refetch answers after sign-out', async () => {
        signIn();
        let releaseRefetch: () => void = () => {};
        const refetchReleased = new Promise<void>((resolve) => {
            releaseRefetch = resolve;
        });
        const uiConfig = answerUiConfigInTurn(
            () => HttpResponse.json(uiConfigFor(undefined)),
            async () => {
                await refetchReleased;
                return HttpResponse.json(uiConfigFor(undefined));
            },
            () => HttpResponse.json(uiConfigFor(undefined)),
        );

        const { refetchUser } = renderProvider();
        await settleProviders();
        expect(uiConfig.calls()).toBe(2);

        signOut();
        await refetchUser();
        await act(async () => releaseRefetch());
        await settleProviders();

        signIn();
        await refetchUser();
        await expectReady();
        expect(uiConfig.calls()).toBe(3);
    });
});
