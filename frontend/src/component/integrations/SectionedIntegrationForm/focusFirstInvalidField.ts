const INVALID_FIELD_SELECTOR = '[aria-invalid="true"]';

export const focusFirstInvalidField = (container: Element | null): boolean => {
    const field = container?.querySelector<HTMLElement>(INVALID_FIELD_SELECTOR);
    field?.focus();
    return Boolean(field);
};
