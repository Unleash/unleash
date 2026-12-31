import {
    createContext,
    type FC,
    type ReactNode,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from 'react';
import { useUiFlag } from 'hooks/useUiFlag';
import { createUserSetting } from 'utils/createUserSetting';
import { readUserSetting } from 'utils/readUserSetting';
import { serverBackedSettings } from 'component/userSettings/serverBackedKeys';

export type HelpButtonHintKind = 'get-started' | 'intro-closed';

interface HelpButtonHintContextValue {
    activeHint: HelpButtonHintKind | null;
    showHint: (kind: HelpButtonHintKind) => void;
    dismissHint: (kind: HelpButtonHintKind) => void;
}

const { helpButtonHints } = serverBackedSettings;

const hintSettings = {
    'get-started': helpButtonHints.getStarted,
    'intro-closed': helpButtonHints.introClosed,
};

const isHintDismissed = (kind: HelpButtonHintKind) =>
    readUserSetting(hintSettings[kind]) === true;

const NOOP_VALUE: HelpButtonHintContextValue = {
    activeHint: null,
    showHint: () => {},
    dismissHint: () => {},
};

const HelpButtonHintContext =
    createContext<HelpButtonHintContextValue>(NOOP_VALUE);

export const HelpButtonHintProvider: FC<{ children: ReactNode }> = ({
    children,
}) => {
    const isServerBacked = Boolean(useUiFlag('userSettings'));
    const [activeHint, setActiveHint] = useState<HelpButtonHintKind | null>(
        null,
    );

    const showHint = useCallback((kind: HelpButtonHintKind) => {
        if (isHintDismissed(kind)) return;
        setActiveHint(kind);
    }, []);

    const dismissHint = useCallback(
        (kind: HelpButtonHintKind) => {
            if (!isHintDismissed(kind)) {
                const setting = hintSettings[kind];
                createUserSetting<boolean>(setting, setting.defaultValue, {
                    isServerBacked,
                }).setValue(true);
            }
            setActiveHint((current) => (current === kind ? null : current));
        },
        [isServerBacked],
    );

    useEffect(() => {
        if (!activeHint) return;
        const closeHint = () => setActiveHint(null);
        window.addEventListener('resize', closeHint);
        return () => window.removeEventListener('resize', closeHint);
    }, [activeHint]);

    const value = useMemo(
        () => ({
            activeHint,
            showHint,
            dismissHint,
        }),
        [activeHint, showHint, dismissHint],
    );

    return (
        <HelpButtonHintContext.Provider value={value}>
            {children}
        </HelpButtonHintContext.Provider>
    );
};

export const useHelpButtonHint = (): HelpButtonHintContextValue =>
    useContext(HelpButtonHintContext);
