import { screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from 'utils/testRenderer';
import { describe, expect, test, vi } from 'vitest';
import { AddRegexValueEditor } from './AddRegexValueEditor';

const defaultProps = {
    value: '',
    caseInsensitive: false,
};

const addTestString = () =>
    fireEvent.click(screen.getByRole('button', { name: /add test string/i }));

describe('AddRegexValueEditor', () => {
    describe('test string management', () => {
        test('focus follows added and removed test strings', () => {
            render(<AddRegexValueEditor {...defaultProps} />);
            expect(
                screen.getByRole('heading', {
                    name: 'Test against example values',
                }),
            ).toBeInTheDocument();
            expect(
                screen.queryByPlaceholderText('Enter test value'),
            ).not.toBeInTheDocument();

            addTestString();
            addTestString();
            expect(
                screen.getAllByPlaceholderText('Enter test value'),
            ).toHaveLength(2);
            let inputs = screen.getAllByPlaceholderText('Enter test value');
            expect(inputs[1]).toHaveFocus();

            fireEvent.click(
                screen.getByRole('button', {
                    name: 'Remove test string 1: empty string',
                }),
            );
            inputs = screen.getAllByPlaceholderText('Enter test value');
            expect(inputs).toHaveLength(1);
            expect(inputs[0]).toHaveFocus();

            addTestString();
            fireEvent.change(
                screen.getAllByPlaceholderText('Enter test value')[1],
                { target: { value: 'foo' } },
            );
            fireEvent.click(
                screen.getByRole('button', {
                    name: 'Remove test string 2: foo',
                }),
            );
            expect(
                screen.getByPlaceholderText('Enter test value'),
            ).toHaveFocus();

            fireEvent.click(
                screen.getByRole('button', {
                    name: 'Remove test string 1: empty string',
                }),
            );
            expect(
                screen.queryByPlaceholderText('Enter test value'),
            ).not.toBeInTheDocument();
            expect(
                screen.getByRole('button', { name: /add test string/i }),
            ).toHaveFocus();
        });
    });

    describe('test string input', () => {
        test('pressing Enter does not submit the form', async () => {
            const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
            render(
                <form onSubmit={onSubmit}>
                    <AddRegexValueEditor {...defaultProps} />
                </form>,
            );
            addTestString();

            const testInput = screen.getByPlaceholderText('Enter test value');
            await userEvent.type(testInput, '{Enter}');

            expect(onSubmit).not.toHaveBeenCalled();
        });
    });

    describe('match indicators', () => {
        test('shows whether the regex matches an empty test string', () => {
            // \w+ requires at least one word char, so it does not match ""
            const { rerender } = render(
                <AddRegexValueEditor {...defaultProps} value='\w+' />,
            );
            addTestString();

            expect(
                screen.getByLabelText(/does not match empty strings/i),
            ).toBeInTheDocument();

            rerender(<AddRegexValueEditor {...defaultProps} value='.*' />);
            expect(
                screen.getByLabelText(/matches an empty string/i),
            ).toBeInTheDocument();
        });

        test('updates match status when test string changes', () => {
            // [0-9]+ matches digits but not letters
            render(<AddRegexValueEditor {...defaultProps} value='[0-9]+' />);
            addTestString();

            const testInput = screen.getByPlaceholderText('Enter test value');

            fireEvent.change(testInput, { target: { value: 'hello' } });
            expect(
                screen.getByLabelText(
                    /your regular expression does not match\.$/i,
                ),
            ).toBeInTheDocument();

            fireEvent.change(testInput, { target: { value: '123' } });
            expect(
                screen.getByLabelText(/your regular expression matches\.$/i),
            ).toBeInTheDocument();
        });
    });

    describe('case sensitivity', () => {
        test('matches different case only when case-insensitive', () => {
            const { rerender } = render(
                <AddRegexValueEditor
                    {...defaultProps}
                    value='hello'
                    caseInsensitive={false}
                />,
            );
            addTestString();

            const testInput = screen.getByPlaceholderText('Enter test value');
            fireEvent.change(testInput, { target: { value: 'HELLO' } });

            expect(
                screen.getByLabelText(/does not match\.$/i),
            ).toBeInTheDocument();

            rerender(
                <AddRegexValueEditor
                    {...defaultProps}
                    value='hello'
                    caseInsensitive={true}
                />,
            );
            expect(
                screen.getByLabelText(/your regular expression matches\.$/i),
            ).toBeInTheDocument();
        });
    });
});
