import { expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import copy from 'copy-to-clipboard';
import ToastRenderer from 'component/common/ToastRenderer/ToastRenderer';
import { render } from 'utils/testRenderer';
import { CopyButton } from './CopyButton.tsx';

vi.mock('copy-to-clipboard', () => ({ default: vi.fn() }));

const renderAndCopy = async () => {
    render(
        <>
            <CopyButton value='my-value' title='Copy value' />
            <ToastRenderer />
        </>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Copy value' }));
};

test('copies the value and says so', async () => {
    vi.mocked(copy).mockReturnValue(true);

    await renderAndCopy();

    expect(copy).toHaveBeenCalledWith('my-value');
    await screen.findByText('Copied to clipboard');
});

test('says when the copy failed', async () => {
    vi.mocked(copy).mockReturnValue(false);

    await renderAndCopy();

    await screen.findByText('Could not copy to clipboard');
});
