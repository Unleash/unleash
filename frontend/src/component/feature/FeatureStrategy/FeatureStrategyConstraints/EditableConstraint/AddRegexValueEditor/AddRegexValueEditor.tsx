import {
    Box,
    Button,
    IconButton,
    InputAdornment,
    styled,
    TextField,
    Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import ErrorOutline from '@mui/icons-material/ErrorOutlineOutlined';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutlineOutlined';
import Delete from '@mui/icons-material/Delete';
import { HtmlTooltip } from 'component/common/HtmlTooltip/HtmlTooltip';
import {
    type FC,
    type Ref,
    useCallback,
    useEffect,
    useId,
    useRef,
    useState,
} from 'react';
import { flushSync } from 'react-dom';
import { RE2JS } from 're2js';
import { useRemovableListFocus } from 'hooks/useRemovableListFocus';

const StyledBox = styled(Box)(({ theme }) => ({
    padding: theme.spacing(1.5, 2),
    borderTop: `1px solid ${theme.palette.divider}`,
}));

const StyledTestValuesBox = styled(Box)(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
}));

const StyledTestValuesHeading = styled(Box)({
    display: 'flex',
    alignItems: 'baseline',
});

const StyledNotSavedHint = styled('span')(({ theme }) => ({
    color: theme.palette.text.secondary,
    '&::before': {
        content: '"·" / ""',
        margin: theme.spacing(0, 0.5),
    },
}));

const StyledList = styled('ul')(({ theme }) => ({
    listStyle: 'none',
    padding: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(0.5),
}));

const StyledListItem = styled('li')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
}));

const StyledTestInputBox = styled(Box)(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    width: '100%',
}));

const StyledTextField = styled(TextField)(({ theme }) => ({
    flexGrow: 1,
    display: 'flex',
    width: '100%',
    '& .MuiFormHelperText-root': {
        marginLeft: 0,
        marginTop: theme.spacing(1),
    },
}));

const StyledMatchIcon = styled(CheckCircleOutline)(({ theme }) => ({
    color: theme.palette.success.main,
    fontSize: theme.fontSizes.mainHeader,
}));

const StyledNoMatchIcon = styled(ErrorOutline)(({ theme }) => ({
    color: theme.palette.warning.main,
    fontSize: theme.fontSizes.mainHeader,
}));

const MatchIndicator: FC<{ match: boolean; testString: string }> = ({
    match,
    testString,
}) => {
    const isEmptyTestString = testString === '';
    const message = match
        ? `Your regular expression matches${isEmptyTestString ? ' an empty string.' : '.'}`
        : `Your regular expression does not match${isEmptyTestString ? ' empty strings.' : '.'}`;
    return (
        <HtmlTooltip title={message} arrow>
            <InputAdornment position='end'>
                {match ? (
                    <StyledMatchIcon role='img' aria-label={message} />
                ) : (
                    <StyledNoMatchIcon role='img' aria-label={message} />
                )}
            </InputAdornment>
        </HtmlTooltip>
    );
};

type RegexTestInput = {
    id: number;
    testString: string;
    match: boolean;
};

type RegexTestInputItemProps = {
    input: RegexTestInput;
    index: number;
    onEdit: (id: number, testString: string) => void;
    onRemove: (id: number) => void;
    inputRef: Ref<HTMLInputElement>;
    descriptionId: string;
};

const RegexTestInputItem: FC<RegexTestInputItemProps> = ({
    input,
    index,
    onEdit,
    onRemove,
    inputRef,
    descriptionId,
}) => {
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        onEdit(input.id, e.target.value);
    };

    const preventEnterSubmit = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') e.preventDefault();
    };

    return (
        <StyledListItem>
            <StyledTestInputBox>
                <StyledTextField
                    type='text'
                    placeholder='Enter test value'
                    size='large'
                    fullWidth
                    value={input.testString}
                    slotProps={{
                        htmlInput: {
                            'aria-describedby': descriptionId,
                        },
                        input: {
                            endAdornment: (
                                <MatchIndicator
                                    match={input.match}
                                    testString={input.testString}
                                />
                            ),
                        },
                    }}
                    inputRef={inputRef}
                    onChange={handleChange}
                    onKeyDown={preventEnterSubmit}
                />
                <HtmlTooltip title='Remove test string' arrow>
                    <IconButton
                        type='button'
                        size='medium'
                        aria-label={`Remove test string ${index + 1}: ${input.testString === '' ? 'empty string' : input.testString}`}
                        onClick={() => onRemove(input.id)}
                    >
                        <Delete />
                    </IconButton>
                </HtmlTooltip>
            </StyledTestInputBox>
        </StyledListItem>
    );
};

const RegexTestValues: FC<{
    matchesRegex: (testString: string) => boolean;
}> = ({ matchesRegex }) => {
    const [regexTestInputs, setRegexTestInputs] = useState<RegexTestInput[]>(
        [],
    );
    const nextTestInputId = useRef(0);
    const notSavedHintId = useId();
    const addButtonRef = useRef<HTMLButtonElement>(null);
    const { setItemRef, focusItem, moveFocusAfterRemoval } =
        useRemovableListFocus<HTMLInputElement>(
            regexTestInputs.length,
            () => addButtonRef.current,
        );

    useEffect(() => {
        setRegexTestInputs((prev) =>
            prev.map((input) => ({
                ...input,
                match: matchesRegex(input.testString),
            })),
        );
    }, [matchesRegex]);

    const handleEditTestString = useCallback(
        (id: number, testString: string) => {
            setRegexTestInputs((prev) =>
                prev.map((input) => {
                    if (input.id !== id) return input;
                    return {
                        ...input,
                        testString,
                        match: matchesRegex(testString),
                    };
                }),
            );
        },
        [matchesRegex],
    );

    const handleAddTestString = useCallback(() => {
        flushSync(() => {
            const id = nextTestInputId.current++;
            const testString = '';
            setRegexTestInputs((prev) => [
                ...prev,
                {
                    id,
                    testString,
                    match: matchesRegex(testString),
                },
            ]);
        });
        focusItem(regexTestInputs.length);
    }, [regexTestInputs.length, matchesRegex, focusItem]);

    const handleRemoveTestString = useCallback(
        (id: number) => {
            moveFocusAfterRemoval(
                regexTestInputs.findIndex((input) => input.id === id),
            );
            setRegexTestInputs((prev) =>
                prev.filter((input) => input.id !== id),
            );
        },
        [regexTestInputs, moveFocusAfterRemoval],
    );

    return (
        <StyledTestValuesBox>
            <StyledTestValuesHeading>
                <Typography variant='h3'>
                    Test against example values
                </Typography>
                <StyledNotSavedHint id={notSavedHintId}>
                    not saved
                </StyledNotSavedHint>
            </StyledTestValuesHeading>
            {regexTestInputs.length > 0 ? (
                <StyledList>
                    {regexTestInputs.map((regexTestInput, index) => (
                        <RegexTestInputItem
                            key={regexTestInput.id}
                            input={regexTestInput}
                            index={index}
                            onEdit={handleEditTestString}
                            onRemove={handleRemoveTestString}
                            inputRef={setItemRef(index)}
                            descriptionId={notSavedHintId}
                        />
                    ))}
                </StyledList>
            ) : null}
            <Box>
                <Button
                    ref={addButtonRef}
                    type='button'
                    variant='text'
                    size='medium'
                    startIcon={<Add />}
                    onClick={handleAddTestString}
                >
                    Add test string
                </Button>
            </Box>
        </StyledTestValuesBox>
    );
};

type AddRegexValueEditorProps = {
    value: string;
    caseInsensitive: boolean;
};

export const AddRegexValueEditor: FC<AddRegexValueEditorProps> = ({
    value,
    caseInsensitive,
}) => {
    const matchesRegex = useCallback(
        (testString: string): boolean => {
            try {
                return RE2JS.compile(
                    value,
                    caseInsensitive ? RE2JS.CASE_INSENSITIVE : undefined,
                )
                    .matcher(testString)
                    .find();
            } catch (_e) {
                return false;
            }
        },
        [value, caseInsensitive],
    );

    return (
        <StyledBox>
            <RegexTestValues matchesRegex={matchesRegex} />
        </StyledBox>
    );
};
