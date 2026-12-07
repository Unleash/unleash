import { fireEvent, screen } from '@testing-library/react';
import { type ReactElement, useState } from 'react';
import { render } from 'utils/testRenderer';
import {
    EventTrackerContext,
    type EventProps,
} from 'contexts/EventTrackerContext';
import { SIDEBAR_MODAL_ID } from 'utils/testIds';
import { expect, test } from 'vitest';
import { DynamicSidebarModal } from './SidebarModal.tsx';
import { useUnsavedChangesGuard } from './ModalCloseGuard.tsx';

const renderModal = ({
    children = <div>body</div>,
    onClose = () => {},
}: {
    children?: ReactElement;
    onClose?: () => void;
} = {}) => {
    const rows: Array<{ event: string } & EventProps> = [];
    render(
        <EventTrackerContext.Provider
            value={{
                trackEvent: (event, options) =>
                    rows.push({ event, ...options?.props }),
            }}
        >
            <DynamicSidebarModal
                open={true}
                onClose={onClose}
                label='Edit action'
                tracking={{ event: 'project-actions', type: 'edit-action' }}
            >
                {children}
            </DynamicSidebarModal>
        </EventTrackerContext.Provider>,
    );

    return rows;
};

test('tracks opening and the close icon as one journey', () => {
    const rows = renderModal();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(rows).toEqual([
        {
            event: 'project-actions',
            eventType: 'edit-action',
            action: 'opened',
        },
        {
            event: 'project-actions',
            eventType: 'edit-action',
            action: 'dismissed',
            method: 'close-icon',
        },
    ]);
});

test('escape is a dismissal through the modal itself', () => {
    const rows = renderModal();

    fireEvent.keyDown(screen.getByTestId(SIDEBAR_MODAL_ID), { key: 'Escape' });

    expect(rows).toEqual([
        {
            event: 'project-actions',
            eventType: 'edit-action',
            action: 'opened',
        },
        {
            event: 'project-actions',
            eventType: 'edit-action',
            action: 'dismissed',
            method: 'escape',
        },
    ]);
});

const EditableForm = ({ name }: { name: string }) => {
    const [edited, setEdited] = useState(false);
    useUnsavedChangesGuard(edited);
    return (
        <button type='button' onClick={() => setEdited((value) => !value)}>
            {name}
        </button>
    );
};

test('unsaved changes in any form ask for confirmation before the modal closes, the browser tab included', () => {
    let closeCount = 0;
    const rows = renderModal({
        children: (
            <>
                <EditableForm name='Toggle first edit' />
                <EditableForm name='Toggle second edit' />
            </>
        ),
        onClose: () => closeCount++,
    });
    const leaveTab = () =>
        window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

    expect(leaveTab()).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Toggle first edit' }));
    expect(leaveTab()).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Toggle second edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Toggle second edit' }));

    fireEvent.keyDown(screen.getByTestId(SIDEBAR_MODAL_ID), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(closeCount).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));

    expect(closeCount).toBe(1);
    expect(rows.filter((row) => row.action === 'dismissed')).toEqual([
        {
            event: 'project-actions',
            eventType: 'edit-action',
            action: 'dismissed',
            method: 'close-icon',
        },
    ]);
});
