import { beforeEach, expect, test } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { testServerRoute, testServerSetup } from 'utils/testServer';
import { getLocalStorageItem } from 'utils/storage';
import { enableNewNavigation } from 'utils/testNewNavigation';
import { HEADER_USER_AVATAR } from 'utils/testIds';
import { mockUserWithSplash } from 'component/onboarding/floatingChecklist/onboardingChecklistTestServer.ts';
import { LayoutPicker } from './LayoutPicker.tsx';

const server = testServerSetup();

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
});

test('records visited pages in the new navigation', async () => {
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { improvedSidebarNavigation: true },
    });
    enableNewNavigation();
    render(<LayoutPicker>content</LayoutPicker>, {
        route: '/projects/default',
    });
    await screen.findByRole('region', { name: 'Workspace' });

    act(() => {
        window.history.pushState({}, '', '/projects/other');
        window.dispatchEvent(new PopStateEvent('popstate'));
    });

    await waitFor(() =>
        expect(getLocalStorageItem(':unleash-lastVisitedPages')).toEqual([
            { projectId: 'other' },
            { projectId: 'default' },
        ]),
    );
});

test('records visited pages in the classic navigation', async () => {
    testServerRoute(server, '/api/admin/ui-config', {});

    render(<LayoutPicker>content</LayoutPicker>, {
        route: '/projects/default',
    });

    await waitFor(() =>
        expect(getLocalStorageItem(':unleash-lastVisitedPages')).toEqual([
            { projectId: 'default' },
        ]),
    );
});

test('does not record standalone pages', async () => {
    render(<LayoutPicker isStandalone>content</LayoutPicker>, {
        route: '/login',
    });
    await screen.findByText('content');

    expect(getLocalStorageItem(':unleash-lastVisitedPages')).toBeUndefined();
});

const setupNewNavigationAvailable = () => {
    testServerRoute(server, '/api/admin/ui-config', {
        flags: { improvedSidebarNavigation: true },
    });
    mockUserWithSplash(server, {});
};

const newNavigationToggle = () =>
    screen.findByRole('menuitemcheckbox', { name: /New navigation/ });

test('keeps the classic navigation until the user opts in', async () => {
    setupNewNavigationAvailable();
    render(<LayoutPicker>content</LayoutPicker>);

    await userEvent.click(await screen.findByTestId(HEADER_USER_AVATAR));

    expect(await newNavigationToggle()).toHaveAttribute(
        'aria-checked',
        'false',
    );
    expect(
        screen.queryByRole('region', { name: 'Workspace' }),
    ).not.toBeInTheDocument();
});

test('keeps the new navigation after a reload once opted in from the avatar menu', async () => {
    setupNewNavigationAvailable();
    const { unmount } = render(<LayoutPicker>content</LayoutPicker>);
    await userEvent.click(await screen.findByTestId(HEADER_USER_AVATAR));
    await userEvent.click(await newNavigationToggle());

    unmount();
    render(<LayoutPicker>content</LayoutPicker>);

    expect(
        await screen.findByRole('region', { name: 'Workspace' }),
    ).toBeInTheDocument();
});

test('switches back to the classic navigation from the settings menu', async () => {
    setupNewNavigationAvailable();
    enableNewNavigation();
    render(<LayoutPicker>content</LayoutPicker>);

    await userEvent.click(
        await screen.findByRole('button', { name: /Settings/ }),
    );
    const toggle = await newNavigationToggle();
    expect(toggle).toHaveAttribute('aria-checked', 'true');

    await userEvent.click(toggle);

    await waitFor(() =>
        expect(
            screen.queryByRole('region', { name: 'Workspace' }),
        ).not.toBeInTheDocument(),
    );
});

const newNavigationPopup = () =>
    screen.findByRole('region', { name: 'New navigation available' });

const switchBackPopup = () =>
    screen.findByRole('region', { name: 'You are using the new navigation' });

test('switches to the new navigation from the opt-in popup', async () => {
    setupNewNavigationAvailable();
    render(<LayoutPicker>content</LayoutPicker>);

    await userEvent.click(
        within(await newNavigationPopup()).getByRole('button', {
            name: 'Try it now',
        }),
    );

    expect(
        await screen.findByRole('region', { name: 'Workspace' }),
    ).toBeInTheDocument();
    expect(await switchBackPopup()).toBeInTheDocument();
});

test('stops showing the new navigation popup once the user has tried the new navigation', async () => {
    setupNewNavigationAvailable();
    render(<LayoutPicker>content</LayoutPicker>);
    await newNavigationPopup();
    await userEvent.click(await screen.findByTestId(HEADER_USER_AVATAR));
    await userEvent.click(await newNavigationToggle());

    await userEvent.click(
        await screen.findByRole('button', { name: /Settings/ }),
    );
    await userEvent.click(await newNavigationToggle());
    await screen.findByTestId(HEADER_USER_AVATAR);

    expect(
        screen.queryByRole('region', { name: 'New navigation available' }),
    ).not.toBeInTheDocument();
});

test('keeps the new navigation popup closed after a reload once dismissed', async () => {
    setupNewNavigationAvailable();
    const { unmount } = render(<LayoutPicker>content</LayoutPicker>);
    const popup = await newNavigationPopup();
    await userEvent.click(
        within(popup).getByRole('button', {
            name: 'Dismiss new navigation popup',
        }),
    );
    expect(popup).not.toBeInTheDocument();

    unmount();
    render(<LayoutPicker>content</LayoutPicker>);

    await userEvent.click(await screen.findByTestId(HEADER_USER_AVATAR));
    await newNavigationToggle();
    // Without `hidden`, the open menu would hide the popup from this query:
    // the menu is modal, so it marks the rest of the page `aria-hidden`.
    expect(
        screen.queryByRole('region', {
            name: 'New navigation available',
            hidden: true,
        }),
    ).not.toBeInTheDocument();
});

test('closes the new navigation popup when postponed', async () => {
    setupNewNavigationAvailable();
    render(<LayoutPicker>content</LayoutPicker>);
    const popup = await newNavigationPopup();

    await userEvent.click(within(popup).getByRole('button', { name: 'Later' }));

    expect(popup).not.toBeInTheDocument();
});

const menuHint = () =>
    screen.queryByText(
        'You can switch between the new and the old navigation from here anytime',
    );

test('points to the profile menu after the new navigation popup is dismissed, until the menu is opened', async () => {
    setupNewNavigationAvailable();
    render(<LayoutPicker>content</LayoutPicker>);

    await userEvent.click(
        within(await newNavigationPopup()).getByRole('button', {
            name: 'Dismiss new navigation popup',
        }),
    );
    await waitFor(() => expect(menuHint()).toBeInTheDocument());

    await userEvent.click(screen.getByTestId(HEADER_USER_AVATAR));

    await waitFor(() => expect(menuHint()).not.toBeInTheDocument());
});

test('points to the settings menu after the switch back popup is dismissed', async () => {
    setupNewNavigationAvailable();
    enableNewNavigation();
    render(<LayoutPicker>content</LayoutPicker>);

    await userEvent.click(
        within(await switchBackPopup()).getByRole('button', {
            name: 'Dismiss switch back popup',
        }),
    );

    await waitFor(() => expect(menuHint()).toBeInTheDocument());
});

test('switches back to the classic navigation from the switch back popup', async () => {
    setupNewNavigationAvailable();
    enableNewNavigation();
    render(<LayoutPicker>content</LayoutPicker>);

    await userEvent.click(
        within(await switchBackPopup()).getByRole('button', {
            name: 'Switch back',
        }),
    );

    await waitFor(() =>
        expect(
            screen.queryByRole('region', { name: 'Workspace' }),
        ).not.toBeInTheDocument(),
    );
    expect(menuHint()).toBeInTheDocument();
});

test('keeps the switch back popup closed after a reload once dismissed', async () => {
    setupNewNavigationAvailable();
    enableNewNavigation();
    const { unmount } = render(<LayoutPicker>content</LayoutPicker>);
    const popup = await switchBackPopup();
    await userEvent.click(
        within(popup).getByRole('button', {
            name: 'Dismiss switch back popup',
        }),
    );
    expect(popup).not.toBeInTheDocument();

    unmount();
    render(<LayoutPicker>content</LayoutPicker>);

    await screen.findByRole('region', { name: 'Workspace' });
    expect(
        screen.queryByRole('region', {
            name: 'You are using the new navigation',
        }),
    ).not.toBeInTheDocument();
});
