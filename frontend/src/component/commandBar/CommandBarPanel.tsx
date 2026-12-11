import { type ReactNode, type RefObject, useEffect, useState } from 'react';
import {
    IconButton,
    InputBase,
    Paper,
    styled,
    Tooltip,
    useMediaQuery,
    useTheme,
} from '@mui/material';
import Close from '@mui/icons-material/Close';
import SearchIcon from '@mui/icons-material/Search';
import { ConditionallyRender } from 'component/common/ConditionallyRender/ConditionallyRender';
import { useKeyboardShortcut } from 'hooks/useKeyboardShortcut';
import { SEARCH_ESC_HINT, SEARCH_INPUT } from 'utils/testIds';
import { useOnClickOutside } from 'hooks/useOnClickOutside';
import {
    CommandResultGroup,
    type CommandResultGroupItem,
} from './RecentlyVisited/CommandResultGroup.tsx';
import { CommandPageSuggestions } from './CommandPageSuggestions.tsx';
import { useDebouncedCallback } from 'hooks/useDebouncedCallback';
import useProjects from 'hooks/api/getters/useProjects/useProjects';
import {
    type CommandQueryCounter,
    CommandSearchFeatures,
} from './CommandSearchFeatures.tsx';
import { useEventTracker } from 'hooks/useEventTracker';
import { CommandQuickSuggestions } from './CommandQuickSuggestions.tsx';
import { CommandSearchPages } from './CommandSearchPages.tsx';
import { CommandBarFeedback } from './CommandBarFeedback.tsx';
import { ScreenReaderOnly } from 'component/common/ScreenReaderOnly/ScreenReaderOnly';
import { useCommandBarRoutes } from './useCommandBarRoutes.ts';
import { useCommandBarPlaceholder } from './useCommandBarHotkey.ts';
import {
    CommandBarKeyboardHints,
    StyledKey,
} from './CommandBarKeyboardHints.tsx';

const CommandResultsPaper = styled(Paper)(({ theme }) => ({
    position: 'absolute',
    width: '100%',
    left: 0,
    // Anchor to the bottom edge of the input box rather than a fixed pixel
    // offset, so the dropdown stays flush even if the input height changes.
    // Pull up 1px to overlap the input's border row for a seamless seam.
    top: 'calc(100% - 1px)',
    zIndex: theme.zIndex.drawer,
    borderTop: theme.spacing(0),
    padding: theme.spacing(1.5, 0, 1.5),
    borderRadius: 0,
    borderBottomLeftRadius: theme.shape.borderRadiusLarge,
    borderBottomRightRadius: theme.shape.borderRadiusLarge,
    boxShadow: theme.shadows[2],
    fontSize: theme.fontSizes.smallBody,
    color: theme.palette.text.secondary,
    wordBreak: 'break-word',
    border: `1px solid ${theme.palette.neutral.containerBorder}`,
}));

const StyledDialogResults = styled('div')(({ theme }) => ({
    overflowY: 'auto',
    padding: theme.spacing(1.5, 0),
    fontSize: theme.fontSizes.smallBody,
    color: theme.palette.text.secondary,
    wordBreak: 'break-word',
}));

type Variant = 'inline' | 'dialog';

export const COMMAND_BAR_LABEL_ID = 'command-bar-label';
const COMMAND_BAR_INPUT_ID = 'command-bar-input';

const StyledContainer = styled('div', {
    shouldForwardProp: (prop) => prop !== 'active' && prop !== 'variant',
})<{
    active: boolean;
    variant: Variant;
}>(({ theme, active, variant }) => ({
    display: 'flex',
    flexGrow: 1,
    alignItems: 'center',
    position: 'relative',
    ...(variant === 'dialog'
        ? { flexDirection: 'column', alignItems: 'stretch', minHeight: 0 }
        : {
              border: `1px solid transparent`,
              backgroundColor: theme.palette.background.default,
              maxWidth: active ? '100%' : '400px',
          }),
}));

const StyledSearch = styled('div')<{ isOpen?: boolean; variant: Variant }>(
    ({ theme, isOpen, variant }) => ({
        display: 'flex',
        alignItems: 'center',
        // Fixed integer height (a touch taller than the largest 36px control)
        // so the box never lands on a sub-pixel — that kept the dropdown, which
        // anchors to this box's bottom, from sitting flush.
        height: 40,
        flexShrink: 0,
        backgroundColor: theme.palette.background.paper,
        border: `1px solid ${theme.palette.neutral.containerBorder}`,
        borderRadius: theme.shape.borderRadiusExtraLarge,
        padding: '3px 5px 3px 12px',
        width: '100%',
        zIndex: 3,
        ...(variant === 'dialog'
            ? {
                  border: 'none',
                  borderBottom: `1px solid ${theme.palette.divider}`,
                  borderRadius: 0,
              }
            : {}),
        ...(variant === 'inline' && isOpen
            ? {
                  borderBottomLeftRadius: 0,
                  borderBottomRightRadius: 0,
                  // Keep the bottom border in the layout (transparent) so the
                  // box keeps its exact height when open — otherwise removing
                  // it shifts the vertically-centered box and text by ~1px.
                  borderBottomColor: 'transparent',
              }
            : {}),
    }),
);

const StyledInputBase = styled(InputBase, {
    shouldForwardProp: (prop) => prop !== 'variant',
})<{ variant: Variant }>(({ theme, variant }) => ({
    width: '100%',
    minWidth: variant === 'dialog' ? 0 : '300px',
    backgroundColor: theme.palette.background.paper,
}));

const StyledClose = styled(Close)(({ theme }) => ({
    color: theme.palette.neutral.main,
    fontSize: theme.typography.body1.fontSize,
}));

const StyledInputActions = styled('div')(({ theme }) => ({
    display: 'flex',
    justifyContent: 'flex-end',
    flexShrink: 0,
    minWidth: theme.spacing(4),
}));

const StyledEscapeKey = styled(StyledKey)(({ theme }) => ({
    marginRight: theme.spacing(0.5),
    ...theme.typography.caption,
    color: theme.palette.text.secondary,
}));

type CommandBarPanelProps = {
    containerRef: RefObject<HTMLDivElement | null>;
    inputRef: RefObject<HTMLInputElement | null>;
} & (
    | { variant: 'inline'; onDismiss?: never; inputAction?: never }
    | {
          variant: 'dialog';
          onDismiss: () => void;
          inputAction: CommandBarInputAction;
      }
);

export type CommandBarInputAction = 'clear' | 'close';

export const CommandBarPanel = ({
    variant,
    containerRef: searchContainerRef,
    inputRef: searchInputRef,
    onDismiss,
    inputAction = 'clear',
}: CommandBarPanelProps) => {
    const { trackEvent } = useEventTracker();
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [searchLoading, setSearchLoading] = useState(false);
    const [searchString, setSearchString] = useState<string | undefined>(
        undefined,
    );
    const [searchedProjects, setSearchedProjects] = useState<
        CommandResultGroupItem[]
    >([]);
    const [searchedPages, setSearchedPages] = useState<
        CommandResultGroupItem[]
    >([]);
    const [searchedFlagCount, setSearchedFlagCount] =
        useState<CommandQueryCounter>({ query: '', count: 0 });
    const [hasNoResults, setHasNoResults] = useState(false);
    const [value, setValue] = useState<string>('');
    const { allRoutes } = useCommandBarRoutes();
    const placeholder = useCommandBarPlaceholder();
    const theme = useTheme();
    const isSmallScreen = useMediaQuery(theme.breakpoints.down('md'));

    const hideSuggestions = () => {
        setShowSuggestions(false);
        onDismiss?.();
    };

    const { projects } = useProjects();

    const debouncedSetSearchState = useDebouncedCallback((query: string) => {
        setSearchString(query);

        const filteredProjects = projects.filter((project) =>
            project.name.toLowerCase().includes(query.toLowerCase()),
        );

        const mappedProjects = filteredProjects.map((project) => ({
            name: project.name,
            link: `/projects/${project.id}`,
        }));

        setSearchedProjects(mappedProjects);

        const filteredPages = Object.values(allRoutes).filter((route) =>
            route.searchText.toLowerCase().includes(query.toLowerCase()),
        );
        const mappedPages = filteredPages.map((page) => ({
            name: page.title,
            link: page.path,
        }));
        setSearchedPages(mappedPages);

        const noResultsFound =
            query.length !== 0 &&
            mappedProjects.length === 0 &&
            mappedPages.length === 0 &&
            searchedFlagCount.count === 0 &&
            searchedFlagCount.query === query;
        if (noResultsFound) {
            trackEvent('command-bar', {
                props: {
                    eventType: 'no search results found',
                    query: query,
                },
            });
        }
        setHasNoResults(noResultsFound);
    }, 200);

    useEffect(() => {
        debouncedSetSearchState(value);
    }, [JSON.stringify(searchedFlagCount)]);

    const onSearchChange = (value: string) => {
        debouncedSetSearchState(value);
        setValue(value);
    };

    const clearSearchValue = () => {
        onSearchChange('');
        setShowSuggestions(false);
        onDismiss?.();
    };

    useKeyboardShortcut(
        { key: 'Escape', anchorRefs: [searchContainerRef] },
        () => {
            setShowSuggestions(false);
            if (searchContainerRef.current?.contains(document.activeElement)) {
                searchInputRef.current?.blur();
            }
        },
    );

    const findCommandBarLinksAndSelectedIndex = () => {
        const allCommandBarLinks =
            searchContainerRef.current?.querySelectorAll('ul > a');
        if (!allCommandBarLinks || allCommandBarLinks.length === 0) return;

        let selectedIndex = -1;

        allCommandBarLinks.forEach((link, index) => {
            if (link === document.activeElement) {
                selectedIndex = index;
            }
        });

        return {
            allCommandBarLinks,
            selectedIndex,
        };
    };

    useKeyboardShortcut(
        {
            key: 'ArrowDown',
            preventDefault: true,
            anchorRefs: [searchContainerRef],
        },
        () => {
            const itemsAndIndex = findCommandBarLinksAndSelectedIndex();
            if (!itemsAndIndex) return;
            const { allCommandBarLinks, selectedIndex } = itemsAndIndex;

            const newIndex = selectedIndex + 1;
            if (newIndex >= allCommandBarLinks.length) {
                const element = searchInputRef.current;
                if (element) {
                    element.focus();
                    element.setSelectionRange(
                        element.value.length,
                        element.value.length,
                    );
                }
            } else {
                (allCommandBarLinks[newIndex] as HTMLElement).focus();
            }
        },
    );
    useKeyboardShortcut(
        {
            key: 'ArrowUp',
            preventDefault: true,
            anchorRefs: [searchContainerRef],
        },
        () => {
            const itemsAndIndex = findCommandBarLinksAndSelectedIndex();
            if (!itemsAndIndex) return;
            const { allCommandBarLinks, selectedIndex } = itemsAndIndex;

            const newIndex = selectedIndex - 1;

            if (newIndex >= 0) {
                (allCommandBarLinks[newIndex] as HTMLElement).focus();
            } else if (newIndex === -1) {
                const element = searchInputRef.current;
                if (element) {
                    element.focus();
                    element.setSelectionRange(
                        element.value.length,
                        element.value.length,
                    );
                }
            } else if (newIndex === -2) {
                (
                    allCommandBarLinks[
                        allCommandBarLinks.length - 1
                    ] as HTMLElement
                ).focus();
            }
        },
    );

    useKeyboardShortcut({ key: 'Tab' }, () => {
        // The dialog traps focus, so Tab only moves between its own controls.
        if (variant === 'dialog') return;
        setShowSuggestions(false);
    });

    // A dialog closes on backdrop clicks itself.
    useOnClickOutside([searchContainerRef], () => {
        if (variant === 'inline') setShowSuggestions(false);
    });
    const onKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === 'Escape') {
            setShowSuggestions(false);
        } else if (
            event.keyCode >= 48 &&
            event.keyCode <= 110 &&
            !hasNoResults
        ) {
            searchInputRef.current?.focus();
        }
    };

    let inputActionControl: ReactNode = null;
    if (inputAction === 'close') {
        // Small screens are mostly touch devices with no Escape key, so they get a close button instead.
        inputActionControl = isSmallScreen ? (
            <Tooltip title='Close command menu' arrow>
                <IconButton
                    size='small'
                    onClick={() => onDismiss?.()}
                    sx={{ padding: theme.spacing(1) }}
                >
                    <StyledClose />
                </IconButton>
            </Tooltip>
        ) : (
            <StyledEscapeKey aria-hidden data-testid={SEARCH_ESC_HINT}>
                esc
            </StyledEscapeKey>
        );
    } else if (value) {
        inputActionControl = (
            <Tooltip title='Clear search query' arrow>
                <IconButton
                    size='small'
                    onClick={(e) => {
                        e.stopPropagation();
                        onSearchChange('');
                        searchInputRef.current?.focus();
                    }}
                    sx={{ padding: theme.spacing(1) }}
                >
                    <StyledClose />
                </IconButton>
            </Tooltip>
        );
    }

    const Results =
        variant === 'dialog' ? StyledDialogResults : CommandResultsPaper;

    return (
        <StyledContainer
            ref={searchContainerRef}
            active={showSuggestions}
            variant={variant}
        >
            <StyledSearch isOpen={showSuggestions} variant={variant}>
                <SearchIcon
                    sx={{
                        mr: 1,
                        color: (theme) => theme.palette.action.disabled,
                    }}
                />

                <ScreenReaderOnly>
                    <label
                        id={COMMAND_BAR_LABEL_ID}
                        htmlFor={COMMAND_BAR_INPUT_ID}
                    >
                        {placeholder}
                    </label>
                </ScreenReaderOnly>
                <StyledInputBase
                    id={COMMAND_BAR_INPUT_ID}
                    inputRef={searchInputRef}
                    placeholder={placeholder}
                    autoFocus={variant === 'dialog'}
                    variant={variant}
                    slotProps={{
                        input: {
                            'data-testid': SEARCH_INPUT,
                        } as React.InputHTMLAttributes<HTMLInputElement>,
                    }}
                    autoComplete='off'
                    value={value}
                    onChange={(e) => onSearchChange(e.target.value)}
                    onFocus={() => {
                        setShowSuggestions(true);
                    }}
                />

                <StyledInputActions>{inputActionControl}</StyledInputActions>
            </StyledSearch>

            <ConditionallyRender
                condition={Boolean(value) && showSuggestions}
                show={
                    <Results onKeyDownCapture={onKeyDown}>
                        {searchString !== undefined && (
                            <CommandSearchFeatures
                                searchString={searchString}
                                setSearchedFlagCount={setSearchedFlagCount}
                                onClick={clearSearchValue}
                                setSearchLoading={setSearchLoading}
                            />
                        )}
                        <CommandResultGroup
                            groupName={'Projects'}
                            icon={'flag'}
                            onClick={clearSearchValue}
                            items={searchedProjects}
                        />
                        <CommandSearchPages
                            items={searchedPages}
                            onClick={clearSearchValue}
                        />
                        <ConditionallyRender
                            condition={!searchLoading && hasNoResults}
                            show={
                                <CommandBarFeedback
                                    onSubmit={hideSuggestions}
                                />
                            }
                        />
                    </Results>
                }
                elseShow={
                    showSuggestions && (
                        <Results onKeyDownCapture={onKeyDown}>
                            <CommandQuickSuggestions
                                routes={allRoutes}
                                onClick={clearSearchValue}
                            />
                            <CommandPageSuggestions
                                routes={allRoutes}
                                onClick={clearSearchValue}
                            />
                        </Results>
                    )
                }
            />
            {variant === 'dialog' ? <CommandBarKeyboardHints /> : null}
        </StyledContainer>
    );
};
