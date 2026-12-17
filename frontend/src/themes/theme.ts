import { createTheme } from '@mui/material/styles';
import { colors } from './colors.js';
import {
    buttonSizes,
    controlOverrides,
    iconButtonRoot,
    iconButtonSizes,
    subtleOutlinedButton,
} from './controls.js';
import { focusable, switchFocusOutlineOffset } from 'themes/themeStyles';

export const baseTheme = {
    breakpoints: {
        values: {
            xs: 0,
            sm: 600,
            md: 960,
            lg: 1280,
            xl: 1536,
        },
    },
    typography: {
        fontFamily: 'Sen, Roboto, sans-serif',
        fontWeightBold: '700',
        fontWeightMedium: '500',
        fontWeightRegular: '400',
        allVariants: { lineHeight: 1.4 },
        button: {
            fontSize: `${14 / 16}rem`,
            lineHeight: 1.75,
        },
        display: {
            fontSize: `${30 / 16}rem`,
            lineHeight: 36 / 30,
            fontWeight: '700',
        },
        h1: {
            fontSize: `${22 / 16}rem`,
            lineHeight: 28 / 22,
            fontWeight: '700',
        },
        h2: {
            fontSize: `${18 / 16}rem`,
            lineHeight: 24 / 18,
            fontWeight: '700',
        },
        h3: {
            fontSize: `${14 / 16}rem`,
            lineHeight: 20 / 14,
            fontWeight: '700',
        },
        caption: {
            fontSize: `${12 / 16}rem`,
            lineHeight: 16 / 12,
        },
        overline: {
            fontSize: `${12 / 16}rem`,
            lineHeight: 16 / 12,
            fontWeight: '700',
            textTransform: 'uppercase',
        },
        body1: {
            fontSize: `${14 / 16}rem`,
        },
        body2: {
            fontSize: `${14 / 16}rem`,
        },
    },
    fontSizes: {
        extraLargeHeader: '2.5rem',
        largeHeader: '2rem',
        mediumHeader: '1.5rem',
        mainHeader: '1.25rem',
        bodySize: `${14 / 16}rem`,
        smallBody: `${14 / 16}rem`,
        smallerBody: `${12 / 16}rem`,
    },
    fontWeight: {
        thin: 300,
        medium: 500,
        semi: 700,
        bold: 700,
    },
    shape: {
        borderRadiusSmall: 2,
        borderRadius: 4,
        borderRadiusMedium: 8,
        borderRadiusLarge: 12,
        borderRadiusExtraLarge: 20,
        tableRowHeight: 64,
        tableRowHeightCompact: 56,
        tableRowHeightDense: 48,
    },
    zIndex: {
        sticky: 1400,
    },
} as const;

const theme = {
    ...baseTheme,
    mode: 'light',
    boxShadows: {
        main: '0px 2px 4px rgba(129, 122, 254, 0.2)',
        card: '0px 2px 10px rgba(28, 25, 78, 0.12)',
        elevated: '0px 1px 20px rgba(45, 42, 89, 0.1)',
        popup: '0px 2px 6px rgba(0, 0, 0, 0.25)',
        primaryHeader: '0px 8px 24px rgba(97, 91, 194, 0.2)',
        separator: '0px 2px 4px rgba(32, 32, 33, 0.12)', // Notifications header
        accordionFooter: 'inset 0px 2px 4px rgba(32, 32, 33, 0.05)',
        reverseFooter: 'inset 0px -2px 4px rgba(32, 32, 33, 0.05)',
    },
    palette: {
        common: {
            white: colors.grey[50], // Tooltips text color // Switch base (OFF) // Text color
            black: colors.grey[900], // Switch track (OFF)
        },
        text: {
            primary: colors.grey[900],
            secondary: colors.grey[800],
            disabled: colors.grey[600],
        },
        primary: {
            main: colors.purple[800],
            light: colors.purple[700],
            dark: colors.purple[900],
            contrastText: colors.grey[50],
            // Tinted "container" recipe (subtle purple surface: badges, chips, soft banners).
            // Absorbed from the former `secondary` palette.
            container: colors.purple[50],
            containerBorder: colors.purple[300],
            onContainer: colors.purple[900],
        },
        secondary: {
            main: colors.fjord[800],
            light: colors.fjord[700],
            dark: colors.fjord[900],
            contrastText: colors.grey[50],
            container: colors.fjord[50],
            containerBorder: colors.fjord[300],
            onContainer: colors.fjord[900],
        },
        info: {
            main: colors.blue[500],
            light: colors.blue[400],
            dark: colors.blue[800],
            contrastText: colors.grey[50],
            container: colors.blue[50],
            containerBorder: colors.blue[200],
            onContainer: colors.blue[800],
        },
        success: {
            main: colors.green[600],
            light: colors.green[500],
            dark: colors.green[800],
            contrastText: colors.grey[50],
            container: colors.green[50],
            containerBorder: colors.green[300],
            onContainer: colors.green[800],
        },
        warning: {
            main: colors.orange[800],
            light: colors.orange[700],
            dark: colors.orange[900],
            contrastText: colors.grey[50],
            container: colors.orange[100],
            containerBorder: colors.orange[500],
            onContainer: colors.orange[900],
        },
        error: {
            main: colors.red[700],
            light: colors.red[600],
            dark: colors.red[800],
            contrastText: colors.grey[50],
            container: colors.red[50],
            containerBorder: colors.red[300],
            onContainer: colors.red[800],
        },
        web: {
            main: '#1A4049', // used on sales-related elements
            contrastText: colors.grey[50],
        },

        /**
         *  Used for grey badges, hover elements, and grey light elements
         */
        neutral: {
            main: colors.grey[700],
            light: colors.grey[600],
            dark: colors.grey[800],
            contrastText: colors.grey[50],
            container: colors.grey[100],
            containerBorder: colors.grey[500],
            onContainer: colors.grey[800],
        },

        background: {
            default: colors.grey[300],
            paper: colors.grey[50],
            elevation1: colors.grey[100],
            elevation2: colors.grey[200],
            sidebar: colors.purple[800],
            alternative: colors.purple[800], // Deprecated: used on the dark theme to switch primary main to a darker shade
        },

        action: {
            // Colors used for Icons and Buttons -> this comes from MUI and we overwriting it with our colors
            active: colors.action[0.54],
            hover: colors.action[0.05],
            hoverOpacity: 0.05,
            selected: colors.action[0.08],
            selectedOpacity: 0.08,
            disabled: colors.action[0.32],
            disabledBackground: colors.action[0.12],
            disabledOpacity: 0.38,
            focus: colors.action[0.12],
            focusOpacity: 0.12,
            activatedOpacity: 0.12,
        },

        /**
         * General divider
         */
        divider: colors.grey[400],

        /**
         * Table colors.
         */
        table: {
            headerBackground: colors.grey[200],
            headerHover: colors.grey[300],
            divider: colors.grey[300],
            rowHover: colors.grey[100],
        },

        appShell: {
            background: colors.grey[300], // Same as background.default
            sidebar: '#E4E4E9',
            activeItemText: colors.grey[900], // Same as text.primary
            inactiveItemText: '#434345', // 45% of the way from text.primary to text.secondary
            scrollbarThumb: colors.grey[600],
            scrollbarThumbHover: colors.grey[700],
        },

        /**
         * Text highlight effect color. Used when filtering/searching over content
         */
        highlight: colors.orange[200],

        /**
         * Background color used for the API command in the sidebar
         */
        codebox: colors.action[0.12],

        /**
         * Links color
         */
        links: colors.purple[900],

        /**
         * Gradient for the login page
         */
        loginGradient: {
            from: colors.purple[800],
            to: colors.purple[950],
        },

        /**
         * Colors for event log output
         */
        eventLog: {
            diffAdd: colors.green[800],
            diffSub: colors.red[800],
            edited: colors.grey[900],
        },

        /**
         * For 'Seen' column on feature flags list and other
         */
        seen: {
            unknown: colors.grey[100],
            recent: colors.green[100],
            inactive: colors.orange[200],
            abandoned: colors.red[200],
            primary: colors.purple[100],
        },

        /**
         * MUI grey colors
         */
        grey: {
            // This was to see were these colors are used from MUI
            // 50: '#A6000E',
            100: colors.grey[100], // Disabled Switch base (OFF)
            // 200: '#A6000E',
            // 300: '#A6000E',
            // 400: '#A6000E',
            // 500: '#A6000E',
            600: colors.grey[800], // slider tooltip background
            700: colors.grey[800], // Dark tooltip background
            // 800: '#A6000E',
            // 900: '#A6000E',
            // A100: '#A6000E',
            // A200: '#A6000E',
            // A400: '#A6000E',
            // A700: '#A6000E',
        },
        variants: colors.lightVariants,

        /**
         * Dashboard and charts
         */
        charts: {
            A1: '#6C65E5',
            A2: '#9D98EE',
            A3: '#CECCF6',
            A4: '#F1F0FC',
            B1: '#1791AE',
            C1: '#DF416E',
            D1: '#D76500',
            E1: '#68A611',
            series: colors.chartSeries,
            flagMetrics: {
                enabled: '#A39EFF',
                notEnabled: '#D8D6FF',
            },
        },

        inverse: {
            main: '#222130',
            contrastText: '#EEEEFC',
        },

        /**
         * Syntax highlighting colors for code examples (e.g. SDK onboarding snippets).
         */
        codeHighlighting: {
            keyword: colors.red[700],
            selectorTag: colors.red[700],
            string: colors.blue[500],
            number: colors.purple[800],
            literal: colors.purple[800],
            comment: colors.grey[800],
            builtIn: colors.orange[800],
            title: colors.purple[800],
            class_: colors.green[800],
            type: colors.blue[500],
            attr: colors.orange[800],
            variable: colors.grey[900],
            tag: colors.green[600],
            meta: colors.grey[800],
        },
    },
} as const;

export const lightTheme = createTheme({
    ...theme,
    components: {
        // Shared control sizing + ripple removal (design system v2)
        ...controlOverrides,

        // Skeleton
        MuiCssBaseline: {
            styleOverrides: {
                '#react-joyride-portal ~ .MuiDialog-root': {
                    zIndex: 1399,
                },

                '.skeleton': {
                    '&::before': {
                        backgroundColor: theme.palette.background.elevation1,
                    },
                    '&::after': {
                        background:
                            'linear-gradient(90deg, rgba(255, 255, 255, 0) 0, rgba(255, 255, 255, 0.2) 100%, rgba(255, 255, 255, 0.5) 100%, rgba(255, 255, 255, 0))',
                    },
                },

                a: {
                    color: theme.palette.links,
                    fontWeight: theme.typography.fontWeightMedium,
                },
            },
        },

        // Buttons
        MuiButton: {
            defaultProps: {
                // pre-v2, unsized buttons fell back to MUI's `medium` (~36px);
                // `large` on the new scale (also 36px) preserves their weight
                size: 'large',
                disableElevation: true, // no shadow on contained buttons
            },
            styleOverrides: {
                root: ({ theme }) => ({
                    borderRadius: theme.shape.borderRadius,
                    textTransform: 'none',
                    fontWeight: 600, // semi-bold
                    ...subtleOutlinedButton(theme),
                }),
                ...buttonSizes,
            },
        },
        MuiIconButton: {
            defaultProps: {
                // unsized icon buttons keep their pre-v2 weight (~36px) for now
                size: 'large',
            },
            styleOverrides: {
                root: ({ theme }) => ({
                    ...iconButtonRoot(theme),
                }),
                ...iconButtonSizes,
            },
        },

        // Links
        MuiLink: {
            styleOverrides: {
                root: ({ theme }) => ({
                    ...focusable(theme),
                    color: theme.palette.links,
                    fontWeight: theme.typography.fontWeightMedium,
                    '&:hover': {
                        textDecoration: 'none',
                    },
                }),
            },
        },

        // Breadcrumb
        MuiBreadcrumbs: {
            styleOverrides: {
                root: ({ theme }) => ({
                    color: theme.palette.text.primary,
                    fontSize: '0.875rem',
                    '& a': {
                        color: theme.palette.links,
                        textDecoration: 'none',
                        '&:hover': {
                            textDecoration: 'underline',
                        },
                    },
                }),
            },
        },

        // Tables
        MuiTableHead: {
            styleOverrides: {
                root: ({ theme }) => ({
                    '& th': {
                        height: theme.shape.tableRowHeightCompact,
                        backgroundColor: theme.palette.table.headerBackground,
                        border: 0,
                        '&:first-of-type': {
                            borderTopLeftRadius: theme.shape.borderRadiusMedium,
                            borderBottomLeftRadius:
                                theme.shape.borderRadiusMedium,
                        },
                        '&:last-of-type': {
                            borderTopRightRadius:
                                theme.shape.borderRadiusMedium,
                            borderBottomRightRadius:
                                theme.shape.borderRadiusMedium,
                        },
                    },
                }),
            },
        },
        MuiTableRow: {
            styleOverrides: {
                root: ({ theme }) => ({
                    '&.MuiTableRow-root:hover': {
                        //Not all the tables have row hover background. This will add background color on row hover for all the tables
                        background: theme.palette.table.rowHover, //overwrite action.hover
                    },
                }),
            },
        },
        MuiTableCell: {
            styleOverrides: {
                root: ({ theme }) => ({
                    borderBottomColor: theme.palette.table.divider,
                }),
            },
        },

        // Alerts
        MuiAlert: {
            styleOverrides: {
                root: ({ theme }) => ({
                    padding: theme.spacing(2, 3),
                    borderRadius: theme.shape.borderRadiusMedium,
                    a: {
                        color: 'inherit',
                    },
                    '> .MuiAlert-icon': {
                        padding: 0,
                        opacity: 1,
                        fontSize: '24px',
                    },
                    '> .MuiAlert-message': {
                        padding: '3px 0 0 0',
                    },
                    '&.MuiAlert-standard.MuiAlert-colorInfo': {
                        backgroundColor: theme.palette.info.container,
                        color: theme.palette.info.onContainer,
                        border: `1px solid ${theme.palette.info.containerBorder}`,
                        '& .MuiAlert-icon': {
                            color: theme.palette.info.main,
                        },
                    },
                    '&.MuiAlert-standard.MuiAlert-colorSuccess': {
                        backgroundColor: theme.palette.success.container,
                        color: theme.palette.success.onContainer,
                        border: `1px solid ${theme.palette.success.containerBorder}`,
                        '& .MuiAlert-icon': {
                            color: theme.palette.success.main,
                        },
                    },
                    '&.MuiAlert-standard.MuiAlert-colorWarning': {
                        backgroundColor: theme.palette.warning.container,
                        color: theme.palette.warning.onContainer,
                        border: `1px solid ${theme.palette.warning.containerBorder}`,
                        '& .MuiAlert-icon': {
                            color: theme.palette.warning.main,
                        },
                    },
                    '&.MuiAlert-standard.MuiAlert-colorError': {
                        backgroundColor: theme.palette.error.container,
                        color: theme.palette.error.onContainer,
                        border: `1px solid ${theme.palette.error.containerBorder}`,
                        '& .MuiAlert-icon': {
                            color: theme.palette.error.main,
                        },
                    },
                }),
            },
        },

        // Horizontal menu tabs
        MuiTabs: {
            defaultProps: {
                'data-public': true,
            } as any,
            styleOverrides: {
                root: ({ theme }) => ({
                    '& .MuiTabs-indicator': {
                        height: '4px',
                    },
                    '& .MuiTabs-flexContainer': {
                        minHeight: '70px',
                        maxHeight: '70px',
                    },
                }),
            },
        },
        MuiTab: {
            styleOverrides: {
                root: ({ theme }) => ({
                    color: theme.palette.text.primary,
                    fontSize: theme.typography.body2.fontSize,
                    textTransform: 'none',
                    fontWeight: theme.typography.fontWeightMedium,
                    lineHeight: '1',
                    minHeight: '62px',
                    '&:hover': {
                        backgroundColor: theme.palette.action.hover,
                    },
                    '&.Mui-selected': {
                        color: theme.palette.text.primary,
                        fontWeight: 700,
                    },
                    '& > span': {
                        color: theme.palette.primary.main, //Based on this color is created the focus color/effect
                    },
                    [theme.breakpoints.down('md')]: {
                        padding: '12px 0px',
                    },
                }),
            },
        },

        MuiAccordion: {
            styleOverrides: {
                root: ({ theme }) => ({
                    '&:first-of-type, &:last-of-type': {
                        borderRadius: theme.shape.borderRadiusLarge,
                    },
                }),
            },
        },
        MuiAccordionSummary: {
            styleOverrides: {
                root: {
                    '& > .MuiAccordionSummary-content.Mui-expanded': {
                        margin: '12px 0',
                    },
                    '&.Mui-expanded': {
                        minHeight: '0',
                    },
                },
            },
        },

        // Project overview, improve switch (OFF - state) focus effect color
        MuiSwitch: {
            styleOverrides: {
                root: ({ theme }) => ({
                    zIndex: 1,
                    '.MuiSwitch-switchBase:not(.Mui-checked) .MuiTouchRipple-child':
                        {
                            color: theme.palette.action.disabled,
                        },
                }),
                switchBase: {
                    '&.Mui-focusVisible': switchFocusOutlineOffset,
                },
            },
        },

        // Overwiteing the action.disabledOpacity from MUI
        MuiMenuItem: {
            styleOverrides: {
                root: {
                    '&.Mui-disabled': {
                        opacity: 0.66,
                    },
                },
            },
        },

        // Inputs background - This is used when we have inputs on a grey background (e.g. edit contstraints, playground)
        MuiInputBase: {
            styleOverrides: {
                root: ({ theme }) => ({
                    backgroundColor: theme.palette.background.paper,
                }),
            },
        },

        // Top menu text color
        MuiAppBar: {
            styleOverrides: {
                root: ({ theme }) => ({
                    color: theme.palette.text.primary,
                }),
            },
        },

        MuiIcon: {
            defaultProps: {
                baseClassName: 'material-symbols-outlined',
            },
        },
    },
});

/**
 * @deprecated Do not import directly! Include using `useTheme` hook.
 */
export default lightTheme;
