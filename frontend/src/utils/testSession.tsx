import { act } from '@testing-library/react';
import type { SetupServer } from 'msw/node';
import { type ScopedMutator, useSWRConfig } from 'swr';
import { testServerRoute } from './testServer';

export const SIGNED_IN_USER_ID = 1;

export const sessionRoutes = (server: SetupServer) => ({
    signIn: (userId: number = SIGNED_IN_USER_ID) => {
        testServerRoute(server, '/api/admin/user', {
            user: { id: userId, name: 'Test User', email: 'test@test.com' },
            permissions: [],
            feedback: [],
            splash: {},
        });
    },
    signOut: () => {
        testServerRoute(server, '/api/admin/user', {
            type: 'password',
            path: '/auth/simple/login',
            message: '',
            defaultHidden: false,
            options: [],
        });
    },
});

// Revalidating a key stands in for the background refreshes that notice a
// session change. Render CaptureMutate inside the tree under test.
export const captureSwrMutate = () => {
    let mutate: ScopedMutator | undefined;
    const CaptureMutate = () => {
        mutate = useSWRConfig().mutate;
        return null;
    };
    const revalidate = (key: string) =>
        act(async () => {
            await mutate?.(key);
        });
    return { CaptureMutate, revalidate };
};
