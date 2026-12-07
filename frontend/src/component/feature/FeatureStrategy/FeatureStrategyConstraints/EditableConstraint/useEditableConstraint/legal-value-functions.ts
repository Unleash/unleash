import type {
    ILegalValue,
    IUnleashContextDefinition,
} from 'interfaces/context';
import { difference } from './set-functions.js';
import {
    type EditableConstraint,
    isMultiValueConstraint,
} from './editable-constraint-type.js';

export const getDeletedLegalValues = (
    allLegalValues: ILegalValue[],
    selectedLegalValues: Iterable<string>,
): Set<string> => {
    const currentLegalValues = new Set(
        allLegalValues.map(({ value }) => value),
    );
    const deletedValues = difference(selectedLegalValues, currentLegalValues);

    return deletedValues;
};

export const getInvalidLegalValues = (
    validate: (value: string) => boolean,
    allLegalValues: ILegalValue[],
): Set<string> => {
    return new Set(
        allLegalValues
            .filter(({ value }) => !validate(value))
            .map(({ value }) => value),
    );
};

export const deletedLegalValuesOf = (
    context: IUnleashContextDefinition[],
    constraint: EditableConstraint,
): Set<string> => {
    const legalValues =
        context.find(({ name }) => name === constraint.contextName)
            ?.legalValues ?? [];
    if (!legalValues.length) {
        return new Set();
    }
    const selectedValues = isMultiValueConstraint(constraint)
        ? constraint.values
        : [constraint.value].filter(Boolean);
    return getDeletedLegalValues(legalValues, selectedValues);
};

export const withoutDeletedLegalValues = <T extends EditableConstraint>(
    constraint: T,
    deletedLegalValues: Set<string>,
): T => {
    if (!deletedLegalValues.size) {
        return constraint;
    }
    if (isMultiValueConstraint(constraint)) {
        return {
            ...constraint,
            values: difference(constraint.values, deletedLegalValues),
        };
    }
    if (deletedLegalValues.has(constraint.value)) {
        return { ...constraint, value: '' };
    }
    return constraint;
};
