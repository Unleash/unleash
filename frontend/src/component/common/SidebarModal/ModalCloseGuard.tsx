import {
    createContext,
    type FC,
    type ReactNode,
    useCallback,
    useContext,
    useEffect,
    useId,
    useState,
} from 'react';
import { useBeforeUnload } from 'react-router';
import { Dialogue } from 'component/common/Dialogue/Dialogue';

const RequestCloseContext = createContext<
    ((close: () => void) => void) | undefined
>(undefined);

const ReportUnsavedChangesContext = createContext<
    ((guardId: string, unsaved: boolean) => void) | undefined
>(undefined);

export const ModalCloseGuardProvider: FC<{ children: ReactNode }> = ({
    children,
}) => {
    const [guardsWithUnsavedChanges, setGuardsWithUnsavedChanges] = useState<
        ReadonlySet<string>
    >(new Set());
    const hasUnsavedChanges = guardsWithUnsavedChanges.size > 0;

    const reportUnsavedChanges = useCallback(
        (guardId: string, unsaved: boolean) =>
            setGuardsWithUnsavedChanges((guards) => {
                if (guards.has(guardId) === unsaved) return guards;
                const next = new Set(guards);
                if (unsaved) {
                    next.add(guardId);
                } else {
                    next.delete(guardId);
                }
                return next;
            }),
        [],
    );
    const [confirmation, setConfirmation] = useState<
        { status: 'idle' } | { status: 'confirming'; close: () => void }
    >({ status: 'idle' });

    const requestClose = (close: () => void) => {
        if (hasUnsavedChanges) {
            setConfirmation({ status: 'confirming', close });
        } else {
            close();
        }
    };

    const keepEditing = () => setConfirmation({ status: 'idle' });

    return (
        <ReportUnsavedChangesContext.Provider value={reportUnsavedChanges}>
            <RequestCloseContext.Provider value={requestClose}>
                {children}
            </RequestCloseContext.Provider>
            {confirmation.status === 'confirming' ? (
                <Dialogue
                    open
                    title='Discard unsaved changes?'
                    primaryButtonText='Discard changes'
                    secondaryButtonText='Keep editing'
                    onClick={() => {
                        keepEditing();
                        confirmation.close();
                    }}
                    onClose={keepEditing}
                >
                    Your changes will be lost.
                </Dialogue>
            ) : null}
        </ReportUnsavedChangesContext.Provider>
    );
};

export const useRequestModalClose = () => {
    const requestClose = useContext(RequestCloseContext);
    if (!requestClose) {
        throw new Error(
            'useRequestModalClose must be used within ModalCloseGuardProvider',
        );
    }
    return requestClose;
};

export const useUnsavedChangesGuard = (hasUnsavedChanges: boolean) => {
    const reportUnsavedChanges = useContext(ReportUnsavedChangesContext);
    const guardId = useId();

    useEffect(() => {
        reportUnsavedChanges?.(guardId, hasUnsavedChanges);
        return () => reportUnsavedChanges?.(guardId, false);
    }, [guardId, hasUnsavedChanges, reportUnsavedChanges]);

    useBeforeUnload(
        useCallback(
            (event) => {
                if (hasUnsavedChanges) event.preventDefault();
            },
            [hasUnsavedChanges],
        ),
    );
};
